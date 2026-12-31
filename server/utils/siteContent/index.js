const { URLS } = require('../../config/env');
const { imageUrl, toStoredPath } = require('../blog/images');
const defaults = require('../../content/siteContent.json');
const { checkLegalText } = require('./legalText');
const emails = require('../../content/emails.json'); // edited the same way, never public

// Landing page content: the defaults (content/siteContent.json, written by
// website/scripts/sync-site-content.cjs) plus the changes made in the admin
// panel. A field's type is the type of its default; the rules below, by field
// name, say what else it must be. The admin form is built from the same rules.

const PAGES = new Map([...defaults.pages, ...emails].map((p) => [p.key, p]));

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Names in website/src/components/site/iconPaths.js
const ICONS = ['activity', 'archive', 'bell', 'board', 'calendar', 'card', 'chat', 'check', 'clip', 'clock', 'copy', 'doc', 'edit', 'eye', 'filter', 'gear', 'globe', 'grid', 'help', 'image', 'info', 'layers', 'link', 'lock', 'mail', 'monitor', 'okc', 'phone', 'plus', 'restore', 'search', 'share', 'shield', 'sort', 'sparkle', 'tablet', 'team', 'trash', 'upload', 'user', 'userplus', 'warn', 'zap'];
const OPTIONS = {
  icon: ICONS,
  statusTone: ['none', 'review', 'changes', 'approved'],
  menuTone: ['blue', 'indigo', 'green', 'amber', 'rose', 'purple'],
  kind: ['pdf', 'img'],
};

// How many items a list may have: the layout is made for these. Others: 1-20.
const LIST_SIZES = [
  [/^nav\.products$/, 1, 8], [/^nav\.links$/, 1, 6], [/^footer\.columns$/, 3, 3],
  [/^sections\.items$/, 1, 40], // legal pages
  [/^brands\.items$/, 1, 60],
  [/^steps\.items$/, 2, 4], [/^why\.items$/, 3, 4], [/^features\.items$/, 1, 12],
  [/^surfaces\.items$/, 3, 3], [/^states\.columns$/, 3, 3], [/^deadlines\.card\.steps$/, 3, 3],
  [/^hero\.events$/, 4, 4], [/^hero\.(workspaces|access)\.items$/, 3, 3],
  [/^hero\.before\.questions$/, 1, 3], [/people$/, 1, 5], [/^market\.tools$/, 1, 6], [/^plan\.trial\.points$/, 1, 6],
];
function listSize(path) {
  const rule = LIST_SIZES.find(([re]) => re.test(path.replace(/\.\d+/g, '')));
  return rule ? { min: rule[1], max: rule[2] } : { min: 1, max: 20 };
}

// Table cells: true (check mark), false (cross), null ("not stated") or text
const isCell = (path) => /^(tool\.values|table\.kommently)\.\w+$/.test(path);
// An empty title hides these small cards; every other title is needed. A brand
// without a logo is shown by its name.
const MAY_BE_EMPTY = /(^|\.)(card|slackCard)\.title$|^brands\.items\.\d+\.image\.src$/;
const REQUIRED = new Set(['title', 'name', 'question', 'answer', 'big', 'src', 'updated',
  // Log in and sign up: labels of fields, buttons and links
  'consent', 'subject', 'field', 'step', 'submit', 'busy', 'back', 'upload', 'forgot', 'linkLabel', 'trialButton', 'freeButton', 'paidButton']);
const SHORT = new Set(['field', 'example', 'step', 'submit', 'busy', 'back', 'upload', 'forgot', 'linkLabel', 'popular', 'trialButton', 'freeButton', 'paidButton']);

// `field` is the path of the field, so the admin form can show `reason` next to it
class ContentError extends Error {
  constructor(message, field, reason) {
    super(message);
    this.field = field;
    this.reason = reason;
  }
}
const refuse = (path, message) => {
  const where = path.split('.').map((k) => (/^\d+$/.test(k) ? `#${Number(k) + 1}` : k.replace(/([A-Z])/g, ' $1').toLowerCase())).join(' › ');
  throw new ContentError(`${where}: ${message}`, path, message);
};

// The text of a section of a legal page (legalText.js)
const isLegalText = (path) => /^sections\.items\.\d+\.text$/.test(path);
const maxLength = (key, path = '') => (isLegalText(path) ? 20000 : SHORT.has(key) ? 80 : ['title', 'updated', 'anchor', 'subject', 'label', 'name', 'eyebrow', 'href', 'alt', 'pill'].includes(key) ? 300 : 2000);

// Site paths, #anchors, web and mail addresses, and "{app}/…" for the app
const LINK_RE = /^(\/(?![/\\])[^\s<>"\\]*|#[\w-]*|https?:\/\/[^\s<>"\\]+|mailto:[^\s<>"\\]+@[^\s<>"\\]+|tel:\+?[\d\s()-]+|\{app\}(\/[^\s<>"\\]*)?)$/i;
const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

function cleanImage(value, path) {
  if (/^\/images\/[\w./-]+\.(webp|png|jpe?g|svg)$/i.test(value) && !value.includes('..')) return value;
  const stored = toStoredPath(value);
  if (!stored) refuse(path, 'choose an image from the media library.');
  return stored;
}

function cleanText(value, path, base) {
  const key = path.split('.').pop();
  const parentKey = path.split('.').slice(-2)[0];
  if (typeof value !== 'string') refuse(path, 'must be text.');
  const text = (key === 'subject' ? value.replace(/\s+/g, ' ') : value.replace(/\r\n?/g, '\n')).trim();
  if (text.length > maxLength(key, path)) refuse(path, `can be at most ${maxLength(key, path)} characters.`);
  if (OPTIONS[key]) {
    // Whatever the default is stays allowed
    if (!OPTIONS[key].includes(text) && text !== base) refuse(path, `"${text}" is not one of the choices.`);
    return text;
  }
  if (REQUIRED.has(key) && base && !text && !MAY_BE_EMPTY.test(path)) refuse(path, 'can’t be empty.');
  if (!text) return '';
  if (key === 'consent') {
    // The links to the policies are part of what people agree to
    const missing = (base.match(/\{\w+\}/g) || []).find((word) => !text.includes(word));
    if (missing) refuse(path, `keep ${missing} in the text: it becomes the link.`);
  }
  if (key === 'src') return cleanImage(text, path);
  if (key === 'href' || parentKey === 'social' || parentKey === 'sources' && /^\d+$/.test(key)) {
    if (!LINK_RE.test(text)) refuse(path, `"${text.slice(0, 80)}" is not a link. Choose a page from the list, or enter a full address that starts with https://.`);
  }
  if (isLegalText(path)) {
    const problem = checkLegalText(text, LINK_RE);
    if (problem) refuse(path, problem);
  }
  if (key === 'anchor' && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(text)) refuse(path, 'use only small letters, numbers and dashes, for example your-rights.');
  if (key === 'email' && base.includes('@') && !EMAIL_RE.test(text)) refuse(path, 'is not an email address.');
  if (key === 'percent' && !(/^\d{1,3}$/.test(text) && Number(text) <= 100)) refuse(path, 'must be a number from 0 to 100.');
  return text;
}

/** Checks edited content against the defaults; the whole, cleaned value. Unknown fields are dropped. */
function cleanValue(base, value, path = '') {
  if (isCell(path)) return value === null || typeof value === 'boolean' ? value : cleanText(value, path, '') || null;
  if (typeof base === 'boolean') {
    if (typeof value !== 'boolean') refuse(path, 'must be on or off.');
    return value;
  }
  if (Array.isArray(base)) {
    if (!Array.isArray(value)) refuse(path, 'must be a list.');
    const { min, max } = listSize(path);
    if (value.length < min || value.length > max) refuse(path, min === max ? `needs exactly ${min} items.` : `can have ${min} to ${max} items.`);
    const items = value.map((v, i) => cleanValue(base[0], v, path ? `${path}.${i}` : String(i)));
    if (items.some((v) => v === '')) refuse(path, 'has an empty item. Fill it in or remove it.');
    if (isObject(base[0]) && 'href' in base[0] && 'label' in base[0] && items.some((v) => !v.label)) refuse(path, 'every link needs a label.');
    return items;
  }
  if (isObject(base)) {
    if (!isObject(value)) refuse(path, 'is missing.');
    const out = Object.fromEntries(Object.keys(base).map((k) => [k, cleanValue(base[k], value[k] === undefined ? base[k] : value[k], path ? `${path}.${k}` : k)]));
    if ('href' in base && 'label' in base && out.label && !out.href) refuse(`${path}.href`, 'add where the button or link goes.');
    return out;
  }
  return cleanText(value, path, base);
}

const SEO_MAX = { title: 120, description: 320, summary: 600, ogImage: 300, ogImageAlt: 300 };
function cleanSeo(base, value) {
  const out = {};
  for (const key of Object.keys(base)) {
    const v = value?.[key] === undefined ? base[key] : value[key];
    if (typeof v !== 'string') refuse(`seo.${key}`, 'must be text.');
    out[key] = v.replace(/\s+/g, ' ').trim();
    if (out[key].length > SEO_MAX[key]) refuse(`seo.${key}`, `can be at most ${SEO_MAX[key]} characters.`);
  }
  for (const key of ['title', 'description']) if (!out[key]) refuse(`seo.${key}`, 'can’t be empty.');
  if (out.ogImage) out.ogImage = cleanImage(out.ogImage, 'seo.ogImage');
  return out;
}

// ── Emails ──────────────────────────────────────────────────────────────────

// Texts the templates use as they are, and texts an email can't do without
const NO_VALUES = /\.(rows|what|levels)\.\w+$|\.(submit|status|sender|prefs|manage|linkHelp|tagline)$/;
const NEEDED = /\.(what|lines)\.\w+$|\.(reason|manage|prefs|line|linkHelp)$/;

/** The {placeholders} a text of an email can hold: { name: what it is }. */
function emailVars(page, path) {
  if (NO_VALUES.test(path)) return {};
  const own = path.split('.').find((k) => page.varsFor?.[k]);
  return own ? page.varsFor[own] : page.vars;
}
/** Calls fn(text, path) for every text and returns the same shape with its results. */
const mapTexts = (value, fn, path = '') => (isObject(value)
  ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, mapTexts(v, fn, path ? `${path}.${k}` : k)]))
  : fn(value, path));

/** cleanValue for an email: what is sent can't have holes or unknown {placeholders}. */
function cleanEmail(page, value) {
  return mapTexts(cleanValue(page.content, value), (text, path) => {
    if (!text && NEEDED.test(path)) refuse(path, 'can’t be empty.');
    const known = Object.keys(emailVars(page, path));
    const wrong = [...text.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1]).find((name) => !known.includes(name));
    if (wrong !== undefined) refuse(path, `Kommently can’t fill in {${wrong}} here. ${known.length ? `You can use ${known.map((k) => `{${k}}`).join(', ')}.` : 'Write the words without { }.'}`);
    return text;
  });
}

/** Only what differs from the defaults (lists as a whole), undefined when nothing does. */
function difference(base, value) {
  if (isObject(base) && isObject(value)) {
    const out = {};
    for (const k of Object.keys(base)) {
      const d = difference(base[k], value[k]);
      if (d !== undefined) out[k] = d;
    }
    return Object.keys(out).length ? out : undefined;
  }
  return same(base, value) ? undefined : value;
}

// Stored changes against the current defaults: the code may have moved on since
// they were saved, so fields that no longer exist or changed type are left out
// and list items get the fields that were added.
function conform(base, change, path = '') {
  if (change === undefined) return undefined;
  if (isCell(path)) return change === null || ['boolean', 'string'].includes(typeof change) ? change : undefined;
  if (Array.isArray(base)) {
    if (!Array.isArray(change)) return undefined;
    const items = change.map((item) => {
      if (!isObject(base[0])) return typeof item === typeof base[0] ? item : undefined;
      return isObject(item) ? merge(base[0], conform(base[0], item, `${path}.0`)) : undefined;
    }).filter((v) => v !== undefined);
    const { min, max } = listSize(path);
    return items.length >= min && items.length <= max ? items : undefined;
  }
  if (isObject(base)) {
    if (!isObject(change)) return undefined;
    const out = {};
    for (const k of Object.keys(base)) {
      const v = conform(base[k], change[k], path ? `${path}.${k}` : k);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  return typeof change === typeof base ? change : undefined;
}

function merge(base, change) {
  if (change === undefined) return base;
  if (!isObject(base) || !isObject(change)) return change;
  return Object.fromEntries(Object.keys(base).map((k) => [k, merge(base[k], change[k])]));
}

/** A page's full content and meta tags with its stored changes (a SitePage or a revision). */
function resolvePage(page, stored) {
  return {
    content: merge(page.content, conform(page.content, stored?.content)),
    seo: page.seo && merge(page.seo, conform(page.seo, stored?.seo)),
  };
}

const publicImage = (src) => (src.startsWith('uploads/') ? imageUrl(src) : src);
const isImageField = (key) => key === 'src' || key === 'ogImage';
function withImageUrls(value) {
  if (Array.isArray(value)) return value.map(withImageUrls);
  if (!isObject(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, isImageField(k) && typeof v === 'string' ? publicImage(v) : withImageUrls(v)]));
}

/** What the website needs: { key: { content, seo } }, changed pages only. */
function publicChanges(docs) {
  const out = {};
  for (const doc of docs) {
    const page = PAGES.get(doc.key);
    if (!page || page.email) continue;
    const content = conform(page.content, doc.content);
    const seo = page.seo ? conform(page.seo, doc.seo) : undefined;
    const entry = {};
    if (content && Object.keys(content).length) entry.content = withImageUrls(content);
    if (seo && Object.keys(seo).length) entry.seo = withImageUrls(seo);
    if (Object.keys(entry).length) out[doc.key] = entry;
  }
  return out;
}

/** Address of every image in a page, for previews: { src: url }. */
function imageUrls(value, out = {}) {
  if (Array.isArray(value)) value.forEach((v) => imageUrls(v, out));
  else if (isObject(value)) {
    for (const [k, v] of Object.entries(value)) {
      if (isImageField(k) && v) out[v] = v.startsWith('uploads/') ? imageUrl(v) : `${URLS.site}${v}`;
      else imageUrls(v, out);
    }
  }
  return out;
}

module.exports = {
  PAGES, OPTIONS, LIST_SIZES, ContentError, defaultOgImage: defaults.ogImage, sitemap: defaults.sitemap, merge,
  cleanValue, cleanSeo, cleanEmail, emailVars, mapTexts, difference, resolvePage, publicChanges, imageUrls,
};
