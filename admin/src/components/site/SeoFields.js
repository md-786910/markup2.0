import React, { useEffect, useRef } from 'react';
import { inputClass } from '../common/ui';
import { ImagePick } from './ContentFields';
import { DESCRIPTION, TITLE } from './seoCheck';

const textarea = `${inputClass} h-auto py-2 leading-normal`;

function Length({ value, max, min }) {
  const [text, tone] = value.length > max ? ['Too long: Google will cut the end off', 'text-amber-700']
    : value.length < min ? ['Short: there is room to say more', 'text-amber-700']
      : ['Good length', 'text-emerald-700'];
  return <span className={tone}>{text} ({value.length} of {max} characters).</span>;
}

function SeoField({ name, label, help, error, target, onArrive, children }) {
  const ref = useRef(null);
  const failed = error?.field === `seo.${name}`;
  useEffect(() => {
    if (!failed) return;
    ref.current?.scrollIntoView({ block: 'center' });
    ref.current?.querySelector('input, textarea')?.focus({ preventScroll: true });
  }, [failed, error]);
  const reached = target?.path === `seo.${name}`;
  useEffect(() => {
    if (!reached) return;
    ref.current?.scrollIntoView({ block: 'center' });
    ref.current?.querySelector('input, textarea, button')?.focus({ preventScroll: true });
    onArrive();
  }, [reached, onArrive]);
  return (
    <div ref={ref}>
      <span className="mb-1.5 block text-label text-gray-700">{label}</span>
      <div className={failed ? 'rounded-lg ring-2 ring-red-600 ring-offset-2' : undefined}>{children}</div>
      {failed && <p role="alert" className="mt-2 text-body-sm font-medium text-red-700">{error.reason.charAt(0).toUpperCase() + error.reason.slice(1)}</p>}
      {help && <p className="mt-1 text-caption text-gray-500">{help}</p>}
    </div>
  );
}

const cut = (s, n) => (s.length > n ? `${s.slice(0, n).trimEnd()} …` : s);

/** What is good for search engines on this page and what to improve; each point opens its field. */
function SeoChecklist({ checks, onOpen }) {
  const todo = checks.filter((c) => !c.ok);
  const good = checks.filter((c) => c.ok);
  return (
    <section aria-label="Search check" className="rounded-xl border border-gray-200 bg-white p-4">
      <h2 className="text-body-sm font-semibold text-gray-900">{todo.length ? `${todo.length} ${todo.length === 1 ? 'thing' : 'things'} to improve for Google` : 'This page is ready for Google'}</h2>
      {todo.length > 0 && (
        <ul className="mt-2 divide-y divide-gray-100">
          {todo.map((c) => (
            <li key={c.text} className="flex items-start justify-between gap-3 py-2 text-body-sm text-gray-700">
              <span className="flex gap-2"><span aria-hidden="true" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-amber-500" />{c.text}</span>
              <button type="button" aria-label={`Fix: ${c.text}`} onClick={() => onOpen(c.field)} className="shrink-0 text-label text-blue-700 hover:underline">Fix</button>
            </li>
          ))}
        </ul>
      )}
      {good.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer text-caption text-gray-500 hover:text-gray-900">{good.length} already good</summary>
          <ul className="mt-2 space-y-1.5">
            {good.map((c) => <li key={c.text} className="flex gap-2 text-body-sm text-gray-600"><span aria-hidden="true" className="text-emerald-700">✓</span>{c.text}</li>)}
          </ul>
        </details>
      )}
    </section>
  );
}

/** Shown while the website is built with search engines switched off (ALLOW_INDEXING). */
export function IndexingNotice({ indexing }) {
  if (indexing !== false) return null;
  return (
    <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-body-sm text-amber-900">
      <strong className="font-semibold">Google does not list the website yet.</strong> Search engines are switched off for it, which is right until the launch. To switch them on, whoever runs the server sets ALLOW_INDEXING=true and builds the website again.
    </p>
  );
}

/** How the page looks in Google and when its link is shared, with the texts behind it. */
export default function SeoFields({ url, seo, phrase, checks, original, defaultImage, images, onImage, onChange, onPhrase, onOpen, error, target, onArrive }) {
  const field = { error, target, onArrive };
  const host = new URL(url).host;
  return (
    <div className="space-y-6">
      <SeoChecklist checks={checks} onOpen={onOpen} />
      <SeoField name="phrase" label="Search phrase" {...field} help="What would someone type into Google to find this page? Two to five words, for example “website review tool”. Only used for the check above; it is not shown on the website.">
        <input aria-label="Search phrase" className={inputClass} value={phrase} maxLength={80} onChange={(e) => onPhrase(e.target.value)} />
      </SeoField>
      <div>
        <p className="mb-1.5 text-label text-gray-700">In Google it looks about like this</p>
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <p className="truncate text-caption text-gray-600">{host}{new URL(url).pathname.replace(/\/$/, '').replace(/\//g, ' › ')}</p>
          <p className="mt-1 text-body-lg text-blue-700">{cut(seo.title, TITLE.max) || 'Title'}</p>
          <p className="mt-1 text-body-sm text-gray-600">{cut(seo.description, DESCRIPTION.max) || 'Description'}</p>
        </div>
      </div>
      <SeoField name="title" label="Title in Google" {...field} help={<><Length value={seo.title} {...TITLE} /> Also shown on the browser tab.</>}>
        <input aria-label="Title in Google" className={inputClass} value={seo.title} maxLength={120} onChange={(e) => onChange({ title: e.target.value })} />
      </SeoField>
      <SeoField name="description" label="Description in Google" {...field} help={<><Length value={seo.description} {...DESCRIPTION} /> Say what the visitor finds here and why to click.</>}>
        <textarea aria-label="Description in Google" className={textarea} rows={4} value={seo.description} maxLength={320} onChange={(e) => onChange({ description: e.target.value })} />
      </SeoField>
      <SeoField name="summary" label="Summary for search engines" {...field} help="A few sentences about the page. Visitors don’t see it.">
        <textarea aria-label="Summary for search engines" className={textarea} rows={5} value={seo.summary} maxLength={600} onChange={(e) => onChange({ summary: e.target.value })} />
      </SeoField>
      <SeoField name="ogImage" label="Image when the link is shared" {...field} help="Shown on WhatsApp, Slack, LinkedIn and similar.">
        <ImagePick
          label="Image when the link is shared"
          src={seo.ogImage}
          original={original.ogImage}
          fallback={defaultImage}
          size={{ w: 1200, h: 630 }}
          images={images}
          onImage={onImage}
          onPick={(item) => onChange({ ogImage: item.path, ogImageAlt: item.alt || '' })}
          onReset={() => onChange({ ogImage: original.ogImage, ogImageAlt: original.ogImageAlt })}
        />
      </SeoField>
    </div>
  );
}
