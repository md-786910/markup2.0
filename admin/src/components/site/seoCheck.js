// What a landing page still needs to be found in search engines, in plain
// words. Pure: used by the editor (live, while typing) and the list of pages.

export const TITLE = { min: 25, max: 60 };
export const DESCRIPTION = { min: 70, max: 160 };
const MIN_WORDS = 100;

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
// Not text: addresses, picture and layout choices
const NOT_TEXT = /^(href|src|url|icon|kind|email|anchor|sources|alt|imageLabel|visible|.*[tT]one)$/;

// Lower case, without a plural "s": "review tools" also finds "Review tool"
const words = (text) => (String(text).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).map((w) => (w.length > 3 ? w.replace(/s$/, '') : w));
const has = (text, phrase) => { const all = new Set(words(text)); return words(phrase).every((w) => all.has(w)); };
const sameText = (a, b) => words(a).join(' ') === words(b).join(' ');

// Every text, link and image of the sections visitors see
function collect(content) {
  const found = { texts: [], links: [], images: [] };
  const walk = (value, path, labelled) => {
    if (typeof value === 'string') found.texts.push(value);
    else if (Array.isArray(value)) value.forEach((v, i) => walk(v, `${path}.${i}`, labelled));
    else if (isObject(value) && value.visible !== false) {
      if (typeof value.href === 'string') found.links.push(value.href);
      // A picture inside an illustration is described by the illustration's label
      if (typeof value.src === 'string') { if (!labelled) found.images.push({ path, alt: value.alt || '' }); return; }
      Object.entries(value).forEach(([k, v]) => { if (!NOT_TEXT.test(k)) walk(v, path ? `${path}.${k}` : k, labelled || !!value.imageLabel); });
    }
  };
  walk(content, '', false);
  return found;
}

/**
 * page: { content, seo, phrase }; others: [{ name, title, description, phrase }].
 * Returns [{ ok, text, field }]: field is where to fix it (seo.* or a content path).
 */
export function checkSeo({ content, seo, phrase = '' }, others = []) {
  const checks = [];
  // Legal pages are there to be read, not to be found with a phrase
  const legal = 'updated' in content.hero;
  const add = (field, ok, good, bad) => checks.push({ field, ok: !!ok, text: ok ? good : bad });
  const twin = (name, value) => value && others.find((o) => o[name] && sameText(o[name], value))?.name;
  const length = (field, label, text, { min, max }) => {
    const n = text.trim().length;
    add(field, n >= min && n <= max, `${label} has a good length`, n > max ? `${label} is too long, Google cuts it off (${n} of ${max} characters)` : `${label} is short: use the room to say more (${n} of ${max} characters)`);
  };
  const unique = (field, name, label, value) => {
    const other = twin(name, value);
    if (other) add(field, false, '', `${label} is the same as on “${other}”: give each page its own`);
  };

  if (legal && !phrase.trim()) {
    // nothing to check
  } else if (!phrase.trim()) {
    add('seo.phrase', false, '', 'Choose the search phrase people should find this page with');
  } else {
    const other = twin('phrase', phrase);
    add('seo.phrase', !other, 'The search phrase is used for this page only', `“${other}” has the same search phrase: the two pages compete in Google`);
    [
      ['seo.title', seo.title, 'the title in Google'],
      ['hero.title', content.hero.title, 'the headline of the page'],
      ['seo.description', seo.description, 'the description in Google'],
      ['hero.lead', content.hero.lead || '', 'the text under the headline'],
    ].forEach(([field, text, where]) => add(field, has(text, phrase), `The search phrase is in ${where}`, `Use the words of the search phrase in ${where}`));
  }
  length('seo.title', 'The title in Google', seo.title, TITLE);
  unique('seo.title', 'title', 'The title in Google', seo.title);
  length('seo.description', 'The description in Google', seo.description, DESCRIPTION);
  unique('seo.description', 'description', 'The description in Google', seo.description);

  const { texts, links, images } = collect(content);
  if (images.length) {
    const without = images.filter((i) => !i.alt.trim());
    add((without[0] || images[0]).path, !without.length, 'Every image has a description', `${without.length === 1 ? 'An image has' : `${without.length} images have`} no description`);
  }
  const textField = legal ? 'sections' : 'hero.lead';
  const count = texts.join(' ').split(/\s+/).filter(Boolean).length;
  add(textField, count >= MIN_WORDS, 'There is enough text for Google to understand the page', `There is little text (${count} words): show more sections or say more, at least ${MIN_WORDS} words`);
  if (links.length) add('hero', links.some((href) => /^\/[a-z]/.test(href)), 'The page links to other pages of the website', 'Link to another page of the website, so visitors and Google find it');
  return checks;
}
