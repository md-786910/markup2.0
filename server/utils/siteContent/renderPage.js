const cheerio = require('cheerio');
const { URLS } = require('../../config/env');
const { logger } = require('../logger');
const { PAGES, merge } = require('.');
const { pageFacts, pageText } = require('./pageText');

// A landing page as the website build prerendered it (<path>/index.html), with
// the changes made in the admin panel: its meta tags, structured data and
// readable text (pageText.js) for search engines and link previews, and all
// changes embedded for the website's own scripts (website/src/content/siteContent.js).

const TTL = 60 * 1000;
const cache = new Map(); // path -> { html, at }

async function builtPage(path) {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < TTL) return hit.html;
  try {
    // The file itself: nginx sends only the page's address (/pricing) to the API
    const res = await fetch(`${URLS.site}${path === '/' ? '' : path}/index.html`, { signal: AbortSignal.timeout(4000) });
    const html = res.ok ? await res.text() : '';
    if (!/<div id="root">/.test(html) || !/<\/body>/i.test(html)) throw new Error(`unexpected page (HTTP ${res.status})`);
    cache.set(path, { html, at: Date.now() });
    return html;
  } catch (err) {
    logger.warn({ err: err?.message || err, path }, 'Landing page file unavailable; using the last copy');
    if (hit) hit.at = Date.now();
    return hit?.html || null;
  }
}

// JSON inside <script>: no "</script>" or "<!--" can end it early
const jsonForScript = (data) => JSON.stringify(data).replace(/[<>\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

// What the page says to search engines, link previews and readers without
// scripts: the changed meta tags, live prices, and the page's whole text.
function applyContent(html, page, { seo = {} }, contents, { plans, trialDays }) {
  const $ = cheerio.load(html);
  const meta = (names, value) => names.forEach((name) => $(`meta[name="${name}"], meta[property="${name}"]`).attr('content', value));
  if (seo.title) {
    $('title').text(seo.title);
    meta(['og:title', 'twitter:title'], seo.title);
  }
  if (seo.description) meta(['description', 'og:description', 'twitter:description'], seo.description);
  if (seo.ogImage) {
    meta(['og:image', 'twitter:image'], absolute(seo.ogImage));
    $('meta[property="og:image:width"], meta[property="og:image:height"]').remove(); // those of the default image
  }
  if (seo.ogImageAlt) meta(['og:image:alt', 'twitter:image:alt'], seo.ogImageAlt);

  const content = contents(page.key);
  const facts = pageFacts(plans, trialDays, contents('compare-facts').sources.checkedOn);

  // Structured data: the questions on the page and today's prices
  const offers = livePrices(plans);
  $('script[type="application/ld+json"]').each((i, el) => {
    const data = JSON.parse($(el).text());
    if (data['@type'] === 'FAQPage' && content.faq) {
      data.mainEntity = content.faq.items.map(({ question, answer }) => ({ '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: answer.replace(/\b30-day\b/g, `${facts.trialDays}-day`) } }));
    } else if (data['@type'] === 'SoftwareApplication' && offers.length) {
      data.offers = offers.map(([name, price]) => ({ '@type': 'Offer', name, price, priceCurrency: 'USD', url: `${URLS.site}/pricing` }));
    } else return;
    $(el).text(jsonForScript(data));
  });

  // The main picture is drawn by the app: ask for it early, it decides the
  // loading time search engines measure
  const image = content.hero?.image?.src;
  if (image) $('head').append($('<link rel="preload" as="image" fetchpriority="high">').attr('href', image));

  const main = $('#root main').first();
  const nav = main.find('nav').first();
  const summary = seo.summary || page.seo.summary || seo.description || page.seo.description;
  // kc km km-wrap: the site's fonts and width, for the moment before the app draws
  main.attr('class', 'kc km').html(`<div class="km-wrap">${pageText({ key: page.key, summary }, contents, facts, plans)}${nav.length ? $.html(nav) : ''}</div>`);
  return $.html();
}

const absolute = (src) => (/^https?:/i.test(src) ? src : `${URLS.site}${src}`);
const livePrices = (plans) => Object.values(plans || {}).filter((p) => p.enabled !== false && typeof p.price === 'number').map((p) => [p.name, String(p.price)]);

/** The page's HTML with `changes` (publicChanges()) in, null when the built page can't be read. */
async function renderSitePage(page, changes, live = {}) {
  const html = await builtPage(page.path);
  if (!html) return null;
  const contents = (key) => merge(PAGES.get(key).content, changes[key]?.content);
  contents.rivals = () => [...PAGES.values()].filter((p) => p.path?.startsWith('/compare/')).map((p) => ({ key: p.key, path: p.path, content: contents(p.key) }));
  const out = applyContent(html, page, changes[page.key] || {}, contents, live);
  const at = out.lastIndexOf('</body>');
  // The app's screens have their own way to get theirs
  const pages = Object.fromEntries(Object.entries(changes).filter(([key]) => !PAGES.get(key).app));
  const embedded = { pages, offers: livePrices(live.plans), trialDays: live.trialDays || undefined };
  return `${out.slice(0, at)}<script type="application/json" id="kommently-site-content">${jsonForScript(embedded)}</script>${out.slice(at)}`;
}

/** Whether search engines may list the built website (the build decides, ALLOW_INDEXING); null when unknown. */
async function indexingAllowed() {
  const html = await builtPage('/');
  const robots = html && cheerio.load(html)('meta[name="robots"]').attr('content');
  return robots ? !/noindex/i.test(robots) : null;
}

module.exports = { renderSitePage, indexingAllowed };
