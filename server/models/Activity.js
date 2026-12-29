const mongoose = require('mongoose');
const { Schema } = mongoose;

const activitySchema = new Schema({
  organization: {
    type: Schema.Types.ObjectId,
    ref: 'Organization',
    default: null,
    index: true,
  },
  project: {
    type: Schema.Types.ObjectId,
    ref: 'Project',
    default: null,
  },
  actor: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  // Admin panel user who did it (admin actions); actor stays null then
  adminActor: {
    type: Schema.Types.ObjectId,
    ref: 'AdminUser',
    default: null,
  },
  actorGuest: {
    name: { type: String, default: null },
    email: { type: String, default: null },
  },
  action: {
    type: String,
    enum: [
      // Project-scoped events
      'project.created', 'project.updated', 'project.status_changed',
      'project.archived', 'project.unarchived',
      'pin.created', 'pin.resolved', 'pin.reopened', 'pin.deleted', 'pin.status_changed',
      'comment.created', 'comment.deleted',
      'member.invited', 'member.joined', 'member.removed', 'member.role_changed',
      'share.enabled', 'share.disabled',
      'guest.commented', 'guest.pin_created',
      // review.approved / review.changes_requested: client approvals were removed;
      // kept so older activity entries stay valid
      'review.approved', 'review.changes_requested', 'review.deadline_set',
      // Org-scoped events
      'org.name_updated', 'org.logo_updated', 'org.logo_removed',
      'org.plan_upgraded', 'org.plan_downgraded',
      'org.locked', 'org.unlocked',
      'org.subscription_canceled', 'org.subscription_resumed',
      'org.plan_set_by_admin', 'org.limits_overridden', 'org.trial_extended', 'org.deal_updated',
      'org.invoice_refunded',
      'org.data_exported', 'org.deletion_scheduled', 'org.deletion_cancelled',
      'workspace.created', 'workspace.renamed', 'workspace.deleted',
      'workspace.members_updated', 'workspace.share_enabled', 'workspace.share_disabled',
      'integration.connected', 'integration.disconnected',
      'billing.payment_succeeded',
      // Admin panel: support requests and notes (organization set)
      'support.resolved', 'support.updated', 'org.note_added', 'org.note_deleted',
      // Admin panel: platform settings and the admin team (organization is null)
      'plan.updated', 'plan.toggled', 'payment_settings.updated', 'admin.site_notice_updated', 'admin.trial_settings_updated',
      'admin.invite_resent', 'admin.invited', 'admin.disabled', 'admin.enabled', 'admin.removed', 'admin.two_factor_reset', 'admin.role_changed',
      // Admin panel: blog (organization is null)
      'blog.post_created', 'blog.post_updated', 'blog.post_status_changed', 'blog.post_deleted',
      'blog.category_saved', 'blog.category_deleted', 'blog.tag_saved', 'blog.tag_deleted',
      'blog.author_saved', 'blog.author_deleted', 'blog.media_uploaded', 'blog.media_deleted',
      // Admin panel: landing pages of the website (organization is null)
      'site_page.updated',
      // Admin panel: texts of the emails (organization is null)
      'email.updated',
    ],
    required: true,
  },
  metadata: {
    type: Schema.Types.Mixed,
    default: {},
  },
}, { timestamps: false });

activitySchema.index({ project: 1, createdAt: -1 });
activitySchema.index({ organization: 1, createdAt: -1 });

// Auto-set createdAt (no updatedAt needed)
activitySchema.add({ createdAt: { type: Date, default: Date.now } });

module.exports = mongoose.model('Activity', activitySchema);
