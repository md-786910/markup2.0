const { URLS } = require('../../config/env');
const { logger } = require('../logger');

// Server-rendered blog pages (/blog, /blog/<slug>, /blog/category/<slug>,
// /blog/tag/<slug>). nginx sends these paths to the API, which fills the
// website's own page shell (blog-template.html, written by the website build)
// with the page's meta tags, JSON-LD and readable HTML, so search engines and
// link previews see the post. The website's React app then takes over and
// renders the same page from the embedded data (#kommently-blog-data).

const SITE = {
  name: 'Kommently',
  logo: '/icon-512x512.png',
  ogImage: '/og-image.png',
  twitter: '@Kommently',
};

const indexingAllowed = /^true$/i.test(process.env.ALLOW_INDEXING || '');

const esc = (value = '') => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

// JSON inside <script>: no "</script>" or "<!--" can end it early
const jsonForScript = (data) => JSON.stringify(data)
  .replace(/</g, '\\u003c')
  .replace(/>/g, '\\u003e')
  .replace(/\u2028/g, '\\u2028')
  .replace(/\u2029/g, '\\u2029');

const abs = (path) => (/^https?:\/\//i.test(path || '') ? path : `${URLS.site}${path || '/'}`);

const formatDate = (d) => (d ? new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }) : '');

// ------------------------------------------------------------------ template

const TEMPLATE_TTL = 5 * 60 * 1000;
let cached = { html: null, at: 0 };

// Used when the website's shell can't be fetched: the page still has its
// content and meta tags, without the site's scripts and styles.
const FALLBACK_TEMPLATE = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <link rel="icon" href="/favicon.ico" />
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`;

async function loadTemplate() {
  if (Date.now() - cached.at < TEMPLATE_TTL) return cached.html || FALLBACK_TEMPLATE;
  try {
    const res = await fetch(`${URLS.site}/blog-template.html`, { signal: AbortSignal.timeout(4000) });
    const html = res.ok ? await res.text() : '';
    if (!/<div id="root"><\/div>/.test(html) || !/<\/head>/i.test(html)) throw new Error(`unexpected template (HTTP ${res.status})`);
    cached = { html, at: Date.now() };
  } catch (err) {
    logger.warn({ err: err?.message || err }, 'Blog page template unavailable; using the last one or a plain page');
    // Try again in a minute, keep serving the last good copy meanwhile
    cached = { html: cached.html, at: Date.now() - TEMPLATE_TTL + 60 * 1000 };
  }
  return cached.html || FALLBACK_TEMPLATE;
}

// ------------------------------------------------------------------ head tags

function robots({ index = true, follow = true } = {}) {
  if (!indexingAllowed) return 'noindex, nofollow';
  return `${index ? 'index' : 'noindex'}, ${follow ? 'follow' : 'nofollow'}${index ? ', max-image-preview:large' : ''}`;
}

function headTags(seo) {
  const image = seo.image || abs(SITE.ogImage);
  const tags = [
    `<title>${esc(seo.title)}</title>`,
    `<meta name="description" content="${esc(seo.description)}" data-seo="true" />`,
    `<meta name="robots" content="${esc(seo.robots)}" data-seo="true" />`,
    seo.canonical ? `<link rel="canonical" href="${esc(seo.canonical)}" data-seo="true" />` : '',
    `<meta property="og:title" content="${esc(seo.ogTitle || seo.title)}" data-seo="true" />`,
    `<meta property="og:description" content="${esc(seo.ogDescription || seo.description)}" data-seo="true" />`,
    `<meta property="og:type" content="${esc(seo.ogType || 'website')}" data-seo="true" />`,
    seo.canonical ? `<meta property="og:url" content="${esc(seo.canonical)}" data-seo="true" />` : '',
    `<meta property="og:image" content="${esc(image)}" data-seo="true" />`,
    `<meta property="og:image:alt" content="${esc(seo.imageAlt || seo.title)}" data-seo="true" />`,
    `<meta property="og:site_name" content="${SITE.name}" data-seo="true" />`,
    `<meta property="og:locale" content="en_US" data-seo="true" />`,
    seo.publishedTime ? `<meta property="article:published_time" content="${esc(new Date(seo.publishedTime).toISOString())}" data-seo="true" />` : '',
    seo.modifiedTime ? `<meta property="article:modified_time" content="${esc(new Date(seo.modifiedTime).toISOString())}" data-seo="true" />` : '',
    `<meta name="twitter:card" content="summary_large_image" data-seo="true" />`,
    `<meta name="twitter:site" content="${SITE.twitter}" data-seo="true" />`,
    `<meta name="twitter:title" content="${esc(seo.ogTitle || seo.title)}" data-seo="true" />`,
    `<meta name="twitter:description" content="${esc(seo.ogDescription || seo.description)}" data-seo="true" />`,
    `<meta name="twitter:image" content="${esc(image)}" data-seo="true" />`,
    ...(seo.jsonLd || []).map((s) => `<script type="application/ld+json" data-seo="true">${jsonForScript(s)}</script>`),
  ];
  return tags.filter(Boolean).join('\n    ');
}

const publisher = () => ({
  '@type': 'Organization',
  name: SITE.name,
  url: URLS.site,
  logo: { '@type': 'ImageObject', url: abs(SITE.logo) },
});

function breadcrumbSchema(items) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({ '@type': 'ListItem', position: i + 1, name: item.name, item: abs(item.path) })),
  };
}

// ------------------------------------------------------------------ body HTML

function breadcrumbs(items) {
  return `<nav class="kb-crumbs" aria-label="Breadcrumb"><ol>${items.map((item, i) => (i === items.length - 1
    ? `<li aria-current="page">${esc(item.name)}</li>`
    : `<li><a href="${esc(item.path)}">${esc(item.name)}</a></li>`)).join('')}</ol></nav>`;
}

function card(post) {
  const img = post.featuredImage
    ? `<a class="kb-card-media" href="${esc(post.url)}" tabindex="-1"><img src="${esc(post.featuredImage.card)}" alt="${esc(post.featuredImage.alt)}" loading="lazy" /></a>`
    : '';
  return `<article class="kb-card">${img}<div class="kb-card-body">
    ${post.category ? `<a class="kb-chip" href="${esc(post.category.url)}">${esc(post.category.name)}</a>` : ''}
    <h3 class="kb-card-title"><a href="${esc(post.url)}">${esc(post.title)}</a></h3>
    <p class="kb-card-text">${esc(post.excerpt)}</p>
    <p class="kb-meta">${post.author ? `${esc(post.author.name)} · ` : ''}<time datetime="${esc(new Date(post.publishedAt).toISOString())}">${esc(formatDate(post.publishedAt))}</time></p>
    <a class="kb-more" href="${esc(post.url)}">Read more<span class="kb-sr"> about ${esc(post.title)}</span></a>
  </div></article>`;
}

function pageLink(basePath, page, q) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (page > 1) params.set('page', String(page));
  const s = params.toString();
  return s ? `${basePath}?${s}` : basePath;
}

function listBody({ heading, intro, crumbs, result, categories, basePath, activeCategory }) {
  const filters = categories.length
    ? `<nav class="kb-filters" aria-label="Categories"><a href="/blog"${activeCategory ? '' : ' aria-current="page"'}>All</a>${categories.map((c) => `<a href="${esc(c.url)}"${activeCategory === c.slug ? ' aria-current="page"' : ''}>${esc(c.name)}</a>`).join('')}</nav>`
    : '';
  const cards = result.posts.length
    ? `<div class="kb-grid">${result.posts.map(card).join('')}</div>`
    : `<p class="kb-empty">${result.q ? 'No posts match your search.' : 'No posts here yet.'}</p>`;
  const pages = result.totalPages > 1
    ? `<nav class="kb-pages" aria-label="Pagination">${result.page > 1 ? `<a rel="prev" href="${esc(pageLink(basePath, result.page - 1, result.q))}">Newer posts</a>` : ''}<span>Page ${result.page} of ${result.totalPages}</span>${result.page < result.totalPages ? `<a rel="next" href="${esc(pageLink(basePath, result.page + 1, result.q))}">Older posts</a>` : ''}</nav>`
    : '';
  return `<main class="kb"><header class="kb-head">${breadcrumbs(crumbs)}<h1>${esc(heading)}</h1>${intro ? `<p class="kb-intro">${esc(intro)}</p>` : ''}
    <form class="kb-search" action="${esc(basePath)}" method="get" role="search"><label class="kb-sr" for="kb-q">Search posts</label><input id="kb-q" type="search" name="q" value="${esc(result.q || '')}" placeholder="Search posts" maxlength="100" /><button type="submit">Search</button></form>
    ${filters}</header>${cards}${pages}</main>`;
}

// Same icons as the website's ShareLinks (website/src/pages/BlogPage.js)
const SHARE_ICONS = {
  linkedin: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z"/></svg>',
  x: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>',
  facebook: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M24 12.07C24 5.41 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.04V9.41c0-3.02 1.8-4.7 4.54-4.7 1.31 0 2.68.24 2.68.24v2.97h-1.5c-1.5 0-1.96.93-1.96 1.89v2.26h3.32l-.53 3.5h-2.8V24C19.62 23.1 24 18.1 24 12.07"/></svg>',
  email: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 7 8.5 6 8.5-6"/></svg>',
};

function shareLinks(post, url) {
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(post.title);
  return `<div class="kb-share"><span>Share</span>
    <a href="https://www.linkedin.com/sharing/share-offsite/?url=${u}" rel="noopener noreferrer" target="_blank" class="kb-share-linkedin" aria-label="Share on LinkedIn" title="LinkedIn">${SHARE_ICONS.linkedin}</a>
    <a href="https://twitter.com/intent/tweet?url=${u}&amp;text=${t}" rel="noopener noreferrer" target="_blank" class="kb-share-x" aria-label="Share on X" title="X">${SHARE_ICONS.x}</a>
    <a href="https://www.facebook.com/sharer/sharer.php?u=${u}" rel="noopener noreferrer" target="_blank" class="kb-share-facebook" aria-label="Share on Facebook" title="Facebook">${SHARE_ICONS.facebook}</a>
    <a href="mailto:?subject=${t}&amp;body=${u}" class="kb-share-email" aria-label="Share by email" title="Email">${SHARE_ICONS.email}</a></div>`;
}

function postBody(post, related, crumbs) {
  const url = abs(post.url);
  const author = post.author
    ? `<div class="kb-author">${post.author.photo ? `<img src="${esc(post.author.photo)}" alt="" width="48" height="48" />` : ''}<div><p class="kb-author-name">${esc(post.author.name)}</p>${post.author.role ? `<p class="kb-author-role">${esc(post.author.role)}</p>` : ''}</div></div>`
    : '';
  return `<main class="kb kb-post"><article><header class="kb-head">${breadcrumbs(crumbs)}
    ${post.category ? `<a class="kb-chip" href="${esc(post.category.url)}">${esc(post.category.name)}</a>` : ''}
    <h1>${esc(post.title)}</h1>
    <p class="kb-meta">${post.author ? `By ${esc(post.author.name)} · ` : ''}<time datetime="${esc(new Date(post.publishedAt).toISOString())}">${esc(formatDate(post.publishedAt))}</time> · ${post.readingMinutes} min read</p>
    </header>
    ${post.featuredImage ? `<figure class="kb-hero"><img src="${esc(post.featuredImage.url)}" alt="${esc(post.featuredImage.alt)}" /></figure>` : ''}
    <div class="kb-content">${post.content}</div>
    <footer class="kb-post-foot">
      ${post.tags.length ? `<ul class="kb-tags" aria-label="Tags">${post.tags.map((t) => `<li><a href="${esc(t.url)}">#${esc(t.name)}</a></li>`).join('')}</ul>` : ''}
      ${post.showShare !== false ? shareLinks(post, url) : ''}
      ${author}
      ${post.author?.bio ? `<p class="kb-author-bio">${esc(post.author.bio)}</p>` : ''}
    </footer></article>
    ${related.length ? `<section class="kb-related" aria-labelledby="kb-related-h"><h2 id="kb-related-h">Related posts</h2><div class="kb-grid">${related.map(card).join('')}</div></section>` : ''}
    <p class="kb-back"><a href="/blog">All posts</a> · <a href="/website-review">Website review</a> · <a href="/pricing">Pricing</a></p>
  </main>`;
}

// ------------------------------------------------------------------ pages

async function render({ seo, body, data }) {
  const template = await loadTemplate();
  // Replacements are functions: in a plain string, "$'" in a post would be a pattern
  return template
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\b[^>]*data-blog-template[^>]*>/gi, '')
    .replace('</head>', () => `    ${headTags(seo)}\n  </head>`)
    .replace('<div id="root"></div>', () => `<div id="root">${body}</div><script type="application/json" id="kommently-blog-data">${jsonForScript(data)}</script>`);
}

function listPage({ kind, result, categories, term, path, search }) {
  const heading = kind === 'category' ? term.name : kind === 'tag' ? `Posts tagged “${term.name}”` : 'Blog';
  const intro = kind === 'blog'
    ? 'Guides and notes on website feedback and design review from the Kommently team.'
    : (term.description || '');
  const titleBase = kind === 'category' ? (term.seoTitle || `${term.name} | ${SITE.name} Blog`)
    : kind === 'tag' ? `${term.name} | ${SITE.name} Blog` : `Blog | ${SITE.name}`;
  const title = result.page > 1 ? `${titleBase} (page ${result.page})` : titleBase;
  const description = (kind === 'category' && term.seoDescription) || intro
    || `Posts about ${term.name} on the ${SITE.name} blog.`;
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'Blog', path: '/blog' }];
  if (term) crumbs.push({ name: term.name, path });
  // Search results are not indexed; later pages are, each with its own URL
  const canonical = search ? null : abs(pageLink(path, result.page));
  return render({
    seo: {
      title,
      description,
      robots: search || result.total === 0 ? 'noindex, follow' : robots(),
      canonical,
      jsonLd: [
        { '@context': 'https://schema.org', '@type': 'CollectionPage', name: heading, description, url: abs(path), isPartOf: { '@type': 'WebSite', name: SITE.name, url: URLS.site } },
        breadcrumbSchema(term ? crumbs : crumbs.slice(0, 2)),
      ],
    },
    body: listBody({ heading, intro, crumbs, result, categories, basePath: path, activeCategory: kind === 'category' ? term.slug : null }),
    data: { kind, path, query: { page: result.page, q: result.q }, list: { ...result, context: undefined }, categories, term: term ? { name: term.name, slug: term.slug, description: term.description || '', seoTitle: term.seoTitle || '', seoDescription: term.seoDescription || '' } : null },
  });
}

function postPage({ post, related }) {
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'Blog', path: '/blog' }];
  if (post.category) crumbs.push({ name: post.category.name, path: post.category.url });
  crumbs.push({ name: post.title, path: post.url });
  const article = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.seo.description,
    url: abs(post.url),
    mainEntityOfPage: { '@type': 'WebPage', '@id': post.seo.canonical },
    datePublished: new Date(post.publishedAt).toISOString(),
    dateModified: new Date(post.updatedAt || post.publishedAt).toISOString(),
    author: post.author ? { '@type': 'Person', name: post.author.name, ...(post.author.role ? { jobTitle: post.author.role } : {}) } : publisher(),
    publisher: publisher(),
    ...(post.seo.ogImage ? { image: [post.seo.ogImage] } : {}),
    ...(post.category ? { articleSection: post.category.name } : {}),
    ...(post.seo.keywords?.length ? { keywords: post.seo.keywords.join(', ') } : {}),
  };
  return render({
    seo: {
      title: post.seo.title,
      description: post.seo.description,
      robots: robots({ index: post.seo.index, follow: post.seo.follow }),
      canonical: post.seo.canonical,
      ogTitle: post.seo.ogTitle,
      ogDescription: post.seo.ogDescription,
      ogType: 'article',
      image: post.seo.ogImage,
      imageAlt: post.featuredImage?.alt,
      publishedTime: post.publishedAt,
      modifiedTime: post.updatedAt,
      jsonLd: [article, breadcrumbSchema(crumbs)],
    },
    body: postBody(post, related, crumbs),
    data: { kind: 'post', path: post.url, post, related },
  });
}

function notFoundPage(path) {
  return render({
    seo: { title: `Page Not Found | ${SITE.name}`, description: 'This blog page does not exist.', robots: 'noindex, nofollow' },
    body: `<main class="kb"><header class="kb-head"><h1>Post not found</h1><p class="kb-intro">This post may have moved or is no longer published.</p><p><a href="/blog">Go to the blog</a></p></header></main>`,
    data: { kind: 'notFound', path },
  });
}

module.exports = { listPage, postPage, notFoundPage, esc, abs, indexingAllowed };
