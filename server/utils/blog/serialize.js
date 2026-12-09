const { URLS } = require('../../config/env');
const { imageUrl } = require('./images');
const { htmlToText } = require('./sanitizeBlogHtml');

// Shapes blog records for the public API and the rendered blog pages. Only
// fields meant for readers: no admin ids, no draft data.

const postPath = (slug) => `/blog/${slug}`;
const siteUrl = (path) => `${URLS.site}${path}`;

function image(storedPath, alt = '') {
  if (!storedPath) return null;
  return {
    url: imageUrl(storedPath, 1600),
    card: imageUrl(storedPath, 800),
    og: imageUrl(storedPath, 1200),
    alt: alt || '',
  };
}

function category(c) {
  if (!c || !c.slug) return null;
  return { name: c.name, slug: c.slug, description: c.description || '', url: `/blog/category/${c.slug}` };
}

function tag(t) {
  return { name: t.name, slug: t.slug, url: `/blog/tag/${t.slug}` };
}

function author(a) {
  if (!a || !a.name) return null;
  return { name: a.name, slug: a.slug, role: a.role || '', bio: a.bio || '', photo: imageUrl(a.photo, 160) };
}

// Text for cards and meta descriptions: the excerpt, else the start of the post
function summary(post, max = 160) {
  const text = post.excerpt || htmlToText(post.content);
  return text.length > max ? `${text.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : text;
}

function publicPost(post, { full = false } = {}) {
  const out = {
    id: String(post._id),
    title: post.title,
    slug: post.slug,
    url: postPath(post.slug),
    excerpt: summary(post, 220),
    readingMinutes: post.readingMinutes || 1,
    publishedAt: post.publishedAt,
    updatedAt: post.updatedAt,
    featured: !!post.featured,
    featuredImage: image(post.featuredImage?.path, post.featuredImage?.alt),
    category: category(post.category),
    tags: (post.tags || []).filter((t) => t && t.slug).map(tag),
    author: author(post.author),
  };
  if (full) {
    const seo = post.seo || {};
    out.content = post.content || '';
    out.showShare = post.showShare !== false;
    out.seo = {
      title: seo.metaTitle || post.title,
      description: seo.metaDescription || summary(post, 160),
      canonical: seo.canonicalUrl || siteUrl(postPath(post.slug)),
      ogTitle: seo.ogTitle || seo.metaTitle || post.title,
      ogDescription: seo.ogDescription || seo.metaDescription || summary(post, 200),
      ogImage: imageUrl(seo.ogImage, 1200) || out.featuredImage?.og || null,
      index: seo.index !== false,
      follow: seo.follow !== false,
      // For Article structured data (keywords), with the tag names
      keywords: [...new Set([seo.focusKeyword, ...(seo.secondaryKeywords || []), ...out.tags.map((t) => t.name)].filter(Boolean))],
    };
  }
  return out;
}

module.exports = { publicPost, category, tag, author, summary, siteUrl, postPath, image };
