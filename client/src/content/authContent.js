import React, { useMemo, useSyncExternalStore } from 'react';
import { IS_PREVIEW, markContent } from './preview';
import login from './pages/app-login.json';
import signup from './pages/app-signup.json';
import invite from './pages/app-invite.json';
import forgot from './pages/app-forgot.json';
import reset from './pages/app-reset.json';
import panel from './pages/app-panel.json';

// Texts and image of the log in and sign up screens. The defaults are the JSON
// files in content/pages/; what admins changed (admin panel, Landing pages >
// Log in and sign up) comes from the public /api/site-content. Signing in never
// depends on it: without an answer the last known or default texts show.
const DEFAULTS = { 'app-login': login, 'app-signup': signup, 'app-invite': invite, 'app-forgot': forgot, 'app-reset': reset, 'app-panel': panel };
export const DEFAULT_ART = panel.panel.image.src;

const URL = `${process.env.REACT_APP_BASE_URL || 'http://localhost:5000/api'}/site-content`;
const CACHE = 'auth_content';
const MAX_WAIT = 800; // ms a first-time visitor waits, so the texts don't change before their eyes

function readCache() {
  try { return JSON.parse(localStorage.getItem(CACHE)); } catch { return null; }
}

const cached = readCache();
let state = { changes: cached || {}, edited: {}, ready: !!cached, focus: '' };
const listeners = new Set();
const update = (patch) => { state = { ...state, ...patch }; listeners.forEach((fn) => fn()); };
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

fetch(URL)
  .then((res) => (res.ok ? res.json() : null))
  .then((data) => {
    if (!data?.pages) return;
    const changes = Object.fromEntries(Object.keys(DEFAULTS).filter((k) => data.pages[k]).map((k) => [k, data.pages[k].content]));
    try { localStorage.setItem(CACHE, JSON.stringify(changes)); } catch { /* storage full or off */ }
    update({ changes });
  })
  .catch(() => {})
  .finally(() => update({ ready: true }));
setTimeout(() => { if (!state.ready) update({ ready: true }); }, MAX_WAIT);

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
// Objects merge key by key; texts and lists are replaced. A value of another
// type (the last known texts of an older version of the app) is ignored
function merge(base, change) {
  if (change === undefined || change === null || typeof change !== typeof base || Array.isArray(change) !== Array.isArray(base)) return base;
  return isObject(base) ? Object.fromEntries(Object.keys(base).map((k) => [k, merge(base[k], change[k])])) : change;
}

const useStore = (pick) => useSyncExternalStore(subscribe, () => pick(state));

/** The texts of one screen, by its key in content/index.json. */
export function useAuthContent(key) {
  const change = useStore((s) => s.edited[key] || s.changes[key]);
  return useMemo(() => {
    const content = merge(DEFAULTS[key], change);
    return IS_PREVIEW ? markContent(key, content) : content;
  }, [key, change]);
}
export const useAuthContentReady = () => useStore((s) => s.ready);

// Admin preview: the content being typed, and the field it is about
export const setEdited = (key, content) => update({ edited: { ...state.edited, [key]: content } });
export const setPreviewFocus = (key, path) => update({ focus: `${key}.${path}` });
export const usePreviewFocus = () => useStore((s) => s.focus);

/** "Includes a {trial} …" with each {word} replaced: { trial: <strong>…</strong> }. */
export function fill(text, values) {
  const parts = text.split(/\{(\w+)\}/).map((part, i) => (i % 2 === 0 ? part : values[part] ?? `{${part}}`));
  if (parts.every((x) => typeof x !== 'object')) return parts.join('');
  // eslint-disable-next-line react/no-array-index-key
  return parts.map((part, i) => <React.Fragment key={i}>{part}</React.Fragment>);
}
