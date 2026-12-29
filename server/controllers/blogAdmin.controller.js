const mongoose = require('mongoose');
const BlogPost = require('../models/BlogPost');
const BlogCategory = require('../models/BlogCategory');
const BlogTag = require('../models/BlogTag');
const BlogAuthor = require('../models/BlogAuthor');
const BlogMedia = require('../models/BlogMedia');
const SitePage = require('../models/SitePage');
const asyncHandler = require('../utils/asyncHandler');
const { logAdminAction } = require('../utils/activityLogger');
const { sanitizeBlogHtml, htmlToText, readingMinutes } = require('../utils/blog/sanitizeBlogHtml');
const { slugify, isValidSlug, uniqueSlug, escapeRegex } = require('../utils/blog/slug');
const { inspectImage, imageUrl, toStoredPath, TYPES } = require('../utils/blog/images');
const { removeUploadedFile, deleteStoredFiles } = require('../utils/fileStorage');
const { siteUrl, postPath } = require('../utils/blog/serialize');

// Blog management for the admin panel (/api/admin/blog). Every admin
// (superadmin and support) may manage the blog; each change is in the action log.

class BlogError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
const fail = (status, message, code = 'VALIDATION') => { throw new BlogError(status, message, code); };

// Turns a thrown BlogError into the usual { message, code } response
const handler = (fn) => asyncHandler(async (req, res, next) => {
  try {
    await fn(req, res, next);
  } catch (err) {
    if (err instanceof BlogError) return res.status(err.status).json({ message: err.message, code: err.code });
    if (err && err.code === 11000) return res.status(409).json({ message: 'That URL slug is already used.', code: 'SLUG_TAKEN' });
    throw err;
  }
});

const str = (v, max, label) => {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') fail(400, `${label} must be text.`);
  const s = v.trim();
  if (s.length > max) fail(400, `${label} can be at most ${max} characters.`);
  return s;
};

const intParam = (v, def, min, max) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};

// Secondary keywords: an array or a comma-separated string, up to 10
function keywordList(value) {
  if (value === undefined || value === null || value === '') return [];
  const list = Array.isArray(value) ? value : String(value).split(',');
  if (list.some((k) => typeof k !== 'string')) fail(400, 'Secondary keywords must be text.');
  const clean = [...new Set(list.map((k) => k.trim()).filter(Boolean))];
  if (clean.length > 10) fail(400, 'Use at most 10 secondary keywords.');
  if (clean.some((k) => k.length > 60)) fail(400, 'A secondary keyword can be at most 60 characters.');
  return clean;
}

const isHttpUrl = (v) => {
  try {
    const u = new URL(v);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
};

/** A stored image path from a body value ("" / null clears it). */
function imageField(value, label) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const stored = toStoredPath(String(value));
  if (!stored) fail(400, `${label} must be an image from the media library.`);
  return stored;
}

/** Validated slug: the one given, else one made from the name/title. */
async function resolveSlug(Model, given, source, excludeId, max) {
  if (given !== undefined && given !== null && String(given).trim() !== '') {
    const slug = String(given).trim().toLowerCase();
    if (!isValidSlug(slug, max)) fail(400, 'The URL slug can only use lowercase letters, numbers and single hyphens.', 'INVALID_SLUG');
    const filter = { slug };
    if (excludeId) filter._id = { $ne: excludeId };
    if (await Model.exists(filter)) fail(409, 'That URL slug is already used.', 'SLUG_TAKEN');
    return slug;
  }
  if (!slugify(source)) fail(400, 'Add a name or title with letters or numbers.', 'INVALID_SLUG');
  return uniqueSlug(Model, source, excludeId, max);
}

// ---------------------------------------------------------------- posts

const ADMIN_POPULATE = [
  { path: 'category', select: 'name slug' },
  { path: 'tags', select: 'name slug' },
  { path: 'author', select: 'name slug role photo' },
  { path: 'createdBy', select: 'name' },
  { path: 'updatedBy', select: 'name' },
];

// Scheduled posts whose time has come are published (public queries already
// treat them as published; this keeps the admin's status and counts in step)
function promoteDuePosts() {
  return BlogPost.updateMany({ status: 'scheduled', publishedAt: { $ne: null, $lte: new Date() } }, { $set: { status: 'published' } });
}

function adminPost(p) {
  return {
    ...p,
    publicUrl: siteUrl(postPath(p.slug)),
    featuredImage: {
      path: p.featuredImage?.path || null,
      alt: p.featuredImage?.alt || '',
      url: imageUrl(p.featuredImage?.path, 800),
    },
    seo: { ...(p.seo || {}), ogImageUrl: imageUrl(p.seo?.ogImage, 800) },
    author: p.author ? { ...p.author, photoUrl: imageUrl(p.author.photo, 160) } : null,
  };
}

/** Status + publication date from a save or status change. */
function resolveStatus(status, publishedAtInput, current) {
  if (!BlogPost.STATUSES.includes(status)) fail(400, 'Unknown status.');
  let publishedAt = current?.publishedAt || null;
  if (publishedAtInput !== undefined) {
    if (publishedAtInput === null || publishedAtInput === '') publishedAt = null;
    else {
      const d = new Date(publishedAtInput);
      if (Number.isNaN(d.getTime())) fail(400, 'The publication date is not valid.');
      publishedAt = d;
    }
  }
  const now = new Date();
  if (status === 'published') {
    if (!publishedAt) publishedAt = now;
    // A future date means it is scheduled, not public yet
    if (publishedAt > now) status = 'scheduled';
  }
  if (status === 'scheduled') {
    if (!publishedAt) fail(400, 'Pick the date and time to publish it.');
    if (publishedAt <= now) status = 'published';
  }
  return { status, publishedAt };
}

/** Fields of a post from the request body (create: everything, update: what is sent). */
async function readPostBody(body, current) {
  const out = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(body, k);

  if (!current || has('title')) {
    out.title = str(body.title, 160, 'Title');
    if (!out.title) fail(400, 'Add a title.');
  }
  if (!current || has('slug') || !current.slug) {
    out.slug = await resolveSlug(BlogPost, body.slug, out.title ?? current?.title, current?._id, 120);
  }
  if (has('excerpt')) out.excerpt = str(body.excerpt, 400, 'Short description');
  if (has('content')) {
    if (typeof body.content !== 'string') fail(400, 'Content must be HTML text.');
    if (body.content.length > 500000) fail(400, 'The post is too long.');
    out.content = sanitizeBlogHtml(body.content);
    out.readingMinutes = readingMinutes(out.content);
  }
  if (has('featuredImage')) {
    const fi = body.featuredImage || {};
    out.featuredImage = {
      path: imageField(fi.path, 'The featured image') ?? null,
      alt: str(fi.alt, 200, 'Image alt text'),
    };
  }
  if (has('category')) {
    if (!body.category) out.category = null;
    else {
      if (!mongoose.isValidObjectId(body.category) || !(await BlogCategory.exists({ _id: body.category }))) fail(400, 'That category no longer exists.');
      out.category = body.category;
    }
  }
  if (has('tags')) {
    const ids = Array.isArray(body.tags) ? [...new Set(body.tags.map(String))] : [];
    if (ids.length > 20) fail(400, 'A post can have at most 20 tags.');
    if (ids.some((id) => !mongoose.isValidObjectId(id))) fail(400, 'Unknown tag.');
    if (ids.length && (await BlogTag.countDocuments({ _id: { $in: ids } })) !== ids.length) fail(400, 'A tag no longer exists.');
    out.tags = ids;
  }
  if (has('author')) {
    if (!body.author) out.author = null;
    else {
      if (!mongoose.isValidObjectId(body.author) || !(await BlogAuthor.exists({ _id: body.author }))) fail(400, 'That author no longer exists.');
      out.author = body.author;
    }
  }
  if (has('featured')) out.featured = body.featured === true;
  if (has('showShare')) out.showShare = body.showShare !== false;
  if (has('seo')) {
    const s = body.seo || {};
    const canonicalUrl = str(s.canonicalUrl, 300, 'Canonical URL');
    if (canonicalUrl && !isHttpUrl(canonicalUrl)) fail(400, 'The canonical URL must start with https://');
    out.seo = {
      metaTitle: str(s.metaTitle, 70, 'Meta title'),
      metaDescription: str(s.metaDescription, 170, 'Meta description'),
      focusKeyword: str(s.focusKeyword, 80, 'Focus keyword'),
      secondaryKeywords: keywordList(s.secondaryKeywords),
      canonicalUrl,
      ogTitle: str(s.ogTitle, 100, 'Open Graph title'),
      ogDescription: str(s.ogDescription, 200, 'Open Graph description'),
      ogImage: imageField(s.ogImage, 'The Open Graph image') ?? null,
      index: s.index !== false,
      follow: s.follow !== false,
    };
  }
  if (has('status') || has('publishedAt') || !current) {
    const r = resolveStatus(has('status') ? body.status : (current?.status || 'draft'), body.publishedAt, current);
    out.status = r.status;
    out.publishedAt = r.publishedAt;
    if (out.status === 'archived' && current?.status !== 'archived') out.archivedAt = new Date();
    if (out.status !== 'archived') out.archivedAt = null;
  }
  return out;
}

/** A post that will be public must be complete. */
function checkPublishable(post) {
  if (!['published', 'scheduled'].includes(post.status)) return;
  if (!htmlToText(post.content)) fail(400, 'Add some content before publishing.');
  if (post.featuredImage?.path && !post.featuredImage.alt) fail(400, 'Add alt text for the featured image before publishing.');
}

/** Other posts with the same title or description in search results. */
async function duplicateWarnings(post) {
  const warnings = [];
  const title = post.seo?.metaTitle || post.title;
  const desc = post.seo?.metaDescription || post.excerpt;
  const others = { _id: { $ne: post._id } };
  const titleRe = new RegExp(`^${escapeRegex(title)}$`, 'i');
  if (title && await BlogPost.exists({ ...others, $or: [{ 'seo.metaTitle': titleRe }, { 'seo.metaTitle': '', title: titleRe }] })) {
    warnings.push('Another post has the same title in search results. Give this one its own meta title.');
  }
  if (desc) {
    const descRe = new RegExp(`^${escapeRegex(desc)}$`, 'i');
    if (await BlogPost.exists({ ...others, $or: [{ 'seo.metaDescription': descRe }, { 'seo.metaDescription': '', excerpt: descRe }] })) {
      warnings.push('Another post has the same description. Give this one its own meta description.');
    }
  }
  return warnings;
}

async function loadAdminPost(id) {
  const post = await BlogPost.findById(id).populate(ADMIN_POPULATE).lean();
  return post ? adminPost(post) : null;
}

exports.getStats = handler(async (req, res) => {
  await promoteDuePosts();
  const [counts, recent] = await Promise.all([
    BlogPost.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    BlogPost.find().select('title slug status publishedAt updatedAt updatedBy featured').sort({ updatedAt: -1 }).limit(6)
      .populate({ path: 'updatedBy', select: 'name' }).lean(),
  ]);
  const by = Object.fromEntries(counts.map((c) => [c._id, c.count]));
  const [categories, tags, authors, media] = await Promise.all([
    BlogCategory.countDocuments(), BlogTag.countDocuments(), BlogAuthor.countDocuments(), BlogMedia.countDocuments(),
  ]);
  res.json({
    counts: {
      total: counts.reduce((n, c) => n + c.count, 0),
      published: by.published || 0,
      draft: by.draft || 0,
      scheduled: by.scheduled || 0,
      archived: by.archived || 0,
      categories,
      tags,
      authors,
      media,
    },
    recent,
  });
});

exports.listPosts = handler(async (req, res) => {
  await promoteDuePosts();
  const { status, category, tag, author, q } = req.query;
  const filter = {};
  if (status) {
    if (!BlogPost.STATUSES.includes(status)) fail(400, 'Unknown status.');
    filter.status = status;
  }
  for (const [key, value] of [['category', category], ['tags', tag], ['author', author]]) {
    if (!value) continue;
    if (value === 'none' && key !== 'tags') filter[key] = null;
    else if (mongoose.isValidObjectId(value)) filter[key] = value;
    else fail(400, 'Unknown filter.');
  }
  if (req.query.featured === 'true') filter.featured = true;
  const search = typeof q === 'string' ? q.trim().slice(0, 100) : '';
  if (search) {
    const re = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ title: re }, { slug: re }, { excerpt: re }];
  }
  const SORTS = {
    updated: { updatedAt: -1 },
    published: { publishedAt: -1, updatedAt: -1 },
    title: { title: 1 },
    created: { createdAt: -1 },
  };
  const sort = SORTS[req.query.sort] || SORTS.updated;
  const page = intParam(req.query.page, 1, 1, 10000);
  const limit = intParam(req.query.limit, 20, 1, 100);
  const [rows, total] = await Promise.all([
    BlogPost.find(filter).select('-content').sort(sort).skip((page - 1) * limit).limit(limit).populate(ADMIN_POPULATE).lean(),
    BlogPost.countDocuments(filter),
  ]);
  res.json({ posts: rows.map(adminPost), total, page, totalPages: Math.max(1, Math.ceil(total / limit)) });
});

exports.getPost = handler(async (req, res) => {
  await promoteDuePosts();
  const post = await loadAdminPost(req.params.postId);
  if (!post) return res.status(404).json({ message: 'Post not found' });
  res.json({ post });
});

exports.createPost = handler(async (req, res) => {
  const data = await readPostBody(req.body || {}, null);
  data.featuredImage = data.featuredImage || { path: null, alt: '' };
  checkPublishable(data);
  const post = await BlogPost.create({ ...data, createdBy: req.admin._id, updatedBy: req.admin._id });
  logAdminAction(null, req.admin, 'blog.post_created', { postId: post._id, title: post.title, status: post.status });
  res.status(201).json({ post: await loadAdminPost(post._id), warnings: await duplicateWarnings(post) });
});

exports.updatePost = handler(async (req, res) => {
  const current = await BlogPost.findById(req.params.postId);
  if (!current) return res.status(404).json({ message: 'Post not found' });
  // Someone else saved since this editor loaded the post
  if (req.body?.expectedUpdatedAt && new Date(req.body.expectedUpdatedAt).getTime() !== current.updatedAt.getTime()) {
    return res.status(409).json({ message: 'This post was changed by someone else. Reload it to see their changes.', code: 'POST_CHANGED' });
  }
  const data = await readPostBody(req.body || {}, current.toObject());
  const before = current.status;
  current.set({ ...data, updatedBy: req.admin._id });
  checkPublishable(current);
  await current.save();
  logAdminAction(null, req.admin, before !== current.status ? 'blog.post_status_changed' : 'blog.post_updated', {
    postId: current._id, title: current.title, from: before, to: current.status,
  });
  res.json({ post: await loadAdminPost(current._id), warnings: await duplicateWarnings(current) });
});

// Publish / schedule / unpublish (draft) / archive / restore from the list
exports.setPostStatus = handler(async (req, res) => {
  const post = await BlogPost.findById(req.params.postId);
  if (!post) return res.status(404).json({ message: 'Post not found' });
  const { status, publishedAt } = req.body || {};
  const before = post.status;
  // "Publish now" without a date: now, unless a past date was already set
  const dateInput = publishedAt !== undefined ? publishedAt
    : (status === 'published' && (!post.publishedAt || post.publishedAt > new Date()) ? new Date() : undefined);
  const r = resolveStatus(status, dateInput, post);
  post.status = r.status;
  post.publishedAt = r.publishedAt;
  post.archivedAt = r.status === 'archived' ? (post.archivedAt && before === 'archived' ? post.archivedAt : new Date()) : null;
  post.updatedBy = req.admin._id;
  checkPublishable(post);
  await post.save();
  logAdminAction(null, req.admin, 'blog.post_status_changed', { postId: post._id, title: post.title, from: before, to: post.status });
  res.json({ post: await loadAdminPost(post._id) });
});

exports.deletePost = handler(async (req, res) => {
  const post = await BlogPost.findByIdAndDelete(req.params.postId);
  if (!post) return res.status(404).json({ message: 'Post not found' });
  // Images stay in the media library (other posts may use them)
  logAdminAction(null, req.admin, 'blog.post_deleted', { postId: post._id, title: post.title, status: post.status });
  res.json({ message: 'Post deleted' });
});

// ------------------------------------------------- categories, tags, authors

const TERMS = {
  category: {
    Model: BlogCategory,
    field: 'category',
    label: 'category',
    read: (b) => ({
      description: str(b.description, 500, 'Description'),
      image: imageField(b.image, 'The category image') ?? null,
      seoTitle: str(b.seoTitle, 70, 'SEO title'),
      seoDescription: str(b.seoDescription, 170, 'SEO description'),
    }),
    detach: (id) => BlogPost.updateMany({ category: id }, { $set: { category: null } }),
    out: (t) => ({ ...t, imageUrl: imageUrl(t.image, 400) }),
  },
  tag: {
    Model: BlogTag,
    field: 'tags',
    label: 'tag',
    read: (b) => ({ description: str(b.description, 300, 'Description') }),
    detach: (id) => BlogPost.updateMany({ tags: id }, { $pull: { tags: id } }),
    out: (t) => t,
  },
  author: {
    Model: BlogAuthor,
    field: 'author',
    label: 'author',
    read: (b) => ({
      role: str(b.role, 80, 'Role'),
      bio: str(b.bio, 600, 'Bio'),
      photo: imageField(b.photo, 'The photo') ?? null,
    }),
    detach: (id) => BlogPost.updateMany({ author: id }, { $set: { author: null } }),
    out: (t) => ({ ...t, photoUrl: imageUrl(t.photo, 160) }),
  },
};

function termHandlers(kind) {
  const cfg = TERMS[kind];
  const { Model, field, label } = cfg;
  const nameMax = kind === 'tag' ? 60 : 80;

  const list = handler(async (req, res) => {
    const [terms, counts] = await Promise.all([
      Model.find().sort({ name: 1 }).lean(),
      BlogPost.aggregate([
        ...(field === 'tags' ? [{ $unwind: '$tags' }] : []),
        { $group: { _id: `$${field}`, count: { $sum: 1 } } },
      ]),
    ]);
    const byId = new Map(counts.map((c) => [String(c._id), c.count]));
    res.json({ items: terms.map((t) => ({ ...cfg.out(t), postCount: byId.get(String(t._id)) || 0 })) });
  });

  const create = handler(async (req, res) => {
    const b = req.body || {};
    const name = str(b.name, nameMax, 'Name');
    if (!name) fail(400, 'Add a name.');
    const slug = await resolveSlug(Model, b.slug, name, null, nameMax);
    const term = await Model.create({ name, slug, ...cfg.read(b) });
    logAdminAction(null, req.admin, `blog.${kind}_saved`, { id: term._id, name: term.name, created: true });
    res.status(201).json({ item: { ...cfg.out(term.toObject()), postCount: 0 } });
  });

  const update = handler(async (req, res) => {
    const term = await Model.findById(req.params.termId);
    if (!term) return res.status(404).json({ message: 'Not found' });
    const b = req.body || {};
    const name = str(b.name, nameMax, 'Name');
    if (!name) fail(400, 'Add a name.');
    const slug = await resolveSlug(Model, b.slug || term.slug, name, term._id, nameMax);
    term.set({ name, slug, ...cfg.read(b) });
    await term.save();
    logAdminAction(null, req.admin, `blog.${kind}_saved`, { id: term._id, name: term.name });
    const postCount = await BlogPost.countDocuments({ [field]: term._id });
    res.json({ item: { ...cfg.out(term.toObject()), postCount } });
  });

  // Refused while posts use it, unless ?detach=true (then it is removed from them)
  const remove = handler(async (req, res) => {
    const term = await Model.findById(req.params.termId);
    if (!term) return res.status(404).json({ message: 'Not found' });
    const used = await BlogPost.countDocuments({ [field]: term._id });
    if (used && req.query.detach !== 'true') {
      return res.status(409).json({
        message: `${used} post${used === 1 ? ' uses' : 's use'} this ${label}.`,
        code: 'BLOG_TERM_IN_USE',
        postCount: used,
      });
    }
    if (used) await cfg.detach(term._id);
    await term.deleteOne();
    logAdminAction(null, req.admin, `blog.${kind}_deleted`, { id: term._id, name: term.name, detachedFrom: used });
    res.json({ message: 'Deleted' });
  });

  return { list, create, update, remove };
}

exports.categories = termHandlers('category');
exports.tags = termHandlers('tag');
exports.authors = termHandlers('author');

// ---------------------------------------------------------------- media

const mediaOut = (m) => ({ ...m, url: imageUrl(m.path), thumbUrl: imageUrl(m.path, 400) });

exports.listMedia = handler(async (req, res) => {
  const page = intParam(req.query.page, 1, 1, 10000);
  const limit = intParam(req.query.limit, 24, 1, 100);
  const [rows, total] = await Promise.all([
    BlogMedia.find().sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    BlogMedia.countDocuments(),
  ]);
  res.json({ items: rows.map(mediaOut), total, page, totalPages: Math.max(1, Math.ceil(total / limit)) });
});

// multer (routes) stored the file; check it really is a JPEG/PNG/WebP image
exports.uploadMedia = handler(async (req, res) => {
  if (!req.file) fail(400, 'Choose a JPEG, PNG or WebP image up to 5 MB.', 'INVALID_IMAGE');
  const info = await inspectImage(req.file.path);
  if (!info.type || TYPES[info.type] !== TYPES[req.file.mimetype]) {
    await removeUploadedFile(req.file);
    fail(400, 'That file is not a JPEG, PNG or WebP image.', 'INVALID_IMAGE');
  }
  const media = await BlogMedia.create({
    path: req.file.storedPath,
    originalName: String(req.file.originalname || '').slice(0, 200),
    mimetype: info.type,
    size: req.file.size,
    width: info.width,
    height: info.height,
    alt: str(req.body?.alt, 200, 'Alt text'),
    uploadedBy: req.admin._id,
  });
  logAdminAction(null, req.admin, 'blog.media_uploaded', { mediaId: media._id, name: media.originalName });
  res.status(201).json({ item: mediaOut(media.toObject()) });
});

exports.updateMedia = handler(async (req, res) => {
  const media = await BlogMedia.findById(req.params.mediaId);
  if (!media) return res.status(404).json({ message: 'Not found' });
  media.alt = str(req.body?.alt, 200, 'Alt text');
  await media.save();
  res.json({ item: mediaOut(media.toObject()) });
});

/** Where a stored image is used (posts, categories, authors, landing pages). */
async function mediaUsage(path) {
  const inContent = new RegExp(escapeRegex(path));
  const [posts, categories, authors, sitePages] = await Promise.all([
    BlogPost.countDocuments({ $or: [{ 'featuredImage.path': path }, { 'seo.ogImage': path }, { content: inContent }] }),
    BlogCategory.countDocuments({ image: path }),
    BlogAuthor.countDocuments({ photo: path }),
    SitePage.find().select('content seo').lean(),
  ]);
  return posts + categories + authors + sitePages.filter((p) => JSON.stringify([p.content, p.seo]).includes(path)).length;
}

// Refused while anything uses the image, so no page shows a broken image
exports.deleteMedia = handler(async (req, res) => {
  const media = await BlogMedia.findById(req.params.mediaId);
  if (!media) return res.status(404).json({ message: 'Not found' });
  const used = await mediaUsage(media.path);
  if (used) {
    return res.status(409).json({ message: 'This image is still used by a post, category, author or landing page. Replace it there first.', code: 'MEDIA_IN_USE' });
  }
  await media.deleteOne();
  deleteStoredFiles([media.path]);
  logAdminAction(null, req.admin, 'blog.media_deleted', { mediaId: media._id, name: media.originalName });
  res.json({ message: 'Deleted' });
});

exports.slugPreview = handler(async (req, res) => {
  res.json({ slug: slugify(String(req.query.text || '').slice(0, 200), 100) });
});
