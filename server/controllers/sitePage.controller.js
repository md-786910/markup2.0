const asyncHandler = require('../utils/asyncHandler');
const SitePage = require('../models/SitePage');
const SitePageRevision = require('../models/SitePageRevision');
const { URLS } = require('../config/env');
const { getPlansWithOverrides, getDefaultTrialDaysAsync } = require('../config/plans');
const { SHARED_KEY } = require('../utils/email/templates');
const { renderSample } = require('../utils/email/samples');
const { emailContent } = require('../utils/siteContent/emailContent');
const { logAdminAction } = require('../utils/activityLogger');
const { renderSitePage, indexingAllowed } = require('../utils/siteContent/renderPage');
const {
  PAGES, OPTIONS, LIST_SIZES, ContentError, cleanValue, cleanSeo, cleanEmail, emailVars, mapTexts, defaultOgImage, difference, imageUrls, publicChanges, resolvePage, sitemap,
} = require('../utils/siteContent');

// Landing pages of the marketing website: what admins changed on them
// (/api/admin/site-pages, every admin role, like the blog), the public changes
// (/api/site-content) and the pages with the changes in (/api/site-page/*).
// The texts of the emails are edited and stored the same way, but have their
// own address (/api/admin/emails) and are never public.

const HISTORY = 30;

const EMAIL_PAGES = [...PAGES.values()].filter((p) => p.email);
const WEB_PAGES = [...PAGES.values()].filter((p) => !p.email);

// Which of the two the routes after it are about
exports.only = (kind) => (req, res, next) => { req.contentKind = kind; next(); };
const pageOr404 = (fn) => asyncHandler(async (req, res, next) => {
  const page = PAGES.get(req.params.key);
  if (!page || !!page.email !== (req.contentKind === 'emails')) return res.status(404).json({ message: 'Page not found' });
  return fn(req, res, page, next);
});
// appPath, previewPath: the app's log in and sign up screens (client/src/content)
const urlOf = (page) => (page.path ? `${URLS.site}${page.path}` : page.appPath ? `${URLS.app}${page.appPath}` : null);
// Pages without an address of their own are previewed where they show
const PREVIEW_PATHS = { site: '/', 'compare-facts': '/compare' };
const previewUrlOf = (page) => `${page.app ? `${URLS.app}${page.previewPath}` : `${URLS.site}${page.path || PREVIEW_PATHS[page.key]}`}?admin-preview=1`;
// Pages of the website a link can go to, for the form's list
const LINK_PAGES = [
  ...[...PAGES.values()].filter((p) => p.path).map((p) => ({ value: p.path, label: p.name })),
  { value: '/blog', label: 'Blog' },
];
const PAGE_NAMES = Object.fromEntries(WEB_PAGES.map((p) => [p.key, p.name]));

const isChanged = (doc) => !!doc && (Object.keys(doc.content || {}).length > 0 || Object.keys(doc.seo || {}).length > 0);

exports.list = asyncHandler(async (req, res) => {
  const [rows, indexing] = await Promise.all([SitePage.find().lean(), indexingAllowed()]);
  const docs = new Map(rows.map((d) => [d.key, d]));
  res.json({
    indexing,
    pages: WEB_PAGES.map((page) => {
      const doc = docs.get(page.key);
      return {
        key: page.key, name: page.name, group: page.group, path: page.path, app: !!page.app, url: urlOf(page),
        ...resolvePage(page, doc), phrase: doc?.phrase || '', // for the SEO check
        changed: isChanged(doc), updatedAt: doc?.updatedAt || null, updatedByName: doc?.updatedByName || null,
      };
    }),
  });
});

exports.listEmails = asyncHandler(async (req, res) => {
  const docs = new Map((await SitePage.find({ key: { $in: EMAIL_PAGES.map((p) => p.key) } }).lean()).map((d) => [d.key, d]));
  res.json({
    emails: EMAIL_PAGES.map((page) => {
      const doc = docs.get(page.key);
      const { content } = resolvePage(page, doc);
      return {
        key: page.key, name: page.name, group: page.group, when: page.when, subjects: [...new Set(Object.values(content).map((c) => c.subject).filter(Boolean))],
        changed: isChanged(doc), updatedAt: doc?.updatedAt || null, updatedByName: doc?.updatedByName || null,
      };
    }),
  });
});

const historyOf = (page) => SitePageRevision.find({ key: page.key }).sort({ version: -1 }).limit(HISTORY).select('version adminName createdAt').lean();

async function emailDetail(page, doc) {
  const vars = {};
  mapTexts(page.content, (text, path) => { vars[path] = emailVars(page, path); });
  return {
    page: {
      key: page.key, name: page.name, group: page.group, when: page.when, sections: page.sections || {}, email: true,
      version: doc?.version || 0, updatedAt: doc?.updatedAt || null, updatedByName: doc?.updatedByName || null,
      ...resolvePage(page, doc),
    },
    defaults: { content: page.content, seo: null },
    fields: { options: {}, listSizes: [], links: [], pageNames: Object.fromEntries(EMAIL_PAGES.map((p) => [p.key, p.name])), vars },
    images: {},
    history: await historyOf(page),
  };
}

async function detail(page, doc) {
  if (page.email) return emailDetail(page, doc);
  const current = resolvePage(page, doc);
  const [indexing, rows] = await Promise.all([indexingAllowed(), SitePage.find({ key: { $ne: page.key } }).select('key seo phrase').lean()]);
  const docs = new Map(rows.map((d) => [d.key, d]));
  const history = await historyOf(page);
  return {
    page: {
      key: page.key, name: page.name, group: page.group, path: page.path, url: urlOf(page), previewUrl: previewUrlOf(page), phrase: doc?.phrase || '',
      version: doc?.version || 0, updatedAt: doc?.updatedAt || null, updatedByName: doc?.updatedByName || null,
      ...current,
    },
    defaults: { content: page.content, seo: page.seo },
    fields: { options: OPTIONS, listSizes: LIST_SIZES.map(([re, min, max]) => ({ pattern: re.source, min, max })), defaultOgImage, links: LINK_PAGES, pageNames: PAGE_NAMES },
    images: imageUrls([current, page.content, { ogImage: defaultOgImage }]),
    history,
    indexing,
    // The other pages' search texts: two pages with the same ones compete
    others: [...PAGES.values()].filter((p) => p.seo && p.key !== page.key).map((p) => {
      const { seo } = resolvePage(p, docs.get(p.key));
      return { name: p.name, title: seo.title, description: seo.description, phrase: docs.get(p.key)?.phrase || '' };
    }),
  };
}

exports.get = pageOr404(async (req, res, page) => {
  res.json(await detail(page, await SitePage.findOne({ key: page.key }).lean()));
});

exports.update = pageOr404(async (req, res, page) => {
  const { version, content, seo, phrase } = req.body || {};
  if (phrase !== undefined && (typeof phrase !== 'string' || phrase.trim().length > 80)) return res.status(400).json({ message: 'The search phrase can be at most 80 characters.', code: 'VALIDATION', field: 'seo.phrase', reason: 'can be at most 80 characters.' });
  if (!Number.isInteger(version)) return res.status(400).json({ message: 'version is required' });
  const before = await SitePage.findOne({ key: page.key }).lean();
  const conflict = () => res.status(409).json({ message: 'Someone else saved this page in the meantime. Reload it to get their changes, then make yours again.', code: 'EDIT_CONFLICT' });
  if ((before?.version || 0) !== version) return conflict();

  let next;
  try {
    next = {
      content: difference(page.content, page.email ? cleanEmail(page, content) : cleanValue(page.content, content)) || {},
      seo: page.seo ? difference(page.seo, cleanSeo(page.seo, seo)) || {} : {},
    };
  } catch (err) {
    if (err instanceof ContentError) return res.status(400).json({ message: err.message, code: 'VALIDATION', field: err.field, reason: err.reason });
    throw err;
  }

  const fields = { ...next, ...(phrase !== undefined && page.seo ? { phrase: phrase.replace(/\s+/g, ' ').trim() } : {}), updatedBy: req.admin._id, updatedByName: req.admin.name || req.admin.email };
  let doc;
  try {
    doc = before
      ? await SitePage.findOneAndUpdate({ key: page.key, version }, { $set: fields, $inc: { version: 1 } }, { returnDocument: 'after' }).lean()
      : (await SitePage.create({ key: page.key, ...fields })).toObject();
  } catch (err) {
    if (err?.code !== 11000) throw err;
  }
  if (!doc) return conflict();

  await SitePageRevision.create({ key: page.key, version: doc.version, ...next, adminName: fields.updatedByName });
  await SitePageRevision.deleteMany({ key: page.key, version: { $lte: doc.version - HISTORY } });
  logAdminAction(null, req.admin, page.email ? 'email.updated' : 'site_page.updated', { key: page.key, name: page.name, version: doc.version });
  res.json(await detail(page, doc));
});

// An email with example data and the texts being typed, for the live preview
// (not checked yet: publishing does that). `section`: which of its variants
exports.previewEmail = pageOr404(async (req, res, page) => {
  const { content } = resolvePage(page, { content: req.body?.content });
  const section = Object.hasOwn(page.content, req.body?.section) ? req.body.section : Object.keys(page.content)[0];
  const shared = page.key === SHARED_KEY ? content : await emailContent(SHARED_KEY);
  res.json({ section, ...renderSample(page.key, section, content, shared) });
});

// An earlier version, to load into the form; saving it makes it live again
exports.getRevision = pageOr404(async (req, res, page) => {
  const revision = await SitePageRevision.findOne({ key: page.key, version: Number(req.params.version) || 0 }).lean();
  if (!revision) return res.status(404).json({ message: 'Version not found' });
  const current = resolvePage(page, revision);
  res.json({ ...current, images: imageUrls(current) });
});

const loadChanges = async () => publicChanges(await SitePage.find().select('key content seo').lean());

exports.publicContent = asyncHandler(async (req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.json({ pages: await loadChanges() });
});

// nginx sends the landing pages here (deploy/nginx/kommently.conf) and serves
// the built file itself when this answers with an error
exports.html = asyncHandler(async (req, res) => {
  const path = req.path === '/' ? '/' : req.path.replace(/\/+$/, '');
  const page = [...PAGES.values()].find((p) => p.path === path);
  if (!page) return res.status(404).type('text').send('Not found');
  const [changes, plans, trialDays] = await Promise.all([
    loadChanges(),
    // Prices are a bonus here: the page goes out without them too
    getPlansWithOverrides().catch(() => null),
    getDefaultTrialDaysAsync().catch(() => null),
  ]);
  const html = await renderSitePage(page, changes, { plans, trialDays });
  if (!html) return res.status(503).type('text').send('The website is not available');
  // The website host sets its own security headers; the API's script-free
  // policy would stop the site's scripts
  res.removeHeader('Content-Security-Policy');
  res.setHeader('Cache-Control', 'no-cache');
  res.type('html').send(html);
});

// /sitemap.xml of the website (nginx). A page's date is when it was last
// changed in the admin panel; without one it is left out, since search engines
// stop trusting dates that are wrong
exports.sitemap = asyncHandler(async (req, res) => {
  const edited = new Map((await SitePage.find().select('key updatedAt').lean()).map((d) => [d.key, d.updatedAt]));
  const keyOf = new Map([...PAGES.values()].map((p) => [p.path, p.key]));
  const urls = sitemap.map(({ path, changefreq, priority }) => {
    const key = keyOf.get(path);
    // Comparison pages also change with the facts they share
    const dates = [edited.get(key), key?.startsWith('compare') && edited.get('compare-facts')].filter(Boolean);
    const lastmod = dates.length ? `<lastmod>${new Date(Math.max(...dates)).toISOString()}</lastmod>` : '';
    return `  <url><loc>${URLS.site}${path}</loc>${lastmod}<changefreq>${changefreq}</changefreq><priority>${priority.toFixed(1)}</priority></url>`;
  });
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
});
