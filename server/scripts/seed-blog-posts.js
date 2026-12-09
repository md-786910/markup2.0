/**
 * Adds the starter blog posts (scripts/blog-seed/posts-*.js) with their
 * featured images, categories, tags and author. Safe to run more than once:
 * nothing is updated or deleted. A post, category, tag or author whose slug
 * already exists is left as it is, and an image already in the media library
 * (same file name) is reused instead of uploaded again.
 *
 * Usage: npm run seed:blog   (or: node scripts/seed-blog-posts.js)
 */

require('../config/env');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const { saveBuffer } = require('../utils/fileStorage');
const { sanitizeBlogHtml, readingMinutes } = require('../utils/blog/sanitizeBlogHtml');
const { slugify } = require('../utils/blog/slug');
const BlogPost = require('../models/BlogPost');
const BlogCategory = require('../models/BlogCategory');
const BlogTag = require('../models/BlogTag');
const BlogAuthor = require('../models/BlogAuthor');
const BlogMedia = require('../models/BlogMedia');
const { CATEGORIES } = require('./seedBlogCategories');
const FAQS = require('./blog-seed/faqs');

const SEED_DIR = path.join(__dirname, 'blog-seed');
const POSTS = ['posts-1', 'posts-2', 'posts-3', 'posts-4'].flatMap((f) => require(`./blog-seed/${f}`));

const AUTHOR = {
  name: 'Kommently Team',
  slug: 'kommently-team',
  role: 'Product team',
  bio: 'The people who build Kommently, a tool for reviewing websites, PDFs and images with comments pinned to the page. We write about feedback, review workflows and working with clients.',
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// The post's FAQ as an H2 section, placed before its conclusion
function withFaq(slug, html) {
  const faq = FAQS[slug];
  if (!faq) return html;
  const section = `<h2>Frequently asked questions</h2>\n${faq.map(([q, a]) => `<h3>${esc(q)}</h3>\n<p>${esc(a)}</p>`).join('\n')}\n\n`;
  return html.includes('<h2>Conclusion</h2>') ? html.replace('<h2>Conclusion</h2>', `${section}<h2>Conclusion</h2>`) : html + section;
}

// Find by slug, else create (an existing record is never written to). Returns [doc, created].
async function ensure(Model, doc) {
  const existing = await Model.findOne({ slug: doc.slug });
  return existing ? [existing, false] : [await Model.create(doc), true];
}

async function ensureImage({ file, alt }, counts) {
  const existing = await BlogMedia.findOne({ originalName: file });
  if (existing) return existing;
  const buffer = await fs.promises.readFile(path.join(SEED_DIR, 'images', file));
  const stored = await saveBuffer(buffer, { subdir: '', ext: '.webp', mimetype: 'image/webp' });
  counts.images += 1;
  return BlogMedia.create({ path: stored, originalName: file, mimetype: 'image/webp', size: buffer.length, width: 1600, height: 900, alt });
}

async function main() {
  await connectDB();
  const counts = { posts: 0, skipped: 0, categories: 0, tags: 0, images: 0, author: 0 };

  const [author, authorCreated] = await ensure(BlogAuthor, AUTHOR);
  if (authorCreated) counts.author = 1;

  for (const post of POSTS) {
    /* eslint-disable no-await-in-loop */
    if (await BlogPost.exists({ slug: post.slug })) {
      counts.skipped += 1;
      console.log(`Kept      ${post.slug} (already exists)`);
      continue;
    }

    const categoryDef = CATEGORIES.find((c) => c.slug === post.category);
    if (!categoryDef) throw new Error(`Unknown category "${post.category}" in ${post.slug}`);
    const [category, catCreated] = await ensure(BlogCategory, categoryDef);
    if (catCreated) counts.categories += 1;

    const tags = [];
    for (const name of post.tags) {
      const [tag, tagCreated] = await ensure(BlogTag, { name, slug: slugify(name) });
      if (tagCreated) counts.tags += 1;
      tags.push(tag._id);
    }

    const media = await ensureImage(post.image, counts);
    const content = sanitizeBlogHtml(withFaq(post.slug, post.content));

    await BlogPost.create({
      title: post.title,
      slug: post.slug,
      excerpt: post.excerpt,
      content,
      readingMinutes: readingMinutes(content),
      featuredImage: { path: media.path, alt: post.image.alt },
      category: category._id,
      tags,
      author: author._id,
      status: 'published',
      publishedAt: new Date(post.publishedAt),
      featured: Boolean(post.featured),
      // canonicalUrl stays empty: the page is its own canonical (SITE_URL/blog/<slug>)
      seo: { ...post.seo, canonicalUrl: '', index: true, follow: true },
    });
    counts.posts += 1;
    console.log(`Added     ${post.slug}`);
    /* eslint-enable no-await-in-loop */
  }

  console.log(`\nPosts: ${counts.posts} added, ${counts.skipped} already there.`);
  console.log(`Also added: ${counts.images} images, ${counts.categories} categories, ${counts.tags} tags, ${counts.author} author.`);
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
