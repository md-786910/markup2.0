const fs = require('fs');
const path = require('path');
const { absoluteUrl, indexingAllowed, metadata } = require('./seo-build-utils.cjs');

const publicDir = path.resolve(__dirname, '..', 'public');

// Search results cut titles after ~60 characters and descriptions after ~160
metadata.routes.forEach((route) => {
  if (route.title.length > 60) console.warn(`SEO: title of ${route.path} is ${route.title.length} characters (keep it under 60)`);
  if (route.description.length > 160) console.warn(`SEO: description of ${route.path} is ${route.description.length} characters (keep it under 160)`);
});

// Fallback: nginx serves /sitemap.xml from the API, which knows when a page was
// last changed (server/controllers/sitePage.controller.js)
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${metadata.routes.map((route) => `  <url>
    <loc>${absoluteUrl(route.path)}</loc>
    <changefreq>${route.changefreq}</changefreq>
    <priority>${route.priority.toFixed(1)}</priority>
  </url>`).join('\n')}
</urlset>
`;

// With indexing off, crawling stays allowed on purpose: every page then carries
// `noindex`, and search engines must be able to fetch a page to see that and drop
// it from their results. `Disallow: /` would keep already-indexed pages listed.
// No sitemap is advertised.
const robots = !indexingAllowed ? `User-agent: *
Allow: /
` : `User-agent: *
Allow: /
${metadata.blockedPaths.map((blockedPath) => `Disallow: ${blockedPath}`).join('\n')}

Sitemap: ${absoluteUrl('/sitemap.xml')}
Sitemap: ${absoluteUrl('/blog/sitemap.xml')}
`;

fs.writeFileSync(path.join(publicDir, 'sitemap.xml'), sitemap);
fs.writeFileSync(path.join(publicDir, 'robots.txt'), robots);
