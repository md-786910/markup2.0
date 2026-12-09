const asyncHandler = require('../utils/asyncHandler');
const BlogPost = require('../models/BlogPost');
const BlogCategory = require('../models/BlogCategory');
const BlogTag = require('../models/BlogTag');
const { helpers } = require('./blogPublic.controller');
const { listPage, postPage, notFoundPage, esc, abs, indexingAllowed } = require('../utils/blog/renderPage');
const { isValidSlug } = require('../utils/blog/slug');

// Blog pages as HTML for the website host (nginx rewrites /blog/* to
// /api/blog-site/*, see deploy/nginx/kommently.conf). Under /api so a reviewed
// site's own /blog links on the API host still reach the proxy catch-all.

function sendHtml(res, status, html) {
  // The website host sets its own security headers (nginx); this response
  // must not carry the API's script-free policy, or the site's scripts stop
  res.removeHeader('Content-Security-Policy');
  res.status(status).type('html');
  res.setHeader('Cache-Control', 'no-cache');
  res.send(html);
}

const search = (req) => (typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '');

async function renderList(req, res, kind, slug) {
  const query = { page: req.query.page, q: search(req) };
  if (kind === 'category') query.category = slug;
  if (kind === 'tag') query.tag = slug;
  const result = await helpers.listPosts(query);
  if (!result) return sendHtml(res, 404, await notFoundPage(req.originalUrl));
  // A page past the end is not a page
  if (result.page > result.totalPages) return sendHtml(res, 404, await notFoundPage(req.originalUrl));
  const term = kind === 'category' ? result.context.category : kind === 'tag' ? result.context.tag : null;
  // An empty tag/category page is not worth indexing; nor is a tag with no posts at all
  if (term && result.total === 0 && !query.q) return sendHtml(res, 404, await notFoundPage(req.originalUrl));
  const path = kind === 'blog' ? '/blog' : `/blog/${kind}/${slug}`;
  const html = await listPage({ kind, result, categories: await helpers.publicCategories(), term, path, search: !!query.q });
  return sendHtml(res, 200, html);
}

exports.index = asyncHandler(async (req, res) => renderList(req, res, 'blog'));
exports.category = asyncHandler(async (req, res) => renderList(req, res, 'category', req.params.slug));
exports.tag = asyncHandler(async (req, res) => renderList(req, res, 'tag', req.params.slug));

exports.post = asyncHandler(async (req, res) => {
  const result = await helpers.findPost(req.params.slug);
  if (!result) return sendHtml(res, 404, await notFoundPage(req.originalUrl));
  return sendHtml(res, 200, await postPage(result));
});

exports.notFound = asyncHandler(async (req, res) => sendHtml(res, 404, await notFoundPage(req.originalUrl)));

// /blog/sitemap.xml: the blog index, every indexable post, and categories and
// tags that have posts. Listed in robots.txt when indexing is on.
exports.sitemap = asyncHandler(async (req, res) => {
  const posts = await BlogPost.find({ ...BlogPost.visibleQuery(), 'seo.index': { $ne: false }, 'seo.canonicalUrl': { $in: ['', null] } })
    .select('slug updatedAt publishedAt category tags').sort({ publishedAt: -1 }).limit(50000).lean();
  const catIds = new Set(posts.filter((p) => p.category).map((p) => String(p.category)));
  const tagIds = new Set(posts.flatMap((p) => (p.tags || []).map(String)));
  const [cats, tags] = await Promise.all([
    BlogCategory.find({ _id: { $in: [...catIds] } }).select('slug updatedAt').lean(),
    BlogTag.find({ _id: { $in: [...tagIds] } }).select('slug updatedAt').lean(),
  ]);
  const latest = posts[0]?.updatedAt;
  const url = (path, lastmod) => `  <url><loc>${esc(abs(path))}</loc>${lastmod ? `<lastmod>${new Date(lastmod).toISOString()}</lastmod>` : ''}</url>`;
  const lines = indexingAllowed ? [
    url('/blog', latest),
    ...posts.filter((p) => isValidSlug(p.slug, 120)).map((p) => url(`/blog/${p.slug}`, p.updatedAt)),
    ...cats.map((c) => url(`/blog/category/${c.slug}`, c.updatedAt)),
    ...tags.map((t) => url(`/blog/tag/${t.slug}`, t.updatedAt)),
  ] : [];
  res.removeHeader('Content-Security-Policy');
  res.type('application/xml');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${lines.join('\n')}\n</urlset>\n`);
});
