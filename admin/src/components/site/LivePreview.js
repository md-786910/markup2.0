import React, { useEffect, useRef, useState } from 'react';
import LoadingSpinner from '../common/LoadingSpinner';
import { Button } from '../common/ui';

// The real page in a frame, showing the content as it is typed. The website's
// side of it is website/src/content/preview.js, which has the messages.
const WIDTHS = { desktop: 1280, phone: 390 };

// The site gets addresses of images, the form holds stored paths
function withUrls(value, images) {
  if (Array.isArray(value)) return value.map((v) => withUrls(v, images));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, k === 'src' ? images[v] || v : withUrls(v, images)]));
  return value;
}

export default function LivePreview({ url, pageKey, content, images, focus, onSelect }) {
  const frameRef = useRef(null);
  const boxRef = useRef(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [device, setDevice] = useState('desktop');
  const [state, setState] = useState('loading'); // loading | ready | failed
  const [attempt, setAttempt] = useState(0);
  const [readyCount, setReadyCount] = useState(0);
  const origin = new URL(url).origin;

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setBox({ w: entry.contentRect.width, h: entry.contentRect.height }));
    observer.observe(boxRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onMessage = (e) => {
      if (e.source !== frameRef.current?.contentWindow || e.origin !== origin) return;
      if (e.data?.type === 'kommently:preview:ready') { setState('ready'); setReadyCount((n) => n + 1); }
      if (e.data?.type === 'kommently:preview:select' && typeof e.data.key === 'string' && typeof e.data.path === 'string') onSelect(e.data.key, e.data.path);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [origin, onSelect]);

  useEffect(() => {
    if (state !== 'loading') return undefined;
    const timer = setTimeout(() => setState('failed'), 15000);
    return () => clearTimeout(timer);
  }, [state, attempt]);

  useEffect(() => {
    if (!readyCount) return undefined;
    const timer = setTimeout(() => {
      frameRef.current?.contentWindow?.postMessage({ type: 'kommently:preview:content', key: pageKey, content: withUrls(content, images) }, origin);
    }, 120);
    return () => clearTimeout(timer);
  }, [readyCount, pageKey, content, images, origin]);

  useEffect(() => {
    if (readyCount && focus) frameRef.current?.contentWindow?.postMessage({ type: 'kommently:preview:focus', key: pageKey, path: focus.path }, origin);
  }, [readyCount, focus, pageKey, origin]);

  const scale = box.w ? Math.min(1, box.w / WIDTHS[device]) : 0;
  const retry = () => { setState('loading'); setAttempt((n) => n + 1); };

  return (
    <section aria-label="Live preview" className="flex h-full flex-col overflow-hidden rounded-xl border border-gray-200 bg-white">
      <div className="flex items-center gap-3 border-b border-gray-200 px-4 py-2">
        <p className="min-w-0 flex-1 text-body-sm text-gray-600"><span className="font-semibold text-gray-900">Preview.</span> Click a text or image to edit it.</p>
        <div className="flex shrink-0 rounded-lg border border-gray-200 p-0.5" role="group" aria-label="Screen size">
          {[['desktop', 'Computer'], ['phone', 'Phone']].map(([d, label]) => (
            <button key={d} type="button" aria-pressed={device === d} onClick={() => setDevice(d)} className={`rounded-md px-2.5 py-1 text-caption font-medium ${device === d ? 'bg-gray-100 text-gray-900' : 'text-gray-500 hover:text-gray-900'}`}>{label}</button>
          ))}
        </div>
      </div>
      <div ref={boxRef} className="relative min-h-0 flex-1 overflow-hidden bg-gray-100">
        {scale > 0 && state !== 'failed' && (
          <iframe
            key={attempt}
            ref={frameRef}
            title="Preview of the page"
            src={url}
            className="absolute top-0 border-0 bg-white"
            style={{ width: WIDTHS[device], height: box.h / scale, left: Math.max(0, (box.w - WIDTHS[device] * scale) / 2), transform: `scale(${scale})`, transformOrigin: '0 0' }}
          />
        )}
        {state === 'loading' && <div className="absolute inset-0 flex items-center justify-center bg-gray-50"><LoadingSpinner /></div>}
        {state === 'failed' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-50 px-6 text-center">
            <p className="text-body-sm font-medium text-gray-900">The preview could not be shown</p>
            <p className="mt-1 max-w-sm text-body-sm text-gray-500">The website did not answer. You can still edit and publish; use View page to check the result.</p>
            <Button className="mt-4" onClick={retry}>Try again</Button>
          </div>
        )}
      </div>
    </section>
  );
}
