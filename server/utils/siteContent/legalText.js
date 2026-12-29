// The text of a section of the privacy policy, terms and cookie policy. It is
// written with a few marks, one block per line (the website draws the same
// ones: website/src/components/LegalPage.js):
//
//   ## Subheading      - Bullet point      **bold**      [link text](address)
const { URLS } = require('../../config/env');

const INLINE = /(\*\*[^*\n]+\*\*|\[[^\]\n]+\]\([^\s()]+\))/;
const LINE = /^(?:(##(?=[^#])|[-•](?=\s))\s*)?(.*)$/;
const PLACEHOLDERS = ['starterPrice', 'proPrice', 'trialDays'];

/** The section's text as plain HTML; `esc` escapes text for HTML. */
function legalHtml(text, facts, esc) {
  const inline = (words) => words.split(INLINE).map((part, i) => {
    if (i % 2 === 0) return esc(part);
    if (part.startsWith('**')) return `<strong>${esc(part.slice(2, -2))}</strong>`;
    const at = part.indexOf('](');
    return `<a href="${esc(part.slice(at + 2, -1).replace(/^\{app\}/, URLS.app))}">${esc(part.slice(1, at))}</a>`;
  }).join('');
  let html = '';
  let inList = false;
  for (const line of text.replace(/\{(\w+)\}/g, (m, k) => (k in facts ? facts[k] : m)).split('\n').map((l) => l.trim()).filter(Boolean)) {
    const [, mark, words] = LINE.exec(line);
    const isPoint = !!mark && mark !== '##';
    if (isPoint !== inList) html += isPoint ? '<ul>' : '</ul>';
    inList = isPoint;
    const tag = isPoint ? 'li' : mark ? 'h3' : 'p';
    html += `<${tag}>${tag === 'h3' ? esc(words) : inline(words)}</${tag}>`;
  }
  return html + (inList ? '</ul>' : '');
}

/** What is wrong with an edited text, in words for the admin; null when it is fine. */
function checkLegalText(text, linkRe) {
  for (const [, words, address] of text.matchAll(/\[([^\]\n]*)\]\(([^)\n]*)\)/g)) {
    if (!words.trim()) return `the link to "${address}" has no text. Write it between the [ ].`;
    if (!linkRe.test(address) || /[()]/.test(address) || /^(https?:\/\/|mailto:|#)$/i.test(address)) return `the link “${words}” has no working address. Write a full address that starts with https://, mailto: or / between the ( ).`;
  }
  const wrong = [...text.replace(/\]\(\{app\}/g, '](').matchAll(/\{([^{}\n]*)\}/g)].map((m) => m[1]).find((name) => !PLACEHOLDERS.includes(name));
  if (wrong !== undefined) return `Kommently can’t fill in {${wrong}}. You can use ${PLACEHOLDERS.map((p) => `{${p}}`).join(', ')}.`;
  return null;
}

module.exports = { legalHtml, checkLegalText };
