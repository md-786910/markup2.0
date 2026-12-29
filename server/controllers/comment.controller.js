const Comment = require('../models/Comment');
const Pin = require('../models/Pin');
const Project = require('../models/Project');
const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const { emitToProject, emailProjectMembers, emailMentionedUsers, notifyIntegrations } = require('../utils/notifier');
const { logActivity } = require('../utils/activityLogger');
const { metric } = require('../instrument');
const { extractMentionedUserIds, stripHtmlAndMentions } = require('../utils/mentionHelper');
const { createProjectNotifications } = require('../utils/notificationHelper');
const { sanitizeCommentBody } = require('../utils/sanitizeComment');
const { deleteCommentCascade } = require('../utils/cascade');
const { refundUploads } = require('../utils/storage');

// Keeps only mentions of users who can open the project (the same access rule
// as the project routes: creator, members, workspace members, org admins), so
// a comment can't email its text to anyone else, in the org or outside it.
async function filterMentionsToProject(userIds, project) {
  if (!userIds.length) return userIds;
  const { projectLevelFor } = require('../utils/workspaces');
  const users = await User.find({ _id: { $in: userIds } }).select('organization role');
  const allowed = [];
  for (const u of users) {
    if (await projectLevelFor(u, project)) allowed.push(u._id.toString());
  }
  return allowed;
}

exports.createComment = asyncHandler(async (req, res) => {
  const { pinId } = req.params;
  const { parentComment } = req.body;
  const body = sanitizeCommentBody(req.body.body);

  // Uploads were reserved by enforceStorageQuota: refusals give them back
  if (!body) {
    await refundUploads(req);
    return res.status(400).json({ message: 'Comment body is required' });
  }

  const pin = await Pin.findById(pinId);
  if (!pin) {
    await refundUploads(req);
    return res.status(404).json({ message: 'Pin not found' });
  }

  // After the feedback deadline only people who manage the project can still
  // reply (every comment here is a reply on an existing pin's thread)
  if (req.project?.review?.deadlineAt && new Date() > new Date(req.project.review.deadlineAt)) {
    if (req.access !== 'manage') {
      await refundUploads(req);
      return res.status(423).json({
        code: 'FEEDBACK_CLOSED',
        message: req.project.review.deadlineMessage || 'Feedback has closed for this review round.',
        deadlineAt: req.project.review.deadlineAt,
      });
    }
  }

  // Parse mentioned user IDs from body (supports @[Name](userId) and Quill HTML <span class="mention" data-id="...">)
  const mentionedUserIds = await filterMentionsToProject(extractMentionedUserIds(body), req.project);

  const attachments = (req.files || []).map((file) => ({
    filename: file.filename,
    originalName: file.originalname,
    mimetype: file.mimetype,
    size: file.size,
    path: `uploads/documents/${file.filename}`,
  }));

  const comment = await Comment.create({
    pin: pinId,
    author: req.user._id,
    body,
    attachments,
    // A reply's parent must be a comment on this same pin
    parentComment: (parentComment && require('mongoose').isValidObjectId(parentComment)
      && (await Comment.exists({ _id: parentComment, pin: pinId }))) ? parentComment : null,
    mentions: mentionedUserIds,
  });

  const populated = await Comment.findById(comment._id)
    .populate('author', 'name email')
    .populate('mentions', 'name email');

  // Activity log
  const projectId = pin.project.toString();
  logActivity(projectId, req.user._id, 'comment.created', { pinNumber: pin.pinNumber });

  // Real-time + email notifications
  const io = req.app.get('io');
  emitToProject(io, projectId, 'comment:created', { comment: populated, pinId });

  // In-app notifications to all project members / mentions
  createProjectNotifications({
    io,
    projectId,
    actor: req.user,
    type: 'comment',
    pin,
    comment: populated,
    mentionedUserIds,
    message: stripHtmlAndMentions(body),
    metadata: { pinNumber: pin.pinNumber, pageUrl: pin.pageUrl },
  }).catch(() => {});

  // Check if this is the first comment on the pin (combined pin+comment notification)
  const priorCommentCount = await Comment.countDocuments({ pin: pinId, _id: { $ne: comment._id } });
  const isFirstComment = priorCommentCount === 0;
  const actorName = req.user.name || populated.author?.name || 'Someone';

  Project.findById(projectId).select('name organization').then((proj) => {
    if (!proj) return;

    // Notify integrations (Slack, Discord, Jira)
    // First comment uses 'pin.created' action for a combined notification
    notifyIntegrations(projectId, proj.organization, {
      action: isFirstComment ? 'pin.created' : 'comment.created',
      actorName,
      projectName: proj.name,
      pinNumber: pin.pinNumber,
      pinId: pin._id.toString(),
      projectId,
      pageUrl: pin.pageUrl,
      comment: stripHtmlAndMentions(body).substring(0, 200),
      context: pin.context,
    });

    emailProjectMembers('comment', {
      projectId,
      actorUserId: req.user._id,
      actorName,
      projectName: proj.name,
      pin,
      comment: populated,
      excludeUserIds: mentionedUserIds,
    }).catch(() => {});

    if (mentionedUserIds.length > 0) {
      emailMentionedUsers({
        mentionedUserIds,
        actorUserId: req.user._id,
        actorName,
        projectName: proj.name,
        pin,
        comment: populated,
      }).catch(() => {});
    }
  }).catch(() => {});

  metric('comment.created', { source: 'member' });
  res.status(201).json({ comment: populated });
});

exports.getComments = asyncHandler(async (req, res) => {
  const { pinId } = req.params;

  const comments = await Comment.find({ pin: pinId })
    // Reviewers' email addresses are for the team, not for guests
    .select(req.user.role === 'guest' ? '-authorGuest.email' : '')
    .populate('author', 'name email')
    .sort({ createdAt: 1 });

  res.json({ comments });
});

exports.deleteComment = asyncHandler(async (req, res) => {
  const { commentId } = req.params;

  // Scoped to the pin already authorized by pinAccess
  const comment = await Comment.findOne({ _id: commentId, pin: req.pin._id });
  if (!comment) {
    return res.status(404).json({ message: 'Comment not found' });
  }

  // Its author, or someone who manages the project (moderation, incl. guest comments)
  const isAuthor = !!comment.author && comment.author.toString() === req.user._id.toString();
  if (!isAuthor && req.access !== 'manage') {
    return res.status(403).json({ message: 'Not authorized to delete this comment' });
  }

  // Attachment files go with the comment
  await deleteCommentCascade(comment, req.project.organization);

  // Activity log + Real-time notification
  const pin = await Pin.findById(comment.pin);
  if (pin) {
    logActivity(pin.project.toString(), req.user._id, 'comment.deleted', { pinNumber: pin.pinNumber });
  }

  const io = req.app.get('io');
  if (pin) {
    emitToProject(io, pin.project.toString(), 'comment:deleted', {
      commentId,
      pinId: comment.pin.toString(),
    });
  }

  res.json({ message: 'Comment deleted' });
});

exports.updateComment = asyncHandler(async (req, res) => {
  const { commentId } = req.params;
  const body = sanitizeCommentBody(req.body.body);

  if (!body || !body.trim()) {
    return res.status(400).json({ message: 'Comment body is required' });
  }

  // Scoped to the pin already authorized by pinAccess
  const comment = await Comment.findOne({ _id: commentId, pin: req.pin._id });
  if (!comment) {
    return res.status(404).json({ message: 'Comment not found' });
  }

  // Only the author can edit their own comment
  if (!comment.author || comment.author.toString() !== req.user._id.toString()) {
    return res.status(403).json({ message: 'Not authorized to edit this comment' });
  }

  // Re-parse mentions from updated body
  const mentionedUserIds = await filterMentionsToProject(extractMentionedUserIds(body), req.project);

  comment.body = body;
  comment.mentions = mentionedUserIds;
  await comment.save();

  const populated = await Comment.findById(comment._id)
    .populate('author', 'name email')
    .populate('mentions', 'name email');

  // Real-time notification
  const io = req.app.get('io');
  const pin = await Pin.findById(comment.pin);
  if (pin) {
    emitToProject(io, pin.project.toString(), 'comment:updated', {
      comment: populated,
      pinId: comment.pin.toString(),
    });
  }

  res.json({ comment: populated });
});
