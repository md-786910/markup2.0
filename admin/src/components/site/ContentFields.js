import React, { useEffect, useRef, useState } from 'react';
import MediaPicker from '../blog/MediaPicker';
import Select from '../common/Select';
import { Button, Toggle, inputClass } from '../common/ui';
import { ICON_PATHS } from './iconPaths';
import { cleanPath, filledIn, helpOf, isRichText, itemName, labelOf, optionLabel } from './fieldInfo';

// The form of a landing page, built from its content: the shape of the default
// content (`base`) and the names of its fields decide which control is shown,
// fieldInfo.js how it is called. The server checks the same rules
// (server/utils/siteContent/index.js).
//
// `ctx` is shared by all fields: options, listSizes, links, images, onImage,
// error { field, reason } from the last save, and target { path }: a field to
// open and go to (chosen in the preview, or the one with the error). For emails
// also vars { path: { name: what it is } }: the {placeholders} a text can hold.

const textarea = `${inputClass} h-auto py-2 leading-normal`;
const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const hasKeys = (v, keys) => isObject(v) && Object.keys(v).length === keys.length && keys.every((k) => k in v);
const isLink = (base) => hasKeys(base, ['label', 'href']);
const isImage = (base) => isObject(base) && 'src' in base; // `alt` only where the image says something
const within = (path, parent) => path === parent || path.startsWith(`${parent}.`);
const sentence = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const LONG = new Set(['text', 'lead', 'answer', 'quote', 'summary', 'note', 'how']);
const LONG_LIST = /paragraphs$/;
const CELL = /^(tool\.values|table\.kommently)\.\w+$/;
// Logos in a list: any shape, and no original to go back to
const LOGO = /^brands\.items\.\d+\.image$/;
const URL_FIELD = /(^|\.)href$|^footer\.social\.\w+$/;

function sizeOf(path, sizes) {
  return sizes.find((s) => new RegExp(s.pattern).test(cleanPath(path))) || { min: 1, max: 20 };
}

// An empty copy of a list item; choices keep a valid value
function blank(base, options, key) {
  if (Array.isArray(base)) return [blank(base[0], options)];
  if (isObject(base)) return Object.fromEntries(Object.entries(base).map(([k, v]) => [k, blank(v, options, k)]));
  return typeof base === 'string' ? (options[key] ? base : '') : base;
}

const summaryOf = (item) => item.title || item.label || item.name || item.question || item.text || '';

// Goes to this field when it is the target: into view, with the cursor in it
function useTarget(ctx, matches) {
  const ref = useRef(null);
  const hit = !!ctx.target && matches(ctx.target.path);
  useEffect(() => {
    if (!hit) return;
    ref.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    ref.current?.querySelector('input:not([type=file]), textarea, button:not([data-undo])')?.focus({ preventScroll: true });
    ctx.onArrive();
  }, [hit, ctx]);
  return ref;
}

/** Label, control, help and error of one field. Its path tells the preview what to point at. */
function FieldBox({ path, exact, label, help, ctx, onUndo, group = false, children }) {
  const ref = useTarget(ctx, (p) => (exact ? p === path : within(p, path)));
  const error = ctx.error && (exact ? ctx.error.field === path : within(ctx.error.field, path)) ? ctx.error.reason : null;
  const Tag = group ? 'fieldset' : 'div';
  const Label = group ? 'legend' : 'span';
  return (
    <Tag ref={ref} data-path={path} className="block min-w-0">
      <Label className={group ? 'mb-1.5 w-full' : 'mb-1.5 block'}>
        <span className="flex items-baseline justify-between gap-3">
          <span className="text-label text-gray-700">{label}</span>
          {onUndo && <button type="button" data-undo onClick={onUndo} aria-label={`Use the original: ${label}`} className="shrink-0 text-caption text-gray-500 underline underline-offset-2 hover:text-gray-900">Use original</button>}
        </span>
      </Label>
      <div className={error ? 'rounded-lg ring-2 ring-red-600 ring-offset-2' : undefined}>{children}</div>
      {error && <p role="alert" className="mt-2 text-body-sm font-medium text-red-700">{sentence(error)}</p>}
      {help && <p className="mt-1 text-caption text-gray-500">{help}</p>}
    </Tag>
  );
}

// A group of fields that stays closed until it is needed
function Group({ path, label, help, ctx, children }) {
  const reached = [ctx.target?.path, ctx.error?.field].some((p) => p && within(p, path));
  const [open, setOpen] = useState(reached);
  useEffect(() => { if (reached) setOpen(true); }, [reached]);
  return (
    <div className="rounded-lg border border-gray-200">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-start gap-2 px-3 py-2.5 text-left">
        <Chevron open={open} />
        <span className="min-w-0">
          <span className="block text-body-sm font-medium text-gray-900">{label}</span>
          {help && <span className="mt-0.5 block text-caption text-gray-500">{help}</span>}
        </span>
      </button>
      {open && <div className="space-y-5 border-t border-gray-100 p-4">{children}</div>}
    </div>
  );
}

export function Chevron({ open }) {
  return (
    <svg viewBox="0 0 20 20" className={`mt-0.5 h-4 w-4 shrink-0 text-gray-400 transition-transform ${open ? '' : '-rotate-90'}`} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m5.5 8 4.5 4.5L14.5 8" strokeLinecap="round" strokeLinejoin="round" /></svg>
  );
}

function CellInput({ label, value, onChange }) {
  const kind = value === null ? 'unknown' : typeof value === 'string' ? 'text' : value ? 'yes' : 'no';
  return (
    <div className="space-y-2">
      <Select aria-label={`${label}: kind of answer`} value={kind} onChange={(e) => onChange({ unknown: null, yes: true, no: false, text: ' ' }[e.target.value])}>
        <option value="yes">Yes (check mark)</option>
        <option value="no">No (cross)</option>
        <option value="unknown">Not stated on their website</option>
        <option value="text">Write an answer</option>
      </Select>
      {kind === 'text' && <input aria-label={label} className={inputClass} value={value.trimStart()} onChange={(e) => onChange(e.target.value || ' ')} />}
    </div>
  );
}

// Where a link goes: a page from a list, or an address of one of these kinds
const APP_LINKS = { '{app}/onboarding': 'Sign up (Kommently app)', '{app}/login': 'Log in (Kommently app)' };
const LINK_KINDS = {
  web: { label: 'Another website…', start: 'https://', placeholder: 'https://example.com', hint: 'Copy the full address from your browser.' },
  mail: { label: 'An email address…', start: 'mailto:', placeholder: 'name@example.com', hint: 'Opens the visitor’s email program.' },
  part: { label: 'A part of a page…', start: '#', placeholder: '#how', hint: 'For example #how for a section of this page, or /support#contact for one of another page.' },
  other: { label: 'Something else…', start: '/', placeholder: '/page', hint: 'An address on this website, a tel: number, or {app}/… for the Kommently app.' },
};
function linkKind(value, pages) {
  if (!value) return 'none';
  if (pages.some((p) => p.value === value) || APP_LINKS[value]) return value;
  if (/^https?:/i.test(value)) return 'web';
  if (/^mailto:/i.test(value)) return 'mail';
  return value.includes('#') ? 'part' : 'other';
}
function LinkTarget({ label, value, onChange, pages }) {
  // A kind just chosen stays, even while the address is still empty or matches a page
  const [chosen, setChosen] = useState(null);
  const kind = chosen || linkKind(value, pages);
  const choose = (k) => {
    setChosen(LINK_KINDS[k] ? k : null);
    onChange(LINK_KINDS[k] ? LINK_KINDS[k].start : k);
  };
  const typed = LINK_KINDS[kind];
  return (
    <div className="space-y-2">
      <Select aria-label={`${label}: where it goes`} value={kind} onChange={(e) => choose(e.target.value)}>
        {kind === 'none' && <option value="none" disabled>Choose where it goes</option>}
        {pages.map((p) => <option key={p.value} value={p.value}>{`${p.label} page`}</option>)}
        {Object.entries(APP_LINKS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        {Object.entries(LINK_KINDS).map(([k, d]) => <option key={k} value={k}>{d.label}</option>)}
      </Select>
      {typed && (
        <div>
          <input
            aria-label={`${label}: address`}
            className={inputClass}
            value={kind === 'mail' ? value.replace(/^mailto:/i, '') : value}
            placeholder={typed.placeholder}
            onChange={(e) => onChange(kind === 'mail' ? `mailto:${e.target.value.trim()}` : e.target.value.trim())}
          />
          <p className="mt-1 text-caption text-gray-500">{typed.hint}</p>
        </div>
      )}
    </div>
  );
}

function IconInput({ label, value, options, onChange }) {
  const [open, setOpen] = useState(false);
  const draw = (name) => (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {[].concat(ICON_PATHS[name] || []).map((d) => <path key={d} d={d} />)}
    </svg>
  );
  return (
    <div>
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 text-gray-700">{draw(value)}</span>
        <span className="text-body-sm text-gray-700">{optionLabel(value)}</span>
        <Button size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close' : 'Change'}</Button>
      </div>
      {open && (
        <div role="group" aria-label={`${label}: choices`} className="mt-2 grid grid-cols-8 gap-1 rounded-lg border border-gray-200 p-2">
          {options.map((o) => (
            <button key={o} type="button" title={optionLabel(o)} aria-label={optionLabel(o)} aria-pressed={o === value} onClick={() => { onChange(o); setOpen(false); }}
              className={`flex h-9 items-center justify-center rounded-lg ${o === value ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-600' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'}`}>
              {draw(o)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function useImageSize(url) {
  const [size, setSize] = useState(null);
  useEffect(() => {
    setSize(null);
    if (!url) return undefined;
    const img = new Image();
    img.onload = () => setSize({ w: img.naturalWidth, h: img.naturalHeight });
    img.src = url;
    return () => { img.onload = null; };
  }, [url]);
  return size;
}

/** Preview, size advice, Replace and, once changed, Use original (a `logo` can be removed instead). `src` is a stored path, `images` maps it to its address. */
export function ImagePick({ label, logo = false, src, original, fallback, size: wanted, images, onImage, onPick, onReset }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState(null); // { path, size in bytes }
  const url = images[src || fallback];
  const size = useImageSize(url);
  const originalSize = useImageSize(images[original || fallback]);
  const ideal = wanted || originalSize;
  const offShape = !logo && size && ideal && Math.abs(size.w / size.h / (ideal.w / ideal.h) - 1) > 0.03;
  const tooSmall = !logo && size && ideal && size.w < ideal.w * 0.75;
  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        {url
          ? <img src={url} alt="" className={`h-28 w-44 shrink-0 rounded-lg border border-gray-200 object-contain ${logo ? 'bg-white p-3' : 'bg-gray-50'}`} />
          : <span className="flex h-28 w-44 shrink-0 items-center justify-center rounded-lg border border-dashed border-gray-300 bg-gray-50 text-caption text-gray-500">No image yet</span>}
        <div className="min-w-0">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setOpen(true)}>{logo ? (src ? 'Replace logo' : 'Add logo') : 'Replace image'}</Button>
            {logo ? src && <Button size="sm" variant="ghost" onClick={onReset}>Remove logo</Button> : src !== original && <Button size="sm" variant="ghost" onClick={onReset}>Use original</Button>}
          </div>
          {logo && <p className="mt-2 text-caption text-gray-500">Best: a PNG or WebP with a transparent background, about 400 pixels wide, that is readable on white. Up to 5 MB.</p>}
          {!logo && ideal && <p className="mt-2 text-caption text-gray-500">Best size: {ideal.w} × {ideal.h} pixels. JPEG, PNG or WebP, up to 5 MB.</p>}
        </div>
      </div>
      {src !== original && (offShape || tooSmall) && (
        <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-body-sm text-amber-900">
          This image is {size.w} × {size.h} pixels. {offShape ? 'Its shape is different from the original, so the page may look different.' : 'It is smaller than advised and may look blurry.'} Check it on the page before you publish.
        </p>
      )}
      {picked && picked.path === src && picked.size > 400 * 1024 && (
        <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-body-sm text-amber-900">
          This file is {picked.size >= 1024 * 1024 ? `${(picked.size / 1024 / 1024).toFixed(1)} MB` : `${Math.round(picked.size / 1024)} KB`}. Large images make the page slow to open, and Google ranks fast pages better. Try to stay under 400 KB, for example by saving it as WebP.
        </p>
      )}
      <MediaPicker isOpen={open} onClose={() => setOpen(false)} title={label} onSelect={(item) => { setPicked(item); onImage(item.path, item.url); onPick(item); setOpen(false); }} />
    </div>
  );
}

function ListItem({ path, index, count, name, base, item, min, max, onChange, onMove, onRemove, ctx }) {
  const reached = [ctx.target?.path, ctx.error?.field].some((p) => p && within(p, path));
  const [open, setOpen] = useState(item.isNew || reached);
  useEffect(() => { if (reached) setOpen(true); }, [reached]);
  const tools = (
    <div className="flex shrink-0 items-center">
      <Button size="sm" variant="ghost" className="px-2" disabled={index === 0} onClick={() => onMove(-1)} title="Move up" aria-label={`Move ${name} ${index + 1} up`}>↑</Button>
      <Button size="sm" variant="ghost" className="px-2" disabled={index === count - 1} onClick={() => onMove(1)} title="Move down" aria-label={`Move ${name} ${index + 1} down`}>↓</Button>
      {min !== max && <Button size="sm" variant="ghost" className="px-2" disabled={count <= min} title={count <= min ? `This list needs at least ${min}` : undefined} onClick={onRemove} aria-label={`Remove ${name} ${index + 1}`}>Remove</Button>}
    </div>
  );
  if (!isObject(base)) {
    return (
      <FieldRow path={path} ctx={ctx} tools={tools}>
        {LONG_LIST.test(cleanPath(path))
          ? <textarea aria-label={`${sentence(name)} ${index + 1}`} className={textarea} rows={4} value={item.value} onChange={(e) => onChange(e.target.value)} />
          : <input aria-label={`${sentence(name)} ${index + 1}`} className={inputClass} value={item.value} onChange={(e) => onChange(e.target.value)} />}
      </FieldRow>
    );
  }
  return (
    <div className="rounded-lg border border-gray-200">
      <div className="flex items-center gap-1 py-1 pl-3 pr-1">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-w-0 flex-1 items-center gap-2 py-1 text-left text-body-sm font-medium text-gray-900 hover:text-blue-700">
          <Chevron open={open} />
          <span className="truncate">{summaryOf(item.value) || `New ${name}`}</span>
        </button>
        {tools}
      </div>
      {open && <div className="space-y-5 border-t border-gray-100 p-4"><ObjectFields path={path} base={base} value={item.value} onChange={onChange} ctx={ctx} /></div>}
    </div>
  );
}

function FieldRow({ path, ctx, tools, children }) {
  const ref = useTarget(ctx, (p) => p === path);
  return <div ref={ref} data-path={path} className="flex items-start gap-1">{children}{tools}</div>;
}

let nextId = 0;
function ListField({ path, base, value, onChange, onUndo, ctx }) {
  const { min, max } = sizeOf(path, ctx.listSizes);
  const name = itemName(path);
  // Ids keep an item's open state with it while items move
  const [ids, setIds] = useState(() => value.map(() => ({ id: nextId++ })));
  const known = ids.length === value.length ? ids : value.map((_, i) => ids[i] || { id: `x${i}` });
  const change = (nextValue, nextIds) => { setIds(nextIds); onChange(nextValue); };
  const swap = (list, i, by) => { const next = [...list]; [next[i], next[i + by]] = [next[i + by], next[i]]; return next; };
  const drop = (list, i) => list.filter((_, j) => j !== i);
  const count = min === max ? `Always ${min}, to fit the design.` : value.length >= max ? `This list is full: at most ${max}, to fit the design.` : null;
  return (
    <FieldBox path={path} exact group label={labelOf(path)} help={[helpOf(path), count].filter(Boolean).join(' ')} ctx={ctx} onUndo={onUndo}>
      <ul className="space-y-2">
        {value.map((v, i) => (
          <li key={known[i].id}>
            <ListItem
              path={`${path}.${i}`} index={i} count={value.length} name={name} base={base[0]} item={{ value: v, isNew: !!known[i].isNew }} min={min} max={max} ctx={ctx}
              onChange={(x) => onChange(value.map((y, j) => (j === i ? x : y)))}
              onMove={(by) => change(swap(value, i, by), swap(known, i, by))}
              onRemove={() => change(drop(value, i), drop(known, i))}
            />
          </li>
        ))}
      </ul>
      {min !== max && value.length < max && (
        <Button size="sm" className="mt-2" onClick={() => change([...value, blank(base[0], ctx.options)], [...known, { id: nextId++, isNew: true }])}>+ Add {name}</Button>
      )}
    </FieldBox>
  );
}

// What Kommently fills in for each email; a click puts it where the cursor is
function Insert({ vars, onInsert }) {
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
      <span className="text-caption text-gray-500">Add:</span>
      {Object.entries(vars).map(([v, what]) => (
        <button key={v} type="button" data-undo title={what} aria-label={`Add {${v}}: ${what}`} onMouseDown={(e) => e.preventDefault()} onClick={() => onInsert(`{${v}}`)} className="rounded-md border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-caption text-gray-600 hover:border-gray-300 hover:text-gray-900">{`{${v}}`}</button>
      ))}
    </div>
  );
}

// Marks for the long texts of the legal pages. `line` marks go to the start of
// the lines the cursor is in, the others around the selected words.
const MARKS = [
  { label: 'Subheading', line: '## ' },
  { label: 'Bullet point', line: '- ' },
  { label: 'Bold', before: '**', after: '**', sample: 'bold words' },
  { label: 'Link', before: '[', after: '](https://)', sample: 'link text' },
];
function mark({ line, before, after, sample }, value, from, to) {
  if (line) {
    const start = value.lastIndexOf('\n', from - 1) + 1;
    const end = value.indexOf('\n', to) < 0 ? value.length : value.indexOf('\n', to);
    const lines = value.slice(start, end).split('\n');
    const has = lines.some(Boolean) && lines.every((l) => !l || l.startsWith(line));
    const text = lines.map((l) => (!l && lines.length > 1 ? l : has ? l.slice(line.length) : line + l.replace(/^(## |- )/, ''))).join('\n');
    return { value: value.slice(0, start) + text + value.slice(end), from: start + text.length, to: start + text.length };
  }
  const words = value.slice(from, to) || sample;
  const at = from + before.length;
  // After a link's words, the cursor goes to its address
  const address = at + words.length + 2;
  return { value: value.slice(0, from) + before + words + after + value.slice(to), from: after === '**' ? at : address, to: after === '**' ? at + words.length : address + 'https://'.length };
}
function Marks({ onMark }) {
  return (
    <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
      {MARKS.map((m) => (
        <button key={m.label} type="button" data-undo onMouseDown={(e) => e.preventDefault()} onClick={() => onMark(m)} className="rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 text-caption text-gray-700 hover:border-gray-300 hover:text-gray-900">{m.label}</button>
      ))}
    </div>
  );
}

function ContentField({ name, path, base, value, onChange, ctx }) {
  const input = useRef(null);
  // Decided once: swapping the control while someone types would drop the cursor
  const [startedLong] = useState(LONG.has(name) || (typeof base === 'string' && base.length > 40) || (typeof value === 'string' && value.length > 40));
  const label = labelOf(path);
  const help = helpOf(path);
  const box = { path, label, help, ctx };
  // Items of a list have no original of their own
  const undo = !/\.\d+(\.|$)/.test(path) && JSON.stringify(base) !== JSON.stringify(value) ? () => onChange(base) : undefined;

  if (CELL.test(path)) return <FieldBox {...box} exact onUndo={undo}><CellInput label={label} value={value} onChange={onChange} /></FieldBox>;
  if (typeof base === 'boolean') return <div data-path={path}><Toggle label={label} checked={value} onChange={onChange} /></div>;
  if (Array.isArray(base)) return <ListField path={path} base={base} value={value} onChange={onChange} onUndo={undo} ctx={ctx} />;
  if (isLink(base)) {
    return (
      <FieldBox {...box} group onUndo={undo}>
        <div className="space-y-2 rounded-lg border border-gray-200 p-3">
          <label className="block"><span className="mb-1 block text-caption text-gray-500">Text</span><input aria-label={`${label}: text`} className={inputClass} value={value.label} onChange={(e) => onChange({ ...value, label: e.target.value })} /></label>
          <div><span className="mb-1 block text-caption text-gray-500">Goes to</span><LinkTarget label={label} value={value.href} pages={ctx.links} onChange={(href) => onChange({ ...value, href })} /></div>
        </div>
      </FieldBox>
    );
  }
  if (isImage(base)) {
    return (
      <FieldBox {...box} group>
        <ImagePick
          label={label}
          logo={LOGO.test(path)}
          src={value.src}
          original={base.src}
          images={ctx.images}
          onImage={ctx.onImage}
          onPick={(item) => onChange('alt' in base ? { src: item.path, alt: item.alt || value.alt } : { src: item.path })}
          onReset={() => onChange(LOGO.test(path) ? { ...base, src: '' } : base)}
        />
        {'alt' in base && <><label className="mt-3 block">
          <span className="mb-1 block text-caption text-gray-500">Description (alt text)</span>
          <textarea aria-label={`${label}: description`} rows={2} className={textarea} value={value.alt} onChange={(e) => onChange({ ...value, alt: e.target.value })} />
        </label>
        <p className="mt-1 text-caption text-gray-500">Say what the image shows, in one sentence. Google and visitors who can’t see it rely on this.</p></>}
      </FieldBox>
    );
  }
  if (isObject(base)) {
    return <Group path={path} label={label} help={help} ctx={ctx}><ObjectFields path={path} base={base} value={value} onChange={onChange} ctx={ctx} /></Group>;
  }
  if (name === 'icon') return <FieldBox {...box} exact onUndo={undo}><IconInput label={label} value={value} options={ctx.options.icon} onChange={onChange} /></FieldBox>;
  if (ctx.options[name]) {
    const choices = ctx.options[name].includes(value) ? ctx.options[name] : [value, ...ctx.options[name]];
    return (
      <FieldBox {...box} exact onUndo={undo}>
        <Select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
          {choices.map((o) => <option key={o} value={o}>{optionLabel(o)}</option>)}
        </Select>
      </FieldBox>
    );
  }
  if (URL_FIELD.test(path)) {
    return (
      <FieldBox {...box} exact onUndo={undo}>
        {name === 'href' && !/^(market|brands)\./.test(path)
          ? <LinkTarget label={label} value={value} pages={ctx.links} onChange={onChange} />
          : <input aria-label={label} className={inputClass} value={value} placeholder="https://…" onChange={(e) => onChange(e.target.value.trim())} />}
      </FieldBox>
    );
  }
  const long = startedLong || value.includes('\n');
  const tooLong = undo && value.length > base.length + 20 && value.length > base.length * 1.4;
  const vars = ctx.vars?.[path];
  const insert = (text) => {
    const { selectionStart: from, selectionEnd: to } = input.current;
    onChange(value.slice(0, from) + text + value.slice(to));
    // After the new value is in the field
    setTimeout(() => { input.current?.focus(); input.current?.setSelectionRange(from + text.length, from + text.length); });
  };
  if (isRichText(path)) {
    const onMark = (m) => {
      const next = mark(m, value, input.current.selectionStart, input.current.selectionEnd);
      onChange(next.value);
      setTimeout(() => { input.current?.focus(); input.current?.setSelectionRange(next.from, next.to); });
    };
    return (
      <FieldBox {...box} exact help={['Each line is a paragraph of its own. Select words and use the buttons for a subheading, bullet points, bold words or a link.', filledIn(value, path)].filter(Boolean).join(' ')}>
        <Marks onMark={onMark} />
        <textarea ref={input} aria-label={label} className={textarea} rows={16} value={value} onChange={(e) => onChange(e.target.value)} />
      </FieldBox>
    );
  }
  return (
    <FieldBox {...box} exact onUndo={undo} help={[help, !ctx.vars && filledIn(value, path)].filter(Boolean).join(' ')}>
      {long
        ? <textarea ref={input} aria-label={label} className={textarea} rows={Math.min(8, Math.max(2, Math.ceil(value.length / 48)))} value={value} onChange={(e) => onChange(e.target.value)} />
        : <input ref={input} aria-label={label} className={inputClass} value={value} onChange={(e) => onChange(e.target.value)} />}
      {vars && Object.keys(vars).length > 0 && <Insert vars={vars} onInsert={insert} />}
      {tooLong && <p className="mt-1 text-caption text-amber-700">Longer than the original ({value.length} characters, was {base.length}). Check that it still looks good in the preview.</p>}
    </FieldBox>
  );
}

/** Every field of an object. The section switch (`visible`) is in the section's header. */
export function ObjectFields({ path, base, value, onChange, ctx }) {
  return Object.keys(base).filter((k) => k !== 'visible').map((k) => (
    <ContentField key={k} name={k} path={`${path}.${k}`} base={base[k]} value={value[k]} onChange={(v) => onChange({ ...value, [k]: v })} ctx={ctx} />
  ));
}
