import React, { useCallback, useEffect, useRef, useState } from 'react';
import Select from '../common/Select';
import { previewEmailApi } from '../../services/sitePageService';

// The email as the server builds it, with example data and the texts being
// typed. The server marks every text with the field it comes from (data-key,
// data-path). The frame runs no scripts; this component reads its document.
const WIDTHS = { desktop: '100%', phone: 390 };
const STYLE = '* { cursor: pointer !important; } [data-focus] { outline: 3px solid #003dff; outline-offset: 4px; } .k-head [data-focus], .k-body a [data-focus] { outline-color: #f59e0b; }';

export default function EmailPreview({ pageKey, content, sections, focus, onSelect }) {
  const frameRef = useRef(null);
  const [email, setEmail] = useState(null); // { section, subject, preheader, html }
  const [failed, setFailed] = useState(false);
  const [device, setDevice] = useState('desktop');
  const [loaded, setLoaded] = useState(false);
  const names = Object.keys(content);
  const [section, setSection] = useState(names[0]);

  // Shows the variant that is being edited
  const focused = focus?.path.split('.')[0];
  useEffect(() => { if (focused in content) setSection(focused); }, [focus]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      previewEmailApi(pageKey, section, content)
        .then(({ data }) => { if (current) { setEmail(data); setFailed(false); } })
        .catch(() => { if (current) setFailed(true); });
    }, 500); // the API allows 600 requests in 15 minutes
    return () => { current = false; clearTimeout(timer); };
  }, [pageKey, section, content]);

  const onLoad = useCallback(() => {
    // Links don't open here: a click chooses what to edit
    frameRef.current.contentDocument.addEventListener('click', (e) => {
      e.preventDefault();
      const text = e.target.closest?.('[data-path]') || e.target.closest?.('a, h1, p')?.querySelector('[data-path]');
      if (text) onSelect(text.dataset.key, text.dataset.path);
    });
    setLoaded(true);
  }, [onSelect]);

  useEffect(() => {
    const doc = loaded && email && frameRef.current?.contentDocument;
    if (!doc) return;
    // Not srcDoc: a new document would jump back to the top on every key
    if (doc.documentElement.dataset.html !== email.html) {
      doc.documentElement.innerHTML = email.html;
      doc.documentElement.dataset.html = email.html;
      const style = doc.createElement('style');
      style.textContent = STYLE;
      doc.head.appendChild(style);
    }
    doc.querySelectorAll('[data-focus]').forEach((el) => el.removeAttribute('data-focus'));
    const texts = [...doc.querySelectorAll('[data-path]')].filter((el) => el.dataset.key === pageKey && el.dataset.path === focus?.path);
    texts.forEach((el) => el.setAttribute('data-focus', ''));
    if (!texts.length) return;
    const { top, bottom } = texts[0].getBoundingClientRect();
    const height = frameRef.current.clientHeight;
    if (top < 0 || bottom > height) doc.scrollingElement.scrollTop += top - height / 2;
  }, [loaded, email, focus, pageKey]);

  const inboxPart = (name, text, className) => (name in content[section] ? (
    <button type="button" onClick={() => onSelect(pageKey, `${section}.${name}`)} className={`block w-full truncate rounded text-left text-body-sm ${className} ${focus?.path === `${section}.${name}` ? 'ring-2 ring-blue-600 ring-offset-2' : ''}`}>{text}</button>
  ) : <p className={`truncate text-body-sm ${className}`}>{text}</p>);

  return (
    <section aria-label="Live preview" className="flex h-full flex-col overflow-hidden rounded-xl border border-gray-200 bg-white">
      <div className="flex flex-wrap items-center gap-3 border-b border-gray-200 px-4 py-2">
        <p className="min-w-0 flex-1 text-body-sm text-gray-600"><span className="font-semibold text-gray-900">Preview</span> with example data. Click a text to edit it.</p>
        {names.length > 1 && (
          <div className="shrink-0">
            <Select aria-label="Which email to show" value={section} onChange={(e) => setSection(e.target.value)}>
              {names.map((n) => <option key={n} value={n}>{sections[n]}</option>)}
            </Select>
          </div>
        )}
        <div className="flex shrink-0 rounded-lg border border-gray-200 p-0.5" role="group" aria-label="Screen size">
          {[['desktop', 'Computer'], ['phone', 'Phone']].map(([d, label]) => (
            <button key={d} type="button" aria-pressed={device === d} onClick={() => setDevice(d)} className={`rounded-md px-2.5 py-1 text-caption font-medium ${device === d ? 'bg-gray-100 text-gray-900' : 'text-gray-500 hover:text-gray-900'}`}>{label}</button>
          ))}
        </div>
      </div>
      {/* The answer can still be about the variant shown before; footers have no subject of their own */}
      {email && 'subject' in content[section] && (
        <div className="space-y-1 border-b border-gray-200 px-4 py-3">
          <p className="text-caption text-gray-500">In the inbox</p>
          {inboxPart('subject', email.subject || 'No subject', 'font-semibold text-gray-900')}
          {email.preheader && inboxPart('preheader', email.preheader, 'text-gray-500')}
        </div>
      )}
      {failed && <p role="alert" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-body-sm text-amber-900">The preview could not be updated. Your texts are kept; it tries again when you type.</p>}
      <div className="flex min-h-0 flex-1 justify-center bg-gray-100">
        <iframe ref={frameRef} title="Preview of the email" sandbox="allow-same-origin" srcDoc="<!doctype html><html><head></head><body></body></html>" onLoad={onLoad} className="h-full border-0 bg-white" style={{ width: WIDTHS[device] }} />
      </div>
    </section>
  );
}
