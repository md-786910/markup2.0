import { useEffect, useState } from 'react';

// The same file is in website/src/content and client/src/content (the app's log
// in and sign up screens); server/test/sitePages.js checks that they are equal.
//
// Live preview for the admin panel's landing page editor, which loads the site
// in a frame as /?admin-preview=1 and sends the content being edited. nginx
// lets only the admin panel frame the site (frame-ancestors).
//
//   admin -> page: kommently:preview:content { key, content }, :focus { path }
//   page -> admin: kommently:preview:ready, :select { key, path }
//
// So that a click on the page can open the right field, every text gets an
// invisible marker at its end that says which field it came from. Visitors
// never get markers: all of this is off outside the preview.
export const IS_PREVIEW = window.parent !== window && new URLSearchParams(window.location.search).has('admin-preview');

const EDGE = '\u2063';
const DIGITS = ['\u2060', '\u2061', '\u2062', '\u2064'];
const MARKER = new RegExp(`${EDGE}([${DIGITS.join('')}]+)${EDGE}`, 'g');

const fields = []; // marker number -> { key, path }
const numbers = new Map();
function markerFor(key, path) {
  const id = `${key}|${path}`;
  if (!numbers.has(id)) numbers.set(id, fields.push({ key, path }) - 1);
  return EDGE + numbers.get(id).toString(4).split('').map((d) => DIGITS[d]).join('') + EDGE;
}

// Values the site uses for more than showing them: addresses, choices, initials
// (they pick the avatar's colour), integration names (they pick the logo) and
// the project names on /approvals (.pdf picks the icon)
const UNMARKED = /(^|\.)(href|src|anchor|icon|kind|statusTone|menuTone|percent|url|email|initials|visible)$|(^|\.)(social|people)\.\w+$|(^|\.)sources\.\d+$|^(integrations|providers)\.items\.\d+\.name$|^states\.columns\.\d+\.cards\.\d+\.name$/;

/** The content with a marker on every text. */
export function markContent(key, value, path = '') {
  if (typeof value === 'string') return value && !UNMARKED.test(path) ? value + markerFor(key, path) : value;
  if (Array.isArray(value)) return value.map((v, i) => markContent(key, v, `${path}.${i}`));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, markContent(key, v, path ? `${path}.${k}` : k)]));
  return value;
}

/** [text, marker]: for a text that is shown in several pieces, each with the marker. */
export function splitMarker(text) {
  const at = new RegExp(`${MARKER.source}$`).exec(text)?.index ?? text.length;
  return [text.slice(0, at), text.slice(at)];
}

// The last marker is the text's own; others came in with a filled-in {word}
function fieldOf(text) {
  const all = [...(text || '').matchAll(MARKER)];
  if (!all.length) return null;
  return fields[parseInt([...all[all.length - 1][1]].map((c) => DIGITS.indexOf(c)).join(''), 4)] || null;
}

const visible = (el) => el.getClientRects().length > 0;

// Every marked element on the page, in order: { el, key, path }
function markedElements(root = document.body) {
  const out = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let node = root; node; node = walker.nextNode()) {
    const isText = node.nodeType === Node.TEXT_NODE;
    const el = isText ? node.parentElement : node;
    const field = fieldOf(isText ? node.data : node.getAttribute('alt') || node.getAttribute('aria-label'));
    if (field && visible(el)) out.push({ el, ...field });
  }
  return out;
}

// data-edit: the app's sign-in screens have no sections
const sectionOf = (el) => el.closest('section, header, footer, [data-edit]') || el;

// The element of a field; a field that isn't visible itself (an icon, a link's
// address) leads to the nearest part of the page it belongs to
function elementFor(key, path) {
  const all = markedElements().filter((m) => m.key === key);
  const parent = (p) => {
    if (!p.includes('.')) return '';
    // Past a list item that shows nothing yet: its section, not another item
    return /\.\d+$/.test(p) ? p.split('.')[0] : p.slice(0, p.lastIndexOf('.'));
  };
  for (let p = path; p; p = parent(p)) {
    const hit = all.find((m) => m.path === p || m.path.startsWith(`${p}.`));
    if (hit) return p.includes('.') ? hit.el : sectionOf(hit.el);
  }
  return null;
}

function fieldAt(target) {
  const stop = sectionOf(target);
  for (let el = target; el; el = el.parentElement) {
    const hit = markedElements(el)[0];
    if (hit) return hit;
    if (el === stop) return null;
  }
  return null;
}

function Outline({ el, solid }) {
  const [box, setBox] = useState(null);
  useEffect(() => {
    let frame;
    const follow = () => {
      const r = el?.isConnected ? el.getBoundingClientRect() : null;
      setBox((b) => {
        if (!r) return null;
        return b && b.top === r.top && b.left === r.left && b.width === r.width && b.height === r.height ? b : { top: r.top, left: r.left, width: r.width, height: r.height };
      });
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [el]);
  if (!box) return null;
  return (
    <div
      aria-hidden="true"
      style={{ position: 'fixed', zIndex: 2147483000, pointerEvents: 'none', top: box.top - 6, left: box.left - 6, width: box.width + 12, height: box.height + 12, borderRadius: 8, border: `3px ${solid ? 'solid' : 'dashed'} var(--brand-600)` }}
    />
  );
}

/**
 * Talks to the editor. `onContent(key, content)` puts edited content on the page;
 * `onFocus(key, path)`: this field is being edited, bring its screen up.
 */
export function PreviewBridge({ onContent, onFocus }) {
  const [hover, setHover] = useState(null);
  const [focus, setFocus] = useState(null); // { key, path, scroll }
  const [focusEl, setFocusEl] = useState(null);

  useEffect(() => {
    const send = (type, data) => window.parent.postMessage({ type: `kommently:preview:${type}`, ...data }, '*');
    const onMessage = (e) => {
      if (e.source !== window.parent || typeof e.data?.type !== 'string') return;
      if (e.data.type === 'kommently:preview:content') onContent(e.data.key, e.data.content);
      if (e.data.type === 'kommently:preview:focus') {
        onFocus?.(e.data.key, e.data.path);
        setFocus({ key: e.data.key, path: e.data.path });
      }
    };
    // Nothing on the page works in the preview: a click chooses what to edit
    const onClick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const hit = e.target instanceof Element && fieldAt(e.target);
      if (hit) send('select', { key: hit.key, path: hit.path });
    };
    const block = (e) => { e.preventDefault(); e.stopPropagation(); };
    const onMove = (e) => setHover((e.target instanceof Element && fieldAt(e.target)?.el) || null);
    const onLeave = () => setHover(null);
    window.addEventListener('message', onMessage);
    window.addEventListener('click', onClick, true);
    window.addEventListener('submit', block, true);
    window.addEventListener('mouseover', onMove);
    document.addEventListener('mouseleave', onLeave);
    send('ready');
    return () => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('click', onClick, true);
      window.removeEventListener('submit', block, true);
      window.removeEventListener('mouseover', onMove);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, [onContent, onFocus]);

  // The page may still be loading, and new text replaces elements: look again
  useEffect(() => {
    setFocusEl(null);
    if (!focus?.path) return undefined;
    let scrolled = false;
    const find = () => {
      const el = elementFor(focus.key, focus.path);
      setFocusEl(el);
      if (el && !scrolled) {
        scrolled = true;
        const r = el.getBoundingClientRect();
        const fits = r.top >= 72 && r.bottom <= window.innerHeight - 24;
        if (!fits) el.scrollIntoView({ block: r.height > window.innerHeight * 0.8 ? 'start' : 'center', behavior: 'instant' });
      }
    };
    find();
    const timer = setInterval(find, 400);
    return () => clearInterval(timer);
  }, [focus]);

  return (
    <>
      <style>{'* { cursor: pointer !important; }'}</style>
      {focusEl ? <Outline el={focusEl} solid /> : null}
      {hover && hover !== focusEl ? <Outline el={hover} /> : null}
    </>
  );
}
