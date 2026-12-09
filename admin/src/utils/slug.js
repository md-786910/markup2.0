// URL slugs, same rules as the server (server/utils/blog/slug.js)
export const slugify = (text) => String(text || '')
  .normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '').slice(0, 100).replace(/-+$/g, '');

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
