const { URLS } = require('../../config/env');
const { legalHtml } = require('./legalText');

// The text of a landing page as plain HTML: headings, paragraphs, lists, links,
// questions and the comparison table, in the page's order. It is in the page
// the server sends, so search engines and AI assistants that don't run scripts
// read the same content visitors see; the website's app then draws the design
// in its place. Only what is on the page goes in: hidden sections and the
// sample text inside illustrations stay out.

const esc = (v = '') => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

const FALLBACK = { starterPrice: '$12', proPrice: '$29', price: '$12', members: 25, plan: 'Starter', freeProjects: 2, freeMembers: 5 };

/** Values for {price}, {members}, … and the trial length, from the live plans (as in website ComparePage.js useFacts). */
function pageFacts(plans, trialDays, checkedOn) {
  const facts = { ...FALLBACK, checkedOn, trialDays: trialDays > 0 ? trialDays : 30 };
  const paid = Object.values(plans || {}).filter((p) => p.enabled !== false && p.price > 0 && p.limits).sort((a, b) => a.price - b.price)[0];
  if (paid) Object.assign(facts, { price: `$${paid.price}`, members: paid.limits.maxMembers, plan: paid.name || FALLBACK.plan });
  if (plans?.free?.limits) Object.assign(facts, { freeProjects: plans.free.limits.maxProjects, freeMembers: plans.free.limits.maxMembers });
  if (plans?.starter?.price > 0) facts.starterPrice = `$${plans.starter.price}`;
  if (plans?.pro?.price > 0) facts.proPrice = `$${plans.pro.price}`;
  return facts;
}

function pageText(page, contents, facts, plans) {
  const say = (text) => esc(String(text).replace(/\{(\w+)\}/g, (m, k) => (k in facts ? facts[k] : m)).replace(/\b30-day\b/g, `${facts.trialDays}-day`));
  const p = (text) => (text ? `<p>${say(text)}</p>` : '');
  const heading = (level, text) => (text ? `<h${level}>${say(text)}</h${level}>` : '');
  const link = (l) => {
    if (!l?.label || !l.href || l.href.startsWith('#')) return ''; // #sections don't exist in this text
    return `<p><a href="${esc(l.href.replace(/^\{app\}/, URLS.app))}">${say(l.label)}</a></p>`;
  };
  const list = (items) => (items?.length ? `<ul>${items.map((x) => `<li>${say(isObject(x) ? x.text : x)}</li>`).join('')}</ul>` : '');

  // One section or item. Groups of items sit one heading level deeper.
  const block = (c, level, title = c.title) => {
    const below = title ? level + 1 : level;
    return [
      heading(level, title),
      p(c.lead), p(c.text), p(c.answer), p(c.quote),
      ...(c.paragraphs || []).map(p),
      list(c.points),
      ...[c.items, c.rows, c.columns].filter(Array.isArray).flat().filter(isObject).map((x) => block(x, below, x.title || x.name || x.question || x.label)),
      ...['levels', 'roles', 'chat', 'email', 'form'].filter((k) => isObject(c[k]) && c[k].title).map((k) => block(c[k], below)),
      link(c.primary), link(c.secondary),
    ].join('');
  };

  const shared = contents('compare-facts');
  const cell = (v) => say(v === true ? shared.table.yes : v === false ? shared.table.no : v ?? shared.table.unknown);
  const table = (head, rows) => `<table><thead><tr>${head.map((h) => `<th>${say(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const extra = {
    // Kommently next to the other tool, or next to all of them on /compare
    table: (c) => {
      const { labels, kommently } = shared.table;
      const own = contents(page.key);
      if (own.tool) return table([c.capabilityColumn, 'Kommently', own.tool.name], Object.keys(labels).map((k) => [say(labels[k]), cell(kommently[k]), cell(own.tool.values[k])]));
      const cols = ['noInstall', 'docs', 'devInfo', 'from'];
      const rivals = contents.rivals();
      return table([c.columns.tool, ...cols.map((k) => c.columns[k])], [
        ['Kommently', ...cols.map((k) => cell(kommently[k]))],
        ...rivals.map((r) => [`<a href="${esc(r.path)}">${say(r.content.tool.name)}</a>`, ...cols.map((k) => cell(r.content.tool.values[k]))]),
      ]);
    },
    cards: () => contents.rivals().map((r) => `<h3><a href="${esc(r.path)}">${say(r.content.hero.title)}</a></h3>${p(r.content.tool.summary)}`).join(''),
    more: () => `<ul>${contents.rivals().filter((r) => r.key !== page.key).map((r) => `<li><a href="${esc(r.path)}">${say(r.content.hero.title)}</a></li>`).join('')}</ul>`,
    plans: (c) => Object.entries(plans || {}).filter(([id, x]) => isObject(c[id]) && x.enabled !== false)
      .map(([id, x]) => `${heading(2, x.name)}<p>${say(x.price > 0 ? `$${x.price} per month. ` : x.price === 0 && id === 'free' ? '$0. ' : '')}${say(c[id].tagline)}</p>`).join(''),
  };

  // The other pages show the list of the home page
  extra.brands = (c) => list((c.items || contents('home').brands.items).map((b) => b.name));

  // Privacy policy, terms and cookie policy: one long text in sections
  const legal = contents(page.key).sections;
  if (legal) extra.contents = () => list(legal.items.map((s) => s.title.replace(/^\d+\.\s/, '')));
  extra.sections = (c) => c.items.map((s) => heading(2, s.title) + legalHtml(s.text, facts, esc)).join('');

  const { hero, ...sections } = contents(page.key);
  return [
    heading(1, hero.title), p(page.summary), p(hero.lead), p(hero.updated), list(hero.checks), link(hero.primary), link(hero.secondary), p(hero.note),
    // `tool` holds the facts for the table, it is no section of its own
    ...Object.entries(sections).filter(([k, c]) => k !== 'tool' && c.visible !== false).map(([k, c]) => {
      const isExtra = ['table', 'plans', 'sections', 'brands'].includes(k); // `extra` writes their items
      return block(isExtra ? { title: c.title, lead: c.lead, text: c.text } : c, 2) + (extra[k]?.(c) || '');
    }),
  ].join('');
}

module.exports = { pageText, pageFacts };
