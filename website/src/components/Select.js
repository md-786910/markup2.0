import React, { useEffect, useRef, useState } from 'react';
import { Icon } from './site';

// Dropdown in the site's style instead of the browser's native <select>
// (same idea as admin/src/components/common/Select.js). Takes <option>
// children and calls onChange({ target: { value } }) like a select.
// Styles: .km-select* in styles/company.css.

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

export default function Select({ id, value, onChange, children, 'aria-label': ariaLabel }) {
  const options = readOptions(children);
  const current = String(value ?? '');
  const selected = options.find((o) => o.value === current);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const rootRef = useRef(null);
  const listRef = useRef(null);
  const buttonRef = useRef(null);
  const listId = `${id || 'select'}-list`;

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!rootRef.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  useEffect(() => {
    if (open && active >= 0) listRef.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const openMenu = () => {
    setActive(Math.max(0, options.findIndex((o) => o.value === current)));
    setOpen(true);
  };
  const choose = (opt) => {
    if (!opt || opt.disabled) return;
    if (opt.value !== current) onChange?.({ target: { value: opt.value } });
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
    else if (e.key === 'Escape') { e.preventDefault(); setOpen(false); }
    else if (e.key === 'Tab') setOpen(false);
  };

  return (
    <div ref={rootRef} className="km-select">
      <button
        ref={buttonRef}
        id={id}
        type="button"
        className={`km-select-btn${open ? ' open' : ''}`}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={onKeyDown}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
      >
        <span>{selected ? selected.label : ''}</span>
        <Icon name="down" size={16} stroke={2} />
      </button>
      {open && (
        <ul ref={listRef} id={listId} role="listbox" className="km-select-list">
          {options.map((opt, i) => {
            const isSel = opt.value === current;
            return (
              <li
                key={`${opt.value}-${i}`}
                role="option"
                aria-selected={isSel}
                aria-disabled={opt.disabled || undefined}
                className={`${i === active ? 'active' : ''}${isSel ? ' selected' : ''}${opt.disabled ? ' disabled' : ''}`}
                onMouseEnter={() => !opt.disabled && setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(opt)}
              >
                {opt.label}
                {isSel && <Icon name="check" size={16} stroke={2.2} />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
