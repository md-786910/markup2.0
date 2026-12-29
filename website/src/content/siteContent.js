import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getRouteSeo } from '../seo/seoUtils';
import PAGES from './index.json';
import { IS_PREVIEW, PreviewBridge, markContent } from './preview';

// Text, images and links of the landing pages. The defaults are the JSON files
// in content/pages/ (one per page); the admin panel (Landing pages) stores only
// what was changed, and that is merged over the defaults here.
//
// Live pages arrive with the changes embedded (#kommently-site-content, added
// by server/controllers/sitePage.controller.js), so they render right the first
// time. Without it (npm start, or the API was down) they are fetched.
const API_URL = (process.env.REACT_APP_API_URL || 'http://localhost:5000').replace(/\/+$/, '');

function readEmbedded() {
  try {
    const el = document.getElementById('kommently-site-content');
    return el ? JSON.parse(el.textContent) : null;
  } catch {
    return null;
  }
}

const EMBEDDED = readEmbedded();

const Changes = createContext({});

export function SiteContentProvider({ children }) {
  const embedded = EMBEDDED?.pages;
  const [changes, setChanges] = useState(embedded || {});
  useEffect(() => {
    if (embedded) return undefined;
    let alive = true;
    fetch(`${API_URL}/api/site-content`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => { if (alive && data?.pages && Object.keys(data.pages).length) setChanges(data.pages); })
      .catch(() => {});
    return () => { alive = false; };
  }, [embedded]);
  // Admin preview: the content being edited, over what is saved
  const [edited, setEdited] = useState(null);
  const onContent = useCallback((key, content) => setEdited({ [key]: { content } }), []);
  const value = useMemo(() => (edited ? { ...changes, ...edited } : changes), [changes, edited]);
  return (
    <Changes.Provider value={value}>
      {children}
      {IS_PREVIEW ? <PreviewBridge onContent={onContent} /> : null}
    </Changes.Provider>
  );
}

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

// Objects merge key by key; text, switches and lists are replaced as a whole
export function mergeContent(base, change) {
  if (change === undefined) return base;
  if (!isObject(base) || !isObject(change)) return change;
  return Object.fromEntries(Object.keys(base).map((k) => [k, mergeContent(base[k], change[k])]));
}

const finish = (key, content) => (IS_PREVIEW ? markContent(key, content) : content);

/** A page's content: its defaults (content/pages/<key>.json) with the admin's changes. */
export function usePageContent(key, defaults) {
  const change = useContext(Changes)[key]?.content;
  return useMemo(() => finish(key, mergeContent(defaults, change)), [key, defaults, change]);
}

/** Several pages at once: { key: defaults } in, { key: content } out. */
export function useContents(defaultsByKey) {
  const changes = useContext(Changes);
  return useMemo(
    () => Object.fromEntries(Object.entries(defaultsByKey).map(([k, d]) => [k, finish(k, mergeContent(d, changes[k]?.content))])),
    [defaultsByKey, changes],
  );
}

/** Meta tags of a route: seo/siteMetadata.json with the admin's changes. */
export function useRouteSeo(path) {
  const changes = useContext(Changes);
  return useMemo(() => {
    const route = getRouteSeo(path);
    const change = changes[PAGES.find((p) => p.path === path)?.key];
    if (!route || (!change && !EMBEDDED?.offers)) return route;
    // offers: today's prices, for the structured data
    const seo = { ...route, ...change?.seo, offers: EMBEDDED?.offers };
    // The FAQ in the structured data is the one on the page
    if (route.faq) {
      const items = change?.content?.faq?.items || route.faq;
      const days = EMBEDDED?.trialDays;
      seo.faq = days ? items.map((x) => ({ ...x, answer: x.answer.replace(/\b30-day\b/g, `${days}-day`) })) : items;
    }
    return seo;
  }, [path, changes]);
}

export const COMPARE_SLUGS = PAGES.filter((p) => p.path?.startsWith('/compare/')).map((p) => p.path.slice('/compare/'.length));
