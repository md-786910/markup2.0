import { useEffect, useState } from 'react';
import { absoluteUrl, robotsContent, site } from '../seo/seoUtils';

const API_URL = (process.env.REACT_APP_API_URL || 'http://localhost:5000').replace(/\/+$/, '');

// Public blog API (published posts only). Resolves null for a 404.
export async function blogFetch(path) {
  const res = await fetch(`${API_URL}/api/blog${path}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Blog request failed (${res.status})`);
  return res.json();
}

// The API renders /blog pages with their data embedded (#kommently-blog-data),
// so the first page needs no second request. Read once per page load.
let embedded;
function readEmbedded() {
  if (embedded !== undefined) return embedded;
  embedded = null;
  try {
    const el = typeof document !== 'undefined' && document.getElementById('kommently-blog-data');
    if (el) embedded = JSON.parse(el.textContent);
  } catch {
    embedded = null;
  }
  return embedded;
}

/** Embedded data when it belongs to this page (path, page, search), else null. */
export function takeEmbedded(path, { page = 1, q = '' } = {}) {
  const data = readEmbedded();
  if (!data || data.path !== path) return null;
  if (data.query && (Number(data.query.page || 1) !== Number(page) || (data.query.q || '') !== q)) return null;
  return data;
}

/**
 * Loads a blog page: { status: 'loading' | 'ready' | 'notFound' | 'error', data }.
 * `initial` (embedded data) skips the first request.
 */
export function useBlogData(key, load, initial) {
  const [state, setState] = useState(() => (initial ? { status: initial.kind === 'notFound' ? 'notFound' : 'ready', data: initial } : { status: 'loading', data: null }));
  const [usedInitial, setUsedInitial] = useState(!!initial);

  useEffect(() => {
    if (usedInitial) { setUsedInitial(false); return undefined; }
    let alive = true;
    setState((s) => ({ status: 'loading', data: s.data }));
    load()
      .then((data) => { if (alive) setState(data ? { status: 'ready', data } : { status: 'notFound', data: null }); })
      .catch(() => { if (alive) setState({ status: 'error', data: null }); });
    return () => { alive = false; };
  }, [key]);

  return state;
}

export const formatDate = (d) => (d ? new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }) : '');

const indexingOff = robotsContent.startsWith('noindex');
export const blogRobots = ({ index = true, follow = true } = {}) => (indexingOff
  ? robotsContent
  : `${index ? 'index' : 'noindex'}, ${follow ? 'follow' : 'nofollow'}${index ? ', max-image-preview:large' : ''}`);

export const breadcrumbSchema = (items) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map((item, i) => ({ '@type': 'ListItem', position: i + 1, name: item.name, item: absoluteUrl(item.path) })),
});

export const publisherSchema = () => ({
  '@type': 'Organization',
  name: site.name,
  url: absoluteUrl('/'),
  logo: { '@type': 'ImageObject', url: absoluteUrl(site.logo) },
});
