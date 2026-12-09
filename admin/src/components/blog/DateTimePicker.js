import React, { useEffect, useRef, useState } from 'react';
import { inputClass } from '../common/ui';

// Date and time picker in the panel's style (the browser's own datetime-local
// popup can't be styled). Value: "YYYY-MM-DDTHH:mm" in local time, or ''.

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const pad = (n) => String(n).padStart(2, '0');
const toValue = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const parse = (v) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v || '');
  return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) : null;
};
const sameDay = (a, b) => a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

const Chevron = ({ dir }) => (
  <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    <path d={dir === 'left' ? 'M12.5 15 7.5 10l5-5' : 'M7.5 5l5 5-5 5'} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const CalendarIcon = () => (
  <svg viewBox="0 0 20 20" className="h-4 w-4 text-gray-400" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
    <rect x="3" y="4.5" width="14" height="12" rx="2" />
    <path d="M3 8.5h14M7 3v3M13 3v3" strokeLinecap="round" />
  </svg>
);

// One part of the time (hours or minutes): − value +, wraps around; type a
// number or use the arrow keys.
function TimeStepper({ label, value, max, step, onChange }) {
  const [text, setText] = useState(null); // while typing
  const shift = (dir) => {
    const next = dir > 0 ? Math.floor(value / step) * step + step : Math.ceil(value / step) * step - step;
    onChange(((next % (max + 1)) + max + 1) % (max + 1));
  };
  const commit = () => {
    const n = parseInt(text, 10);
    if (!Number.isNaN(n)) onChange(Math.min(max, Math.max(0, n)));
    setText(null);
  };
  const btn = 'flex h-full w-7 items-center justify-center text-gray-400 hover:bg-gray-50 hover:text-gray-900';
  return (
    <div className="flex h-8 items-center overflow-hidden rounded-lg border border-gray-200 bg-white focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/15">
      <button type="button" tabIndex={-1} className={btn} onClick={() => shift(-1)} aria-label={`Earlier ${label.toLowerCase()}`}>
        <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 10h10" strokeLinecap="round" /></svg>
      </button>
      <input aria-label={label} inputMode="numeric" maxLength={2}
        className="w-7 bg-transparent text-center text-label font-medium tabular-nums text-gray-900 focus:outline-none"
        value={text ?? pad(value)}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setText(e.target.value.replace(/\D/g, ''))}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') { e.preventDefault(); shift(1); }
          if (e.key === 'ArrowDown') { e.preventDefault(); shift(-1); }
          if (e.key === 'Enter') { e.preventDefault(); commit(); }
        }} />
      <button type="button" tabIndex={-1} className={btn} onClick={() => shift(1)} aria-label={`Later ${label.toLowerCase()}`}>
        <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 10h10M10 5v10" strokeLinecap="round" /></svg>
      </button>
    </div>
  );
}

export default function DateTimePicker({ label, hint, value, onChange }) {
  const selected = parse(value);
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => {
    const d = selected || new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!rootRef.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const toggle = () => {
    if (!open) {
      const d = selected || new Date();
      setMonth(new Date(d.getFullYear(), d.getMonth(), 1));
    }
    setOpen((o) => !o);
  };

  // A new day keeps the chosen time (or 09:00 when there was none)
  const pickDay = (day) => {
    const t = selected || new Date(0, 0, 1, 9, 0);
    onChange(toValue(new Date(day.getFullYear(), day.getMonth(), day.getDate(), t.getHours(), t.getMinutes())));
  };
  const setTime = (h, m) => {
    const d = selected || new Date();
    onChange(toValue(new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m)));
  };

  // 6 weeks starting on the Monday on or before the 1st
  const start = new Date(month.getFullYear(), month.getMonth(), 1 - ((month.getDay() + 6) % 7));
  const days = Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  const today = new Date();
  const hour = selected ? selected.getHours() : 9;
  const minute = selected ? selected.getMinutes() : 0;

  const display = selected
    ? selected.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '';

  return (
    <div ref={rootRef} className="relative">
      <span className="mb-1.5 block text-label text-gray-700">{label}</span>
      <button type="button" onClick={toggle} aria-haspopup="dialog" aria-expanded={open}
        className={`${inputClass} flex items-center justify-between text-left ${open ? 'border-blue-600 ring-2 ring-blue-600/15' : ''}`}>
        <span className={display ? 'text-gray-900' : 'text-gray-400'}>{display || 'When you publish'}</span>
        <CalendarIcon />
      </button>
      {hint && <span className="mt-1 block text-caption text-gray-500">{hint}</span>}

      {open && (
        <div role="dialog" aria-label={label}
          className="absolute right-0 z-30 mt-2 w-72 rounded-xl border border-gray-200 bg-white p-3 shadow-lg">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900" aria-label="Previous month">
              <Chevron dir="left" />
            </button>
            <span className="text-label font-semibold text-gray-900">
              {month.toLocaleString(undefined, { month: 'long', year: 'numeric' })}
            </span>
            <button type="button" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900" aria-label="Next month">
              <Chevron dir="right" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-0.5 text-center">
            {WEEKDAYS.map((w) => <span key={w} className="py-1 text-caption text-gray-400">{w}</span>)}
            {days.map((d) => {
              const isSel = sameDay(d, selected);
              const inMonth = d.getMonth() === month.getMonth();
              return (
                <button key={d.toISOString()} type="button" onClick={() => pickDay(d)}
                  className={`h-8 rounded-lg text-label transition-colors ${
                    isSel ? 'bg-blue-600 font-medium text-white'
                      : `${inMonth ? 'text-gray-900' : 'text-gray-300'} hover:bg-gray-100 ${sameDay(d, today) ? 'font-semibold text-blue-600' : ''}`}`}>
                  {d.getDate()}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-gray-100 pt-3">
            <span className="text-label text-gray-700">Time</span>
            <div className="flex items-center gap-1">
              <TimeStepper label="Hour" value={hour} max={23} step={1} onChange={(h) => setTime(h, minute)} />
              <span className="text-gray-400">:</span>
              <TimeStepper label="Minute" value={minute} max={59} step={5} onChange={(m) => setTime(hour, m)} />
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between">
            <div className="flex gap-1">
              <button type="button" onClick={() => { onChange(''); setOpen(false); }}
                className="rounded-lg px-2 py-1 text-label text-gray-500 hover:bg-gray-100 hover:text-gray-900">Clear</button>
              <button type="button" onClick={() => onChange(toValue(new Date()))}
                className="rounded-lg px-2 py-1 text-label text-gray-500 hover:bg-gray-100 hover:text-gray-900">Now</button>
            </div>
            <button type="button" onClick={() => setOpen(false)}
              className="rounded-lg bg-blue-600 px-3 py-1 text-label font-medium text-white hover:bg-blue-700">Done</button>
          </div>
        </div>
      )}
    </div>
  );
}
