const mongoose = require('mongoose');

const { Schema } = mongoose;

// A blog post. Public visibility is decided by visibleQuery() below, never by
// status alone: a scheduled post becomes public when its publishedAt passes,
// without a background job.
const STATUSES = ['draft', 'published', 'scheduled', 'archived'];

const blogPostSchema = new Schema({
  title: { type: String, required: true, trim: true, maxlength: 160 },
  slug: { type: String, required: true, unique: true, maxlength: 120 },
  excerpt: { type: String, default: '', trim: true, maxlength: 400 },
  content: { type: String, default: '' }, // sanitized HTML (utils/blog/sanitizeBlogHtml.js)
  readingMinutes: { type: Number, default: 1 },
  featuredImage: {
    path: { type: String, default: null }, // "uploads/<uuid>.<ext>"
    alt: { type: String, default: '', trim: true, maxlength: 200 },
  },
  category: { type: Schema.Types.ObjectId, ref: 'BlogCategory', default: null },
  tags: [{ type: Schema.Types.ObjectId, ref: 'BlogTag' }],
  author: { type: Schema.Types.ObjectId, ref: 'BlogAuthor', default: null },
  status: { type: String, enum: STATUSES, default: 'draft' },
  publishedAt: { type: Date, default: null },
  // When it was archived (Restore brings an archived post back as a draft)
  archivedAt: { type: Date, default: null },
  featured: { type: Boolean, default: false },
  // Share buttons (LinkedIn, X, Facebook, Email, Copy link) under the post
  showShare: { type: Boolean, default: true },
  seo: {
    metaTitle: { type: String, default: '', trim: true, maxlength: 70 },
    metaDescription: { type: String, default: '', trim: true, maxlength: 170 },
    focusKeyword: { type: String, default: '', trim: true, maxlength: 80 },
    secondaryKeywords: { type: [{ type: String, trim: true, maxlength: 60 }], default: [] },
    canonicalUrl: { type: String, default: '', trim: true, maxlength: 300 },
    ogTitle: { type: String, default: '', trim: true, maxlength: 100 },
    ogDescription: { type: String, default: '', trim: true, maxlength: 200 },
    ogImage: { type: String, default: null }, // stored path, else the featured image
    index: { type: Boolean, default: true },
    follow: { type: Boolean, default: true },
  },
  createdBy: { type: Schema.Types.ObjectId, ref: 'AdminUser', default: null },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'AdminUser', default: null },
}, { timestamps: true });

blogPostSchema.index({ status: 1, publishedAt: -1 });
blogPostSchema.index({ category: 1, status: 1, publishedAt: -1 });
blogPostSchema.index({ tags: 1, status: 1, publishedAt: -1 });
blogPostSchema.index({ updatedAt: -1 });

// Posts the public may see right now
blogPostSchema.statics.visibleQuery = function visibleQuery(now = new Date()) {
  return { status: { $in: ['published', 'scheduled'] }, publishedAt: { $ne: null, $lte: now } };
};

blogPostSchema.statics.STATUSES = STATUSES;

module.exports = mongoose.model('BlogPost', blogPostSchema);
