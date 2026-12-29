// The admin panel edits the landing pages (and the app's log in and sign up
// screens) through the API, which needs their
// default content: this writes src/content/pages/*.json and the meta tags of
// seo/siteMetadata.json to server/content/siteContent.json. Runs before every
// build (and with `npm run content:sync`); commit the result. The Docker build
// has no server/ folder and skips it. server/test/sitePages.js fails when the
// two are out of step.
const fs = require('fs');
const path = require('path');

const contentDir = path.resolve(__dirname, '..', 'src', 'content');
const metadata = require('../src/seo/siteMetadata.json');
const index = require('../src/content/index.json');

// The app's log in and sign up screens (client/src/content) are edited the same way
const appDir = path.resolve(__dirname, '..', '..', 'client', 'src', 'content');

function buildSiteContent() {
  const appIndex = JSON.parse(fs.readFileSync(path.join(appDir, 'index.json'), 'utf8'));
  return {
    ogImage: metadata.site.defaultOgImage,
    ogImageAlt: metadata.site.ogImageAlt,
    sitemap: metadata.routes.map(({ path: p, changefreq, priority }) => ({ path: p, changefreq, priority })),
    pages: [...index.map((p) => [p, contentDir]), ...appIndex.map((p) => [p, appDir])].map(([page, dir]) => {
      const content = JSON.parse(fs.readFileSync(path.join(dir, 'pages', `${page.key}.json`), 'utf8'));
      const route = page.path && metadata.routes.find((r) => r.path === page.path);
      if (page.path && !route) throw new Error(`${page.path} has no entry in siteMetadata.json`);
      // Search engines read the metadata, visitors the content: they must agree
      if (route && route.h1 !== content.hero.title) throw new Error(`h1 of ${page.path} in siteMetadata.json differs from hero.title in ${page.key}.json`);
      if (route?.faq && JSON.stringify(route.faq) !== JSON.stringify(content.faq.items)) throw new Error(`faq of ${page.path} in siteMetadata.json differs from ${page.key}.json`);
      return {
        ...page,
        seo: route ? { title: route.title, description: route.description, summary: route.summary, ogImage: route.ogImage || '', ogImageAlt: '' } : null,
        content,
      };
    }),
  };
}

if (require.main === module) {
  const serverDir = path.resolve(__dirname, '..', '..', 'server');
  if (fs.existsSync(path.join(serverDir, 'package.json'))) {
    const json = `${JSON.stringify(buildSiteContent(), null, 1)}\n`;
    fs.mkdirSync(path.join(serverDir, 'content'), { recursive: true });
    fs.writeFileSync(path.join(serverDir, 'content', 'siteContent.json'), json);
  }
}

module.exports = { buildSiteContent };
