// URL slugs for posts, categories, tags and authors: lowercase letters, digits
// and single hyphens, so they are safe in URLs, regexes and HTML.
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function slugify(text, max = 100) {
  return String(text || '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/g, '');
}

function isValidSlug(slug, max = 100) {
  return typeof slug === 'string' && slug.length > 0 && slug.length <= max && SLUG_RE.test(slug);
}

// First free slug: base, base-2, base-3, ... (excludeId: the record being edited)
async function uniqueSlug(Model, base, excludeId = null, max = 100) {
  const root = slugify(base, max - 4) || 'post';
  for (let n = 1; n < 500; n += 1) {
    const candidate = n === 1 ? root : `${root}-${n}`;
    const filter = { slug: candidate };
    if (excludeId) filter._id = { $ne: excludeId };
    // eslint-disable-next-line no-await-in-loop
    if (!(await Model.exists(filter))) return candidate;
  }
  return `${root}-${Date.now().toString(36)}`;
}

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

module.exports = { SLUG_RE, slugify, isValidSlug, uniqueSlug, escapeRegex };
