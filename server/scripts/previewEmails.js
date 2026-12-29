/**
 * Render every email with example data and the original texts — nothing is sent.
 *
 *   node scripts/previewEmails.js [outDir]     (default: ./email-previews)
 *
 * Writes one .html and .txt per email and variant (utils/email/samples.js) plus
 * an index.html to browse them.
 */
const fs = require('fs');
const path = require('path');
const templates = require('../utils/email/templates');
const { samples } = require('../utils/email/samples');

const outDir = path.resolve(process.argv[2] || path.join(__dirname, '..', 'email-previews'));

fs.mkdirSync(outDir, { recursive: true });
const rows = [];
for (const [key, variants] of Object.entries(samples())) {
  if (key === templates.SHARED_KEY) continue; // footers: in every other email
  for (const [variant, [template, data]] of Object.entries(variants)) {
    const email = templates[template](data);
    const name = [key, variant].join('-').replace(/^email-|-email$/g, '').replace(/-email(?=[A-Z])/, '-').toLowerCase();
    fs.writeFileSync(path.join(outDir, `${name}.html`), email.html);
    fs.writeFileSync(path.join(outDir, `${name}.txt`), `Subject: ${email.subject}\n\n${email.text}\n`);
    rows.push(`<li><a href="${name}.html">${name}</a> — ${email.subject.replace(/</g, '&lt;')} (<a href="${name}.txt">text</a>)</li>`);
  }
}
fs.writeFileSync(
  path.join(outDir, 'index.html'),
  `<!doctype html><meta charset="utf-8"><title>Email previews</title><body style="font-family:sans-serif;padding:24px"><h1>Email previews</h1><ul>${rows.join('')}</ul></body>`
);
console.log(`Wrote ${rows.length} previews to ${outDir}`);
