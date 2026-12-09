const fs = require('fs');
const path = require('path');
const {
  escapeHtml,
  metadata,
  renderFallback,
  renderJsonLd,
  renderMeta,
} = require('./seo-build-utils.cjs');

const buildDir = path.resolve(__dirname, '..', 'build');
const indexPath = path.join(buildDir, 'index.html');
const template = fs.readFileSync(indexPath, 'utf8')
  .replace(/<title>.*?<\/title>/gi, '')
  .replace(/<meta\b[^>]*data-seo="true"[^>]*>/gi, '')
  .replace(/<link\b[^>]*data-seo="true"[^>]*>/gi, '')
  .replace(/<script\b[^>]*type="application\/ld\+json"[^>]*data-seo="true"[^>]*>[\s\S]*?<\/script>/gi, '')
  .replace(/<div id="root">[\s\S]*?<\/div><\/body>/i, '<div id="root"></div></body>');

function renderPage(route) {
  const headTags = `${renderMeta(route)}\n    ${renderJsonLd(route)}`;
  return template
    .replace('</head>', `${headTags}</head>`)
    .replace('<div id="root"></div>', `<div id="root">${renderFallback(route)}</div>`);
}

metadata.routes.forEach((route) => {
  const outputDir = route.path === '/' ? buildDir : path.join(buildDir, route.path.replace(/^\//, ''));
  fs.mkdirSync(outputDir, { recursive: true });
  fs.writeFileSync(path.join(outputDir, 'index.html'), renderPage(route));
});

// Page shell for the blog: the API fills it with each blog page's meta tags
// and content (server/utils/blog/renderPage.js fetches /blog-template.html)
fs.writeFileSync(path.join(buildDir, 'blog-template.html'), template
  .replace('</head>', '<meta name="robots" content="noindex" data-blog-template="true" /></head>'));

// Served by nginx with a real 404 status for unknown paths (no soft 404s);
// the app then renders its own not-found page.
const notFoundTitle = `Page Not Found | ${metadata.site.name}`;
fs.writeFileSync(path.join(buildDir, '404.html'), template
  .replace('</head>', `<title>${escapeHtml(notFoundTitle)}</title>
    <meta name="robots" content="noindex, nofollow" data-seo="true" /></head>`));
