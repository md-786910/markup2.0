import React from 'react';
import { Logo, cx } from '../kc';
import { SITE_URL } from '../../config/site';
import { DEFAULT_ART, setEdited, setPreviewFocus, useAuthContent, useAuthContentReady } from '../../content/authContent';
import { IS_PREVIEW, PreviewBridge } from '../../content/preview';

// The design system's cover artwork (kommently-design-system/preview/Cover.html):
// four brand blocks (brand-600, slate-900, brand-100, brand-400, radius-2xl)
// carrying comment pins whose ring and dot swap colours per block.
export function CoverArt({ className }) {
  const pins = [
    // [cx, cy, ring, dot]
    [48, 46, 'var(--white)', 'var(--brand-600)'], [132, 28, 'var(--white)', 'var(--brand-600)'],
    [188, 94, 'var(--white)', 'var(--brand-600)'], [86, 118, 'var(--white)', 'var(--brand-600)'],
    [300, 36, 'var(--brand-400)', 'var(--slate-900)'], [370, 70, 'var(--brand-400)', 'var(--slate-900)'],
    [424, 28, 'var(--brand-400)', 'var(--slate-900)'],
    [292, 166, 'var(--brand-600)', 'var(--brand-100)'], [362, 206, 'var(--brand-600)', 'var(--brand-100)'],
    [422, 154, 'var(--brand-600)', 'var(--brand-100)'], [410, 226, 'var(--brand-600)', 'var(--brand-100)'],
    [44, 198, 'var(--slate-900)', 'var(--brand-400)'], [116, 226, 'var(--slate-900)', 'var(--brand-400)'],
    [198, 202, 'var(--slate-900)', 'var(--brand-400)'],
  ];
  return (
    <svg className={className} viewBox="0 0 456 252" role="img" aria-label="Kommently comment pins on brand blocks">
      <rect x="0" y="0" width="240" height="156" rx="16" fill="var(--brand-600)" />
      <rect x="256" y="0" width="200" height="108" rx="16" fill="var(--cover-ink, var(--slate-900))" />
      <rect x="256" y="124" width="200" height="128" rx="16" fill="var(--brand-100)" />
      <rect x="0" y="172" width="240" height="80" rx="16" fill="var(--brand-400)" />
      {pins.map(([cx, cy, ring, dot]) => (
        <g key={`${cx}-${cy}`}>
          <circle cx={cx} cy={cy} r="13" fill={ring} />
          <circle cx={cx} cy={cy} r="5" fill={dot} />
        </g>
      ))}
    </svg>
  );
}

// Sign-in screens (outside the app shell). Left: the brand panel on app-bg
// (logo and wordmark at 28px, the cover artwork, the promise, copyright).
// Right: the form, centred in a 400px column on the surface. Below 960px the
// brand panel hides and the logo moves above the form.
// Headlines use the design system's display-xl (Plus Jakarta Sans 28/34 700).
// `wide`: a wider form column. Texts and artwork: content/pages/app-panel.json,
// editable in the admin panel.
export default function AuthLayout({ wide = false, children }) {
  const year = new Date().getFullYear();
  const { panel } = useAuthContent('app-panel');
  const ready = useAuthContentReady();
  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center" role="status" aria-label="Loading">
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-gray-200 border-t-blue-600" />
      </div>
    );
  }
  return (
    <div className="kc kc-auth">
      <aside className="kc-auth-art" data-edit>
        <a href={SITE_URL} className="kc-auth-logo" aria-label="Kommently home"><Logo size={28} wordmark onDark /></a>
        <div className="kc-auth-art-in" aria-hidden="true">
          {panel.image.src.endsWith(DEFAULT_ART) /* a full address in the admin preview */
            ? <CoverArt className="kc-auth-cover" />
            : <img src={panel.image.src} alt="" className="kc-auth-cover object-contain" style={{ maxHeight: 340 }} />}
          <p className="kc-auth-promise">{panel.title}</p>
          {panel.text ? <p className="kc-auth-sub">{panel.text}</p> : null}
        </div>
        <p className="kc-auth-foot">&copy; {year} {panel.copyright}</p>
      </aside>
      <main className="kc-auth-form">
        <a href={SITE_URL} className="kc-auth-logo kc-auth-logo-sm" aria-label="Kommently home"><Logo size={28} wordmark /></a>
        <div className={cx('kc-auth-body', wide && 'kc-onb-wide')} data-edit>{children}</div>
        <p className="kc-auth-foot kc-auth-foot-sm">&copy; {year} {panel.copyright}</p>
      </main>
      {IS_PREVIEW ? <PreviewBridge onContent={setEdited} onFocus={setPreviewFocus} /> : null}
    </div>
  );
}

// Shared pieces of the sign-in forms
export function AuthHeading({ title, children }) {
  return (
    <div className="kc-auth-head">
      <h1 className="kc-display">{title}</h1>
      {children ? <p>{children}</p> : null}
    </div>
  );
}
