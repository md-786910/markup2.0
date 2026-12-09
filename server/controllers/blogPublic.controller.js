const BlogPost = require('../models/BlogPost');
const BlogCategory = require('../models/BlogCategory');
const BlogTag = require('../models/BlogTag');
const BlogAuthor = require('../models/BlogAuthor');
const asyncHandler = require('../utils/asyncHandler');
const { isValidSlug, escapeRegex } = require('../utils/blog/slug');
const { publicPost, category: publicCategory, tag: publicTag, author: publicAuthor } = require('../utils/blog/serialize');

// Public blog API (website). Every query starts from BlogPost.visibleQuery():
// drafts, archived posts and scheduled posts before their time never leave.

const POPULATE = [
  { path: 'category', select: 'name slug description' },
  { path: 'tags', select: 'name slug' },
  { path: 'author', select: 'name slug role bio photo' },
];
const LIST_FIELDS = 'title slug excerpt content readingMinutes publishedAt updatedAt featured featuredImage category tags author';

const intParam = (v, def, min, max) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};

/** Filter + page for a list of visible posts; null when a filter slug matches nothing. */
async function listPosts(query = {}) {
  const filter = BlogPost.visibleQuery();
  const page = intParam(query.page, 1, 1, 1000);
  const limit = intParam(query.limit, 9, 1, 24);
  const context = {};

  if (query.category) {
    if (!isValidSlug(String(query.category))) return null;
    const cat = await BlogCategory.findOne({ slug: query.category }).lean();
    if (!cat) return null;
    filter.category = cat._id;
    context.category = cat;
  }
  if (query.tag) {
    if (!isValidSlug(String(query.tag))) return null;
    const t = await BlogTag.findOne({ slug: query.tag }).lean();
    if (!t) return null;
    filter.tags = t._id;
    context.tag = t;
  }
  if (query.author) {
    if (!isValidSlug(String(query.author))) return null;
    const a = await BlogAuthor.findOne({ slug: query.author }).lean();
    if (!a) return null;
    filter.author = a._id;
    context.author = a;
  }
  if (query.featured === 'true') filter.featured = true;
  const q = typeof query.q === 'string' ? query.q.trim().slice(0, 100) : '';
  if (q) {
    const re = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ title: re }, { excerpt: re }];
  }

  const sort = query.sort === 'oldest' ? { publishedAt: 1 } : { publishedAt: -1 };
  const [rows, total] = await Promise.all([
    BlogPost.find(filter).select(LIST_FIELDS).sort(sort).skip((page - 1) * limit).limit(limit).populate(POPULATE).lean(),
    BlogPost.countDocuments(filter),
  ]);
  return {
    posts: rows.map((p) => publicPost(p)),
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    q,
    context,
  };
}

/** A visible post by slug with up to 3 related posts, or null. */
async function findPost(slug) {
  if (!isValidSlug(String(slug || ''), 120)) return null;
  const post = await BlogPost.findOne({ ...BlogPost.visibleQuery(), slug }).populate(POPULATE).lean();
  if (!post) return null;

  // Related: same category or a shared tag first, then the latest posts
  const base = { ...BlogPost.visibleQuery(), _id: { $ne: post._id } };
  const or = [];
  if (post.category) or.push({ category: post.category._id });
  if (post.tags?.length) or.push({ tags: { $in: post.tags.map((t) => t._id) } });
  let related = or.length
    ? await BlogPost.find({ ...base, $or: or }).select(LIST_FIELDS).sort({ publishedAt: -1 }).limit(3).populate(POPULATE).lean()
    : [];
  if (related.length < 3) {
    const more = await BlogPost.find({ ...base, _id: { $nin: [post._id, ...related.map((r) => r._id)] } })
      .select(LIST_FIELDS).sort({ publishedAt: -1 }).limit(3 - related.length).populate(POPULATE).lean();
    related = related.concat(more);
  }
  return { post: publicPost(post, { full: true }), related: related.map((r) => publicPost(r)) };
}

/** Categories (or tags) with their number of visible posts, used ones only. */
async function termsWithCounts(Model, field) {
  const counts = await BlogPost.aggregate([
    { $match: BlogPost.visibleQuery() },
    ...(field === 'tags' ? [{ $unwind: '$tags' }] : []),
    { $group: { _id: `$${field}`, count: { $sum: 1 } } },
  ]);
  const byId = new Map(counts.filter((c) => c._id).map((c) => [String(c._id), c.count]));
  const terms = await Model.find({ _id: { $in: [...byId.keys()] } }).sort({ name: 1 }).lean();
  return terms.map((t) => ({ term: t, count: byId.get(String(t._id)) || 0 }));
}

async function publicCategories() {
  return (await termsWithCounts(BlogCategory, 'category'))
    .map(({ term, count }) => ({ ...publicCategory(term), postCount: count }));
}

async function publicTags() {
  return (await termsWithCounts(BlogTag, 'tags'))
    .map(({ term, count }) => ({ ...publicTag(term), postCount: count }));
}

// Short shared cache: new posts show up within a minute
const cache = (res) => res.setHeader('Cache-Control', 'public, max-age=60');

exports.listPosts = asyncHandler(async (req, res) => {
  const result = await listPosts(req.query);
  if (!result) return res.status(404).json({ message: 'Not found' });
  const { context, ...rest } = result;
  cache(res);
  res.json({
    ...rest,
    category: context.category ? { ...publicCategory(context.category), seoTitle: context.category.seoTitle || '', seoDescription: context.category.seoDescription || '' } : null,
    tag: context.tag ? { ...publicTag(context.tag), description: context.tag.description || '' } : null,
    author: context.author ? publicAuthor(context.author) : null,
  });
});

exports.getPost = asyncHandler(async (req, res) => {
  const result = await findPost(req.params.slug);
  if (!result) return res.status(404).json({ message: 'Post not found' });
  cache(res);
  res.json(result);
});

exports.listCategories = asyncHandler(async (req, res) => {
  cache(res);
  res.json({ categories: await publicCategories() });
});

exports.listTags = asyncHandler(async (req, res) => {
  cache(res);
  res.json({ tags: await publicTags() });
});

// Shared with the page renderer (controllers/blogSite.controller.js)
exports.helpers = { listPosts, findPost, publicCategories, publicTags };
