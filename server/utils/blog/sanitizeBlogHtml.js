const sanitizeHtml = require('sanitize-html');
const { URLS } = require('../../config/env');

// Allowlist for blog posts: what the admin's Quill editor produces
// (getSemanticHTML), and nothing that can run script or load other documents.
const ALIGN = ['ql-align-center', 'ql-align-right', 'ql-align-justify'];

const SITE_ORIGIN = new URL(URLS.site).origin;
function isOwnAddress(href) {
  try { return new URL(href).origin === SITE_ORIGIN; } catch { return false; }
}

const OPTIONS = {
  allowedTags: [
    'h1', 'h2', 'h3', 'h4', 'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's',
    'a', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'img',
    'table', 'thead', 'tbody', 'tr', 'th', 'td', 'span',
  ],
  allowedAttributes: {
    a: ['href', 'target', 'rel'],
    img: ['src', 'alt', 'width', 'height', 'loading'],
    pre: ['data-language'],
    li: ['data-list'],
    td: ['data-row', 'colspan', 'rowspan'],
    th: ['colspan', 'rowspan'],
    '*': ['class'],
  },
  allowedClasses: {
    p: [...ALIGN, 'blog-caption'],
    h1: ALIGN, h2: ALIGN, h3: ALIGN, h4: ALIGN, li: ALIGN, blockquote: ALIGN,
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: { img: ['https', 'http'] },
  allowProtocolRelative: false,
  // An image whose source was removed (data: URLs, scripts) is dropped
  exclusiveFilter: (frame) => frame.tag === 'img' && !frame.attribs.src,
  transformTags: {
    // Links to other sites open in a new tab without access to this page;
    // links to our own site stay plain (internal links)
    a: (tagName, attribs) => {
      const href = attribs.href || '';
      const internal = href.startsWith('/') || href.startsWith('#') || isOwnAddress(href);
      const attrs = { href };
      if (!internal && /^https?:/i.test(href)) {
        attrs.target = '_blank';
        attrs.rel = 'noopener noreferrer';
      }
      return { tagName, attribs: attrs };
    },
    img: (tagName, attribs) => ({ tagName, attribs: { ...attribs, loading: 'lazy' } }),
  },
};

function sanitizeBlogHtml(html) {
  if (typeof html !== 'string') return '';
  return sanitizeHtml(html, OPTIONS).trim();
}

// Plain text of the post (excerpt fallback, reading time, search previews)
function htmlToText(html) {
  return sanitizeHtml(String(html || ''), { allowedTags: [], allowedAttributes: {} })
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function readingMinutes(html) {
  const words = htmlToText(html).split(' ').filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

module.exports = { sanitizeBlogHtml, htmlToText, readingMinutes };
