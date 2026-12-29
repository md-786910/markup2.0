import React from 'react';
import { Link } from 'react-router-dom';

// Small building blocks shared by every admin page

export function PageHeader({ title, description, actions, back, children }) {
  return (
    <div className="mb-6">
      {back && <BackLink to={back.to}>{back.label}</BackLink>}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="break-words text-h3 font-semibold text-gray-900">{title}</h1>
          {description && <p className="mt-1.5 max-w-[80ch] text-body-sm text-gray-500">{description}</p>}
          {children}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function BackLink({ to, children }) {
  return (
    <Link to={to} className="-ml-1.5 mb-3 inline-flex items-center gap-1 rounded-md py-1 pl-1 pr-2 text-label text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900">
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
      </svg>
      {children}
    </Link>
  );
}

// `padded={false}` is for lists and tables that reach the card's edges: the
// title then gets a divider. `bodyClassName` styles the content area.
export function Card({ title, description, actions, children, className = '', bodyClassName = '', padded = true }) {
  const headed = Boolean(title || actions);
  return (
    <section className={`min-w-0 rounded-xl border border-gray-200 bg-white shadow-sm ${className}`}>
      {headed && (
        <div className={`flex items-start justify-between gap-4 px-5 pt-4 ${padded ? 'pb-1' : 'border-b border-gray-200 pb-4'}`}>
          <div className="min-w-0">
            {title && <h2 className="text-body font-semibold text-gray-900">{title}</h2>}
            {description && <p className="mt-0.5 text-body-sm text-gray-500">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={`${padded ? (headed ? 'px-5 pb-5 pt-3' : 'p-5') : `overflow-hidden ${headed ? 'rounded-b-xl' : 'rounded-xl'}`} ${bodyClassName}`}>{children}</div>
    </section>
  );
}

// A settings page row: what it is on the left, the controls in a card on the right
export function SettingsSection({ title, description, badge, children }) {
  return (
    <section className="grid gap-4 border-t border-gray-200 py-8 first:border-t-0 first:pt-0 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-10">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-body font-semibold text-gray-900">{title}</h2>
          {badge}
        </div>
        {description && <p className="mt-1 text-body-sm text-gray-500">{description}</p>}
      </div>
      <div className="min-w-0 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">{children}</div>
    </section>
  );
}

// Several StatCards as one panel with hairlines between the numbers
export function StatGroup({ children, className = '' }) {
  return (
    <div className={`stat-group grid gap-px overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm ${className}`}>
      {children}
    </div>
  );
}

// Search and filters above a table, inside its card
export function FilterBar({ children }) {
  return <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 px-4 py-3">{children}</div>;
}

const NOTICE_TONES = {
  amber: ['border-amber-200 bg-amber-50 text-amber-900', 'text-amber-600'],
  red: ['border-red-200 bg-red-50 text-red-800', 'text-red-600'],
  gray: ['border-gray-200 bg-white text-gray-600', 'text-gray-400'],
};

export function Notice({ tone = 'amber', className = 'mb-6', children }) {
  const [box, icon] = NOTICE_TONES[tone];
  return (
    <div className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-body-sm ${box} ${className}`}>
      <svg className={`mt-0.5 h-[18px] w-[18px] shrink-0 ${icon}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 8.25v4.5m0 3h.008M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

const BUTTON_VARIANTS = {
  primary: 'bg-blue-600 text-white hover:bg-blue-700',
  secondary: 'border border-gray-200 bg-white text-gray-700 shadow-sm hover:border-gray-300 hover:bg-gray-50',
  ghost: 'text-gray-600 hover:bg-gray-100 hover:text-gray-900',
  danger: 'bg-red-600 text-white hover:bg-red-700',
  'danger-soft': 'border border-red-200 bg-white text-red-600 shadow-sm hover:bg-red-50',
};

export function Button({ variant = 'secondary', size = 'md', className = '', children, ...props }) {
  const sizes = size === 'sm' ? 'h-8 px-3 text-label' : 'h-9 px-3.5 text-label';
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${sizes} ${BUTTON_VARIANTS[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

export const inputClass =
  'h-9 w-full rounded-lg border border-gray-200 bg-white px-3 text-body text-gray-900 shadow-sm transition-colors placeholder:text-gray-400 hover:border-gray-300 sm:text-body-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15';

export function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="mb-2 block text-label text-gray-700">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-caption text-gray-500">{hint}</span>}
    </label>
  );
}

export function Tabs({ tabs, active, onChange }) {
  return (
    <div className="-mx-1 mb-6 flex gap-1 overflow-x-auto border-b border-gray-200 px-1 scrollbar-none">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => onChange(tab.id)}
          className={`-mb-px flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 pb-2.5 pt-1 text-label transition-colors ${
            active === tab.id ? 'border-blue-600 text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-800'
          }`}
        >
          {tab.label}
          {tab.count != null && (
            <span className={`rounded-full px-1.5 py-px text-caption ${active === tab.id ? 'bg-blue-50 text-blue-700' : 'bg-gray-100 text-gray-500'}`}>
              {tab.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

const AVATAR_TONES = ['bg-blue-100 text-blue-700', 'bg-emerald-100 text-emerald-700', 'bg-amber-100 text-amber-700', 'bg-rose-100 text-rose-700', 'bg-gray-200 text-gray-700'];

export function Avatar({ name, size = 'md', square = false }) {
  const initials = (name || '?').trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  let hash = 0;
  for (const ch of name || '') hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  const sizes = { sm: 'h-7 w-7 text-caption', md: 'h-9 w-9 text-caption', lg: 'h-12 w-12 text-body' };
  return (
    <span className={`inline-flex shrink-0 items-center justify-center font-semibold ${square ? 'rounded-lg' : 'rounded-full'} ${sizes[size]} ${AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length]}`}>
      {initials}
    </span>
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="px-6 py-14 text-center">
      <span className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-gray-100 text-gray-400">
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 13.5h3.86a2.25 2.25 0 012.012 1.244l.256.512a2.25 2.25 0 002.013 1.244h3.218a2.25 2.25 0 002.013-1.244l.256-.512a2.25 2.25 0 012.013-1.244h3.859M2.25 13.5V18A2.25 2.25 0 004.5 20.25h15A2.25 2.25 0 0021.75 18v-4.5M2.25 13.5l2.41-7.234A2.25 2.25 0 016.795 4.75h10.41c.968 0 1.828.62 2.135 1.538L21.75 13.5" />
        </svg>
      </span>
      <p className="text-body-sm font-medium text-gray-900">{title}</p>
      {description && <p className="mx-auto mt-1 max-w-sm text-body-sm text-gray-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// Label / value pairs, e.g. on a customer's overview
export function DefinitionList({ items }) {
  return (
    <dl className="-my-1 divide-y divide-gray-100">
      {items.filter(Boolean).map(([label, value]) => (
        <div key={label} className="flex items-start justify-between gap-4 py-2.5 text-body-sm">
          <dt className="shrink-0 text-gray-500">{label}</dt>
          <dd className="min-w-0 break-words text-right font-medium text-gray-900">{value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

// Usage against a limit. Count limits of 999 or more mean unlimited
// (config/plans.js); pass unlimitedAt={Infinity} for limits such as storage,
// where large numbers are real limits.
export function UsageBar({ label, used, limit, unit = '', unlimitedAt = 999 }) {
  const unlimited = limit == null || limit >= unlimitedAt;
  const pct = unlimited ? Math.min(100, used ? 8 : 0) : Math.min(100, Math.round((used / Math.max(limit, 1)) * 100));
  const tone = !unlimited && pct >= 100 ? 'bg-red-500' : !unlimited && pct >= 80 ? 'bg-amber-500' : 'bg-blue-600';
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between text-body-sm">
        <span className="text-gray-600">{label}</span>
        <span className="font-medium tabular-nums text-gray-900">
          {used}{unit}
          <span className="font-normal text-gray-400"> / {unlimited ? 'Unlimited' : `${limit}${unit}`}</span>
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-gray-100">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

// On/off switch with a label and an optional hint
export function Toggle({ checked, onChange, label, hint, disabled = false }) {
  return (
    <label className={`flex items-start justify-between gap-4 ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}>
      <span className="min-w-0">
        <span className="block text-body-sm font-medium text-gray-900">{label}</span>
        {hint && <span className="mt-0.5 block text-caption text-gray-500">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={!!checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${checked ? 'bg-blue-600' : 'bg-gray-300'}`}
      >
        <span className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${checked ? 'translate-x-[18px]' : 'translate-x-0.5'}`} />
      </button>
    </label>
  );
}
