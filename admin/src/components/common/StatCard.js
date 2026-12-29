import React from 'react';
import { Link } from 'react-router-dom';

// One number with a label; `to` makes the card a link to the list behind it.
// Put several inside a StatGroup.
export default function StatCard({ label, value, hint, tone = 'default', to }) {
  const hintTone = { default: 'text-gray-500', good: 'text-emerald-700', warn: 'text-amber-700', bad: 'text-red-600' }[tone];
  const dot = { good: 'bg-emerald-500', warn: 'bg-amber-500', bad: 'bg-red-500' }[tone];
  const body = (
    <>
      <p className="flex items-center justify-between gap-2 text-body-sm text-gray-500">
        {label}
        {to && (
          <svg className="h-4 w-4 shrink-0 text-gray-300 transition-colors group-hover:text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
          </svg>
        )}
      </p>
      <p className="mt-2 break-words text-h3 font-semibold tabular-nums text-gray-900">{value}</p>
      {hint && (
        <p className={`mt-1.5 flex items-start gap-1.5 text-caption ${hintTone}`}>
          {dot && <span className={`mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} />}
          <span className="min-w-0">{hint}</span>
        </p>
      )}
    </>
  );
  const className = 'group block min-w-0 rounded-xl border border-gray-200 bg-white p-4 sm:p-5';
  return to ? (
    <Link to={to} className={`${className} transition-colors hover:bg-gray-50`}>{body}</Link>
  ) : (
    <div className={className}>{body}</div>
  );
}
