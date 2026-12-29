import React, { useEffect, useId, useRef, useState } from 'react';

// Dropdown in the panel's style, used instead of the browser's native <select>.
// A drop-in replacement: takes the same <option> children (value, label,
// disabled) and calls onChange({ target: { value } }) like a select does.
// `variant="filter"` is the compact list-filter look (FilterDropdown).

function readOptions(children, out = []) {
  React.Children.forEach(children, (child) => {
    if (!child) return;
    if (child.type === React.Fragment) { readOptions(child.props.children, out); return; }
    if (child.type === 'option') {
      const label = React.Children.toArray(child.props.children).join('');
      out.push({ value: String(child.props.value ?? label), label, disabled: !!child.props.disabled });
    }
  });
  return out;
}

const Check = () => (
  <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0 text-blue-600" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="m5 10.5 3.2 3L15 7" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export default function Select({ value, onChange, children, variant = 'field', highlight = false, className = '', disabled = false, ...rest }) {
  const options = readOptions(children);
  const current = String(value ?? '');
  const selected = options.find((o) => o.value === current);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const rootRef = useRef(null);
  const listRef = useRef(null);
  const buttonRef = useRef(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!rootRef.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  // Keep the highlighted option in view while moving with the keyboard
  useEffect(() => {
    if (open && active >= 0) listRef.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const openMenu = () => {
    setActive(Math.max(0, options.findIndex((o) => o.value === current)));
    setOpen(true);
  };
  const choose = (opt) => {
    if (!opt || opt.disabled) return;
    if (opt.value !== current) onChange?.({ target: { value: opt.value, type: 'select-one' } });
    setOpen(false);
    buttonRef.current?.focus();
  };
  const move = (dir) => {
    let i = active;
    for (let n = 0; n < options.length; n += 1) {
      i = (i + dir + options.length) % options.length;
      if (!options[i].disabled) { setActive(i); return; }
    }
  };

  const onKeyDown = (e) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); openMenu(); }
      return;
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(options[active]); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); }
    else if (e.key === 'Tab') setOpen(false);
  };

  const filter = variant === 'filter';
  const tone = filter && highlight ? 'border-blue-300 bg-blue-50 font-medium text-blue-700' : 'border-gray-200 text-gray-900';
  const ring = open ? 'border-blue-600 ring-2 ring-blue-600/15' : '';

  return (
    <div ref={rootRef} className={`relative ${filter ? 'inline-block max-sm:flex-1' : 'w-full'} ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={onKeyDown}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={rest['aria-label']}
        className={`flex h-9 items-center justify-between gap-2 rounded-lg border bg-white px-3 text-left text-body shadow-sm transition-colors sm:text-body-sm hover:border-gray-300 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-400 ${filter ? 'min-w-[8.5rem] max-sm:w-full' : 'w-full'} ${tone} ${ring}`}
      >
        <span className="truncate">{selected ? selected.label : ''}</span>
        <svg viewBox="0 0 20 20" className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="m5.5 8 4.5 4.5L14.5 8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        // preventDefault: inside a <label> (Field), a click on the menu's padding
        // would otherwise "click" the button again and close the menu
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          onClick={(e) => e.preventDefault()}
          className={`absolute left-0 z-40 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-gray-200 bg-white p-1 shadow-lg ${filter ? 'min-w-full w-max max-w-xs' : 'w-full'}`}
        >
          {options.map((opt, i) => {
            const isSel = opt.value === current;
            return (
              <li
                key={`${opt.value}-${i}`}
                role="option"
                aria-selected={isSel}
                aria-disabled={opt.disabled || undefined}
                onMouseEnter={() => !opt.disabled && setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(opt)}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-body sm:text-body-sm ${
                  opt.disabled ? 'cursor-not-allowed text-gray-400'
                    : `${i === active ? 'bg-gray-100' : ''} ${isSel ? 'font-medium text-gray-900' : 'text-gray-700'}`}`}
              >
                <span className="truncate">{opt.label}</span>
                {isSel && <Check />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
