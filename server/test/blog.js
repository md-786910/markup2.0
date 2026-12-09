// Blog tests: admin API (auth, roles, validation, statuses, scheduling, terms,
// media), public API (published only, search, pagination), rendered pages
// (meta tags, JSON-LD, 404s), sitemap and sanitizing. Run by hand:
//
//   node test/blog.js
//   TEST_MONGODB_URI=mongodb://localhost:27017/kommently_blog_test node test/blog.js
//
// The database is DROPPED before and after, so its name must end in "_test".
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://localhost:27017/kommently_blog_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'blog-test-secret-'.padEnd(48, 'x');
process.env.SENTRY_DSN = '';
process.env.REDIS_URL = '';
process.env.ALLOW_INDEXING = 'true';
process.env.SITE_URL = 'http://127.0.0.1:9'; // no website: pages use the plain fallback shell
for (const k of ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) process.env[k] = '';

const path = require('path');
const zlib = require('zlib');
const r = (m) => require(path.join(__dirname, '..', m));
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

let pass = 0, fail = 0;
function check(name, cond, extra = '') {
  if (cond) pass++; else fail++;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? `  [${extra}]` : ''}`);
}

// A real 2x1 PNG
function png() {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(2, 0); ihdr.writeUInt32BE(1, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.from([0, 255, 0, 0, 0, 0, 255]);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  if (!mongoose.connection.name.endsWith('_test')) throw new Error(`Refusing to drop "${mongoose.connection.name}": test database name must end in _test`);
  await mongoose.connection.dropDatabase();

  const AdminUser = r('models/AdminUser');
  const User = r('models/User');
  const BlogPost = r('models/BlogPost');
  const BlogMedia = r('models/BlogMedia');
  const Activity = r('models/Activity');
  const { signAdminToken } = r('utils/adminSession');

  const mkAdmin = (name, role) => AdminUser.create({ name, email: `${name}@admin.blog.test`, passwordHash: 'a-long-test-password', status: 'active', role, sessionToken: `${name}-s`, twoFactor: { enabled: true } });
  const superadmin = await mkAdmin('blogsuper', 'superadmin');
  const agent = await mkAdmin('blogagent', 'support');
  const customer = await User.create({ name: 'cust', email: 'cust@blog.test', passwordHash: 'x'.repeat(60), role: 'owner', sessionToken: 'cust-s' });
  const customerToken = jwt.sign({ id: customer._id, role: 'owner', sessionToken: 'cust-s' }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });

  const app = r('app');
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, url, { token = signAdminToken(superadmin), body, raw } = {}) => {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
    const res = await fetch(base + url, { method, headers, body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined });
    if (raw) return { status: res.status, text: await res.text(), headers: res.headers };
    let data = null; try { data = await res.json(); } catch {}
    return { status: res.status, data };
  };

  try {
    // --- access
    check('admin blog API refuses a request without a token', (await call('GET', '/api/admin/blog/posts', { token: null })).status === 401);
    check('admin blog API refuses a customer token', (await call('GET', '/api/admin/blog/posts', { token: customerToken })).status === 401);
    check('support agents can manage the blog', (await call('GET', '/api/admin/blog/stats', { token: signAdminToken(agent) })).status === 200);
    check('malformed post id is a 404', (await call('GET', '/api/admin/blog/posts/not-an-id')).status === 404);

    // --- terms and author
    const cat = await call('POST', '/api/admin/blog/categories', { body: { name: 'Design Review', description: 'Reviewing designs', seoTitle: 'Design review articles' } });
    check('create category with a generated slug', cat.status === 201 && cat.data.item.slug === 'design-review', JSON.stringify(cat.data));
    check('duplicate category slug is refused', (await call('POST', '/api/admin/blog/categories', { body: { name: 'Other', slug: 'design-review' } })).status === 409);
    check('invalid slug is refused', (await call('POST', '/api/admin/blog/categories', { body: { name: 'Bad', slug: '../etc' } })).status === 400);
    const tag = await call('POST', '/api/admin/blog/tags', { body: { name: 'Feedback' } });
    const tag2 = await call('POST', '/api/admin/blog/tags', { body: { name: 'Agencies' } });
    check('create tags', tag.status === 201 && tag2.status === 201);
    const author = await call('POST', '/api/admin/blog/authors', { body: { name: 'Dani Rojas', role: 'Product designer', bio: 'Writes about reviews.' } });
    check('create author', author.status === 201 && author.data.item.slug === 'dani-rojas');

    // --- media
    const fd = new FormData();
    fd.append('file', new Blob([png()], { type: 'image/png' }), 'hero.png');
    fd.append('alt', 'A sample image');
    const up = await call('POST', '/api/admin/blog/media', { body: fd });
    check('upload a PNG image', up.status === 201 && /^uploads\/[\w-]+\.png$/.test(up.data.item.path), JSON.stringify(up.data));
    check('image size is read from the file', up.data?.item?.width === 2 && up.data?.item?.height === 1);
    const fakeFd = new FormData();
    fakeFd.append('file', new Blob(['<script>alert(1)</script>'], { type: 'image/png' }), 'x.png');
    const fake = await call('POST', '/api/admin/blog/media', { body: fakeFd });
    check('a non-image sent as image/png is refused', fake.status === 400 && fake.data.code === 'INVALID_IMAGE');
    const svgFd = new FormData();
    svgFd.append('file', new Blob(['<svg/>'], { type: 'image/svg+xml' }), 'x.svg');
    check('SVG uploads are refused', (await call('POST', '/api/admin/blog/media', { body: svgFd })).status === 400);
    check('refused uploads leave no media record', (await BlogMedia.countDocuments()) === 1);

    // --- posts
    const xss = '<h2>Intro</h2><p onclick="steal()">Hello <a href="javascript:alert(1)">bad</a> <a href="https://example.com">site</a></p><script>alert(1)</script><img src="x" onerror="alert(1)"><iframe src="https://evil.test"></iframe>';
    const draft = await call('POST', '/api/admin/blog/posts', {
      body: {
        title: 'How to review a website', excerpt: 'A practical guide.', content: xss,
        category: cat.data.item._id, tags: [tag.data.item._id], author: author.data.item._id,
        featuredImage: { path: up.data.item.path, alt: 'Review board' },
        seo: { metaTitle: 'Website review guide', metaDescription: 'Steps for reviewing a website.', focusKeyword: 'website review' },
      },
    });
    check('create a draft', draft.status === 201 && draft.data.post.status === 'draft', JSON.stringify(draft.data));
    const p = draft.data.post;
    check('slug generated from the title', p.slug === 'how-to-review-a-website');
    check('script, event handlers, javascript: links and iframes are removed',
      !/script|onclick|onerror|javascript:|iframe/i.test(p.content), p.content);
    check('external links get rel=noopener', /href="https:\/\/example.com" target="_blank" rel="noopener noreferrer"/.test(p.content));
    check('draft is not public', (await call('GET', `/api/blog/posts/${p.slug}`, { token: null })).status === 404);
    check('draft page is a 404', (await call('GET', `/api/blog-site/${p.slug}`, { token: null, raw: true })).status === 404);

    const edited = await call('PUT', `/api/admin/blog/posts/${p._id}`, { body: { title: 'How to review a website, step by step', expectedUpdatedAt: p.updatedAt } });
    check('edit a post (slug kept)', edited.status === 200 && edited.data.post.slug === p.slug && edited.data.post.title.endsWith('step by step'));
    check('a stale edit is refused', (await call('PUT', `/api/admin/blog/posts/${p._id}`, { body: { title: 'x', expectedUpdatedAt: p.updatedAt } })).status === 409);

    const noAlt = await call('PUT', `/api/admin/blog/posts/${p._id}`, { body: { status: 'published', featuredImage: { path: up.data.item.path, alt: '' } } });
    check('publishing needs featured image alt text', noAlt.status === 400);
    const pub = await call('PATCH', `/api/admin/blog/posts/${p._id}/status`, { body: { status: 'published' } });
    check('publish now', pub.status === 200 && pub.data.post.status === 'published' && pub.data.post.publishedAt);

    const detail = await call('GET', `/api/blog/posts/${p.slug}`, { token: null });
    check('published post is public by slug', detail.status === 200 && detail.data.post.title.startsWith('How to review'));
    check('public post has no admin fields', detail.data && !('createdBy' in detail.data.post) && !('status' in detail.data.post));
    check('public post has SEO data', detail.data?.post?.seo?.title === 'Website review guide' && detail.data.post.seo.canonical.endsWith(`/blog/${p.slug}`));

    // Scheduled: not public until its time
    const later = new Date(Date.now() + 3600e3).toISOString();
    const sch = await call('POST', '/api/admin/blog/posts', { body: { title: 'Coming soon post', content: '<p>Soon</p>', status: 'published', publishedAt: later } });
    check('a future publication date schedules the post', sch.status === 201 && sch.data.post.status === 'scheduled');
    check('scheduled post is not public', (await call('GET', '/api/blog/posts/coming-soon-post', { token: null })).status === 404);
    await BlogPost.updateOne({ _id: sch.data.post._id }, { publishedAt: new Date(Date.now() - 1000) });
    check('scheduled post is public once its time passes', (await call('GET', '/api/blog/posts/coming-soon-post', { token: null })).status === 200);
    await call('GET', '/api/admin/blog/stats');
    check('admin status follows the schedule', (await BlogPost.findById(sch.data.post._id)).status === 'published');
    check('scheduling needs a date', (await call('POST', '/api/admin/blog/posts', { body: { title: 'No date', content: '<p>x</p>', status: 'scheduled' } })).status === 400);
    check('publishing needs content', (await call('POST', '/api/admin/blog/posts', { body: { title: 'Empty', content: '<p> </p>', status: 'published' } })).status === 400);

    // Unpublish, archive, restore
    const unpub = await call('PATCH', `/api/admin/blog/posts/${sch.data.post._id}/status`, { body: { status: 'draft' } });
    check('unpublish', unpub.status === 200 && unpub.data.post.status === 'draft');
    check('unpublished post is gone from the public API', (await call('GET', '/api/blog/posts/coming-soon-post', { token: null })).status === 404);
    const arch = await call('PATCH', `/api/admin/blog/posts/${sch.data.post._id}/status`, { body: { status: 'archived' } });
    check('archive', arch.status === 200 && arch.data.post.status === 'archived' && arch.data.post.archivedAt);
    const rest = await call('PATCH', `/api/admin/blog/posts/${sch.data.post._id}/status`, { body: { status: 'draft' } });
    check('restore an archived post as a draft', rest.status === 200 && rest.data.post.status === 'draft' && !rest.data.post.archivedAt);

    // Duplicate SEO title warning
    const dup = await call('POST', '/api/admin/blog/posts', { body: { title: 'Another', content: '<p>x</p>', seo: { metaTitle: 'Website review guide' } } });
    check('duplicate meta title gives a warning', dup.status === 201 && dup.data.warnings.length === 1);

    // --- listing, search, pagination
    for (let i = 1; i <= 11; i++) {
      // eslint-disable-next-line no-await-in-loop
      await BlogPost.create({ title: `Bulk post ${i}`, slug: `bulk-post-${i}`, content: '<p>Bulk</p>', status: 'published', publishedAt: new Date(Date.now() - i * 60000), tags: [tag2.data.item._id] });
    }
    const list = await call('GET', '/api/blog/posts?limit=5', { token: null });
    check('public list is paginated', list.status === 200 && list.data.posts.length === 5 && list.data.total === 12 && list.data.totalPages === 3, JSON.stringify({ t: list.data?.total }));
    check('public list has published posts only', list.data.posts.every((x) => !/Coming soon|Another/.test(x.title)));
    const page3 = await call('GET', '/api/blog/posts?limit=5&page=3', { token: null });
    check('last page has the rest', page3.data.posts.length === 2);
    const found = await call('GET', '/api/blog/posts?q=step%20by%20step', { token: null });
    check('search by title', found.data.total === 1 && found.data.posts[0].slug === p.slug);
    check('search text is not a regex', (await call('GET', '/api/blog/posts?q=.*', { token: null })).data.total === 0);
    const byCat = await call('GET', '/api/blog/posts?category=design-review', { token: null });
    check('filter by category', byCat.data.total === 1 && byCat.data.category.name === 'Design Review');
    check('filter by tag', (await call('GET', '/api/blog/posts?tag=agencies', { token: null })).data.total === 11);
    check('unknown category is a 404', (await call('GET', '/api/blog/posts?category=nope', { token: null })).status === 404);
    check('operator injection in query is harmless', (await call('GET', '/api/blog/posts?category[$ne]=x', { token: null })).status !== 500);
    const cats = await call('GET', '/api/blog/categories', { token: null });
    check('public categories list used ones with counts', cats.data.categories.length === 1 && cats.data.categories[0].postCount === 1);

    // --- rendered pages
    const page = await call('GET', `/api/blog-site/${p.slug}`, { token: null, raw: true });
    check('post page renders', page.status === 200 && /text\/html/.test(page.headers.get('content-type')));
    check('post page has its title and description', page.text.includes('<title>Website review guide</title>') && page.text.includes('content="Steps for reviewing a website."'));
    check('post page has a canonical URL', page.text.includes(`<link rel="canonical" href="http://127.0.0.1:9/blog/${p.slug}"`));
    check('post page has Article JSON-LD', /"@type":"BlogPosting"/.test(page.text) && /"@type":"BreadcrumbList"/.test(page.text));
    check('post page has its content and one h1', page.text.includes('<h2>Intro</h2>') && (page.text.match(/<h1>/g) || []).length === 1);
    check('post page has no API script policy', !page.headers.get('content-security-policy'));
    check('post page embeds data for the website app', page.text.includes('id="kommently-blog-data"'));
    const embedded = /<script type="application\/json" id="kommently-blog-data">([\s\S]*?)<\/script>/.exec(page.text);
    check('embedded data cannot close its script tag', embedded && !embedded[1].includes('</'));
    const listPage = await call('GET', '/api/blog-site?page=2', { token: null, raw: true });
    check('blog index page 2 renders', listPage.status === 200 && listPage.text.includes('Page 2 of'));
    check('search result pages are noindex', (await call('GET', '/api/blog-site?q=bulk', { token: null, raw: true })).text.includes('content="noindex, follow"'));
    check('category page renders', (await call('GET', '/api/blog-site/category/design-review', { token: null, raw: true })).status === 200);
    check('tag page renders', (await call('GET', '/api/blog-site/tag/agencies', { token: null, raw: true })).status === 200);
    check('unknown post page is a real 404', (await call('GET', '/api/blog-site/nope', { token: null, raw: true })).status === 404);
    check('unknown nested path is a 404', (await call('GET', '/api/blog-site/a/b/c', { token: null, raw: true })).status === 404);
    check('page past the end is a 404', (await call('GET', '/api/blog-site?page=99', { token: null, raw: true })).status === 404);

    await call('PUT', `/api/admin/blog/posts/${p._id}`, { body: { seo: { metaTitle: 'Website review guide', index: false, follow: true } } });
    check('a noindex post says so', (await call('GET', `/api/blog-site/${p.slug}`, { token: null, raw: true })).text.includes('content="noindex, follow"'));
    const map = await call('GET', '/api/blog-site/sitemap.xml', { token: null, raw: true });
    check('sitemap lists published posts', map.status === 200 && map.text.includes('/blog/bulk-post-1<') && map.text.includes('/blog/tag/agencies<'));
    check('sitemap leaves out drafts and noindex posts', !map.text.includes('coming-soon-post') && !map.text.includes(`/blog/${p.slug}<`));

    // --- deletes
    const delCat = await call('DELETE', `/api/admin/blog/categories/${cat.data.item._id}`);
    check('a category in use is not deleted', delCat.status === 409 && delCat.data.postCount === 1);
    const delMedia = await call('DELETE', `/api/admin/blog/media/${up.data.item._id}`);
    check('an image in use is not deleted', delMedia.status === 409 && delMedia.data.code === 'MEDIA_IN_USE');
    const detach = await call('DELETE', `/api/admin/blog/categories/${cat.data.item._id}?detach=true`);
    check('deleting with detach removes it from posts', detach.status === 200 && !(await BlogPost.findById(p._id)).category);
    check('delete a post', (await call('DELETE', `/api/admin/blog/posts/${p._id}`)).status === 200 && !(await BlogPost.findById(p._id)));
    check('the image can be deleted once unused', (await call('DELETE', `/api/admin/blog/media/${up.data.item._id}`)).status === 200);

    check('blog changes are in the action log', (await Activity.countDocuments({ action: /^blog\./ })) >= 10);
  } finally {
    server.close();
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
