import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { getSitePageApi, getSitePageVersionApi, updateSitePageApi } from '../../services/sitePageService';
import { Chevron, ObjectFields } from '../../components/site/ContentFields';
import EmailPreview from '../../components/site/EmailPreview';
import LivePreview from '../../components/site/LivePreview';
import SeoFields, { IndexingNotice } from '../../components/site/SeoFields';
import { checkSeo } from '../../components/site/seoCheck';
import { labelOf } from '../../components/site/fieldInfo';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import Modal from '../../components/common/Modal';
import { Button, EmptyState, PageHeader, Tabs, Toggle } from '../../components/common/ui';
import { confirmDialog } from '../../utils/confirm';
import { formatDateTime } from '../../utils/formatters';
import { toast, toastError } from '../../utils/toast';

// Landing pages and emails are edited the same way
const KINDS = {
  'site-pages': {
    back: { to: '/site-pages', label: 'Landing pages' }, title: 'Landing page', missing: 'This page does not exist', failed: 'Could not load this page', original: 'Shows the original content', originalVersion: 'Original content',
    published: 'Published. Visitors see your changes now.', resetSection: 'All texts, links and images of this section become the original ones. The website changes when you publish.', discard: 'The form goes back to what is on the website now.',
    loaded: 'Loaded. Check the preview, then publish to put it on the website.', unsaved: 'You have changes that visitors don’t see yet.', history: 'The website only changes when you publish it.', live: 'on the website now',
  },
  emails: {
    back: { to: '/emails', label: 'Emails' }, title: 'Email', missing: 'This email does not exist', failed: 'Could not load this email', original: 'Uses the original texts', originalVersion: 'Original texts',
    published: 'Published. The next email uses your texts.', resetSection: 'All texts of this section become the original ones. Emails change when you publish.', discard: 'The form goes back to the texts that are sent now.',
    loaded: 'Loaded. Check the preview, then publish to use it.', unsaved: 'You have changes that are not in the emails yet.', history: 'Emails only change when you publish it.', live: 'used now',
  },
};
const formOf = ({ content, seo, phrase }) => ({ content, seo, phrase: phrase || '' });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Unsaved work stays in this browser until it is published or discarded, so
// closing the page or a lost connection costs nothing
const draftKey = (key) => `site-page-draft:${key}`;
const drafts = {
  read(key, defaults) {
    try {
      const d = JSON.parse(localStorage.getItem(draftKey(key)));
      // The page's fields changed since (an update of Kommently): it no longer fits
      return d && same(d.defaults, defaults) ? d : null;
    } catch { return null; }
  },
  write(key, draft) { try { localStorage.setItem(draftKey(key), JSON.stringify(draft)); } catch { /* storage full or off */ } },
  clear(key) { try { localStorage.removeItem(draftKey(key)); } catch { /* storage off */ } },
};

// When the email is sent and what the { } in its texts stand for
function EmailHelp({ when, vars }) {
  const all = Object.entries(Object.assign({}, ...Object.values(vars)));
  return (
    <div className="space-y-2 rounded-lg border border-gray-200 bg-white px-4 py-3 text-body-sm text-gray-600">
      <p>{when}.</p>
      {all.length > 0 && (
        <>
          <p>Kommently fills these in for each email:</p>
          <ul>{all.map(([name, what]) => <li key={name}><span className="font-medium text-gray-900">{`{${name}}`}</span> {what}</li>)}</ul>
        </>
      )}
      <p>In longer texts, two stars around words make them bold: **like this**.</p>
    </div>
  );
}

// One section of the page, closed until it is opened or chosen in the preview
function Section({ name, label, first, base, saved, value, onChange, onOpen, ctx }) {
  const reached = [ctx.target?.path, ctx.error?.field].some((p) => p && (p === name || p.startsWith(`${name}.`)));
  const [open, setOpen] = useState(reached || first);
  useEffect(() => { if (reached) setOpen(true); }, [reached]);
  const reset = async () => {
    const ok = await confirmDialog({ title: 'Go back to the original section?', message: ctx.words.resetSection, confirmLabel: 'Use original' });
    if (ok) onChange(base);
  };
  const hidden = 'visible' in base && !value.visible;
  return (
    <section data-path={name} className="rounded-xl border border-gray-200 bg-white">
      <div className="flex items-center gap-3 px-4 py-3">
        <button type="button" aria-expanded={open} onClick={() => { setOpen(!open); if (!open) onOpen(name); }} className="flex min-w-0 flex-1 items-start gap-2 text-left">
          <Chevron open={open} />
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-body-sm font-semibold text-gray-900">{label || labelOf(name)}</span>
              {!same(saved, value) && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-caption text-amber-800">Not published yet</span>}
            </span>
            {!open && value.title && <span className={`mt-0.5 block truncate text-caption ${hidden ? 'text-gray-400' : 'text-gray-500'}`}>{value.title}</span>}
          </span>
        </button>
        {'visible' in base && (
          <div className="shrink-0"><Toggle label={<span className="text-caption font-normal text-gray-500">{value.visible ? 'Shown' : 'Hidden'}</span>} checked={value.visible} onChange={(visible) => onChange({ ...value, visible })} /></div>
        )}
      </div>
      {open && (
        <div className="space-y-6 border-t border-gray-100 p-4">
          {hidden && <p className="rounded-lg bg-gray-50 px-3 py-2 text-body-sm text-gray-600">This section is hidden from the page. Switch it to Shown to see it again.</p>}
          <ObjectFields path={name} base={base} value={value} onChange={onChange} ctx={ctx} />
          {!same(base, value) && <Button size="sm" variant="ghost" onClick={reset}>Use the original section</Button>}
        </div>
      )}
    </section>
  );
}

export default function SitePageEditorPage({ kind = 'site-pages' }) {
  // A new page starts fresh
  const { pageKey } = useParams();
  return <Editor key={pageKey} kind={kind} pageKey={pageKey} />;
}

function Editor({ kind, pageKey }) {
  const words = KINDS[kind];
  const navigate = useNavigate();
  const [data, setData] = useState(null); // the server's answer: page, defaults, fields, history
  const [form, setForm] = useState(null); // { content, seo, phrase }
  const [images, setImages] = useState({});
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [tab, setTab] = useState(useSearchParams()[0].get('tab') === 'seo' ? 'seo' : 'content');
  const [view, setView] = useState('edit'); // small screens show one at a time
  const [error, setError] = useState(null); // { field, reason }
  const [target, setTarget] = useState(null); // { path }: open this field
  const [focus, setFocus] = useState(null); // { path }: point at it in the preview
  const [draft, setDraft] = useState(null); // { at, form, images, outdated }: found on opening

  const show = useCallback((d) => {
    setData(d);
    setForm(formOf(d.page));
    setImages((prev) => ({ ...prev, ...d.images }));
    setError(null);
  }, []);

  const load = useCallback(() => {
    setFailed(null);
    getSitePageApi(kind, pageKey)
      .then(({ data: d }) => {
        show(d);
        const kept = drafts.read(pageKey, d.defaults);
        if (!kept || same(formOf(kept.form), formOf(d.page))) return;
        const outdated = kept.version !== d.page.version;
        setDraft({ ...kept, outdated });
        if (!outdated) {
          setForm(formOf(kept.form));
          setImages((prev) => ({ ...prev, ...kept.images }));
        }
      })
      .catch((err) => setFailed(err.response?.data?.message === 'Page not found' ? 'missing' : 'error'));
  }, [kind, pageKey, show]);
  useEffect(() => { load(); }, [load]);

  const dirty = !!data && !same(form, formOf(data.page));

  // Keep the draft; an outdated one stays until the admin decides
  useEffect(() => {
    if (!data) return undefined;
    if (!dirty) {
      if (!draft?.outdated) drafts.clear(pageKey);
      return undefined;
    }
    const write = () => drafts.write(pageKey, { at: new Date().toISOString(), version: data.page.version, defaults: data.defaults, form, images });
    const timer = setTimeout(write, 400);
    window.addEventListener('pagehide', write);
    return () => { clearTimeout(timer); window.removeEventListener('pagehide', write); write(); };
  }, [data, dirty, draft, form, images, pageKey]);

  const onArrive = useCallback(() => setTarget(null), []);
  const ctx = useMemo(() => ({
    options: data?.fields.options,
    listSizes: data?.fields.listSizes,
    links: data?.fields.links || [],
    vars: data?.fields.vars,
    words,
    images,
    onImage: (src, url) => setImages((prev) => ({ ...prev, [src]: url })),
    error,
    target,
    onArrive,
  }), [data, words, images, error, target, onArrive]);

  // A click in the preview opens the field; shared parts have a page of their own
  const pageNames = data?.fields.pageNames;
  const onSelect = useCallback((key, path) => {
    if (key !== pageKey) {
      const name = pageNames?.[key];
      if (name) toast.info(`This part is edited in “${name}”.`, { action: { label: 'Open it', onClick: () => navigate(`/${kind}/${key}`) } });
      return;
    }
    setTab('content');
    setView('edit');
    setTarget({ path });
    setFocus({ path });
  }, [kind, pageKey, pageNames, navigate]);

  const checks = useMemo(() => (data?.page.seo ? checkSeo(form, data.others) : []), [data, form]);
  // A point of the search check opens the field it is about
  const openField = (path) => {
    setTab(path.startsWith('seo.') ? 'seo' : 'content');
    setTarget({ path });
    if (!path.startsWith('seo.')) setFocus({ path });
  };

  if (failed) {
    return (
      <>
        <PageHeader title={words.title} back={words.back} />
        <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
          <EmptyState
            title={failed === 'missing' ? words.missing : words.failed}
            description={failed === 'missing' ? 'Choose one from the list.' : 'The server did not answer as expected. Try again in a moment.'}
            action={failed === 'missing' ? undefined : <Button onClick={load}>Try again</Button>}
          />
        </div>
      </>
    );
  }
  if (!data) return <div className="flex justify-center py-20"><LoadingSpinner /></div>;

  const { page, defaults, history } = data;
  const setSection = (name) => (value) => {
    setForm((f) => ({ ...f, content: { ...f.content, [name]: value } }));
    setError((e) => (e?.field.split('.')[0] === name ? null : e));
  };
  const setSeo = (patch) => {
    setForm((f) => ({ ...f, seo: { ...f.seo, ...patch } }));
    setError((e) => (e?.field.startsWith('seo.') ? null : e));
  };

  const save = async () => {
    setSaving(true);
    try {
      const res = await updateSitePageApi(kind, page.key, { version: page.version, ...form });
      setDraft(null);
      show(res.data);
      toast.success(words.published, page.url ? { action: { label: 'View page', onClick: () => window.open(page.url, '_blank', 'noopener') } } : undefined);
    } catch (err) {
      const body = err.response?.data;
      if (body?.code === 'VALIDATION' && body.field) {
        setTab(body.field.startsWith('seo.') ? 'seo' : 'content');
        setView('edit');
        setError({ field: body.field, reason: body.reason });
        setTarget({ path: body.field });
        toast.error('Not published yet: one field needs your attention. It is marked in red.');
      } else toastError(err, 'Could not publish. Your changes are kept, try again.');
    }
    setSaving(false);
  };

  const discard = async () => {
    const ok = await confirmDialog({ title: 'Discard your changes?', message: words.discard, confirmLabel: 'Discard', danger: true });
    if (!ok) return;
    setDraft(null);
    show(data);
  };

  const loadDraft = () => {
    setForm(formOf(draft.form));
    setImages((prev) => ({ ...prev, ...draft.images }));
    setDraft(null);
  };

  const loadVersion = async (version) => {
    try {
      const old = version === 0 ? { ...defaults, images: {} } : (await getSitePageVersionApi(kind, page.key, version)).data;
      setImages((prev) => ({ ...prev, ...old.images }));
      setForm((f) => ({ ...f, content: old.content, seo: old.seo }));
      setError(null);
      setHistoryOpen(false);
      toast.info(words.loaded);
    } catch (err) {
      toastError(err, 'Could not load that version.');
    }
  };

  return (
    <div className="-mb-6 lg:-mb-8">
      <PageHeader
        title={page.name}
        back={words.back}
        description={page.updatedAt ? `Last published ${formatDateTime(page.updatedAt)} by ${page.updatedByName}` : words.original}
        actions={
          <>
            {page.url && <a href={page.url} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center rounded-lg px-3.5 text-label text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900">View page</a>}
            <Button onClick={() => setHistoryOpen(true)}>Earlier versions</Button>
          </>
        }
      />

      {draft && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-body-sm text-amber-900">
          <span>
            {draft.outdated
              ? `You have unpublished changes from ${formatDateTime(draft.at)}, but someone published since. Using yours replaces the newer content.`
              : `Your unpublished changes from ${formatDateTime(draft.at)} are back in the form.`}
          </span>
          <span className="flex gap-2">
            {draft.outdated && <Button size="sm" onClick={loadDraft}>Use mine</Button>}
            <Button size="sm" onClick={() => { if (draft.outdated) { drafts.clear(pageKey); setDraft(null); } else discard(); }}>{draft.outdated ? 'Delete mine' : 'Discard them'}</Button>
          </span>
        </div>
      )}
      {page.key === 'pricing' && <p className="mb-4 rounded-xl border border-gray-200 bg-white px-4 py-3 text-body-sm text-gray-600">Plan names, prices and limits come from Plans & pricing and are changed there.</p>}

      <div className="mb-4 flex gap-2 xl:hidden">
        {[['edit', 'Edit'], ['preview', 'Preview']].map(([v, label]) => (
          <Button key={v} variant={view === v ? 'primary' : 'secondary'} aria-pressed={view === v} onClick={() => setView(v)}>{label}</Button>
        ))}
      </div>

      <div className="gap-6 xl:grid xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] 2xl:grid-cols-[minmax(0,30rem)_minmax(0,1fr)]">
        <div
          className={`min-w-0 pb-8 ${view === 'edit' ? '' : 'hidden xl:block'}`}
          onFocusCapture={(e) => {
            const path = e.target.closest('[data-path]')?.dataset.path;
            if (path && path !== focus?.path) setFocus({ path });
          }}
        >
          {page.seo && <Tabs tabs={[{ id: 'content', label: 'Page content' }, { id: 'seo', label: 'Google and sharing', count: checks.filter((c) => !c.ok).length || undefined }]} active={tab} onChange={setTab} />}
          {tab === 'content' ? (
            <div className="space-y-3">
              {page.email && <EmailHelp when={page.when} vars={data.fields.vars} />}
              {Object.keys(defaults.content).map((name, i) => (
                <Section
                  key={name}
                  name={name}
                  label={page.sections?.[name]}
                  first={!!page.email && i === 0}
                  base={defaults.content[name]}
                  saved={page.content[name]}
                  value={form.content[name]}
                  onChange={setSection(name)}
                  onOpen={(path) => setFocus({ path })}
                  ctx={ctx}
                />
              ))}
            </div>
          ) : (
            <>
              <IndexingNotice indexing={data.indexing} />
              <SeoFields
                url={page.url}
                seo={form.seo}
                phrase={form.phrase}
                checks={checks}
                onPhrase={(phrase) => setForm((f) => ({ ...f, phrase }))}
                onOpen={openField}
                target={target}
                onArrive={onArrive}
                original={defaults.seo}
                defaultImage={data.fields.defaultOgImage}
                images={images}
                onImage={ctx.onImage}
                onChange={setSeo}
                error={error}
              />
            </>
          )}
        </div>
        <div className={`${view === 'preview' ? '' : 'hidden xl:block'}`}>
          <div className="sticky top-[4.5rem] h-[calc(100vh-9.5rem)] min-h-[24rem]">
            {/* An API that is still being updated sends no address yet */}
            {page.email && <EmailPreview pageKey={page.key} content={form.content} sections={page.sections} focus={focus} onSelect={onSelect} />}
            {page.previewUrl && <LivePreview url={page.previewUrl} pageKey={page.key} content={form.content} images={images} focus={focus} onSelect={onSelect} />}
          </div>
        </div>
      </div>

      {/* Buttons on the left: messages (toasts) appear bottom right */}
      <div className="sticky bottom-0 z-20 -mx-4 flex flex-wrap items-center gap-3 border-t border-gray-200 bg-white px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <Button variant="primary" onClick={save} disabled={!dirty || saving}>{saving ? 'Publishing…' : 'Publish changes'}</Button>
        {dirty && <Button variant="ghost" onClick={discard} disabled={saving}>Discard changes</Button>}
        <span className="text-body-sm text-gray-600" role="status">{dirty ? words.unsaved : 'Everything is published.'}</span>
      </div>

      <Modal isOpen={historyOpen} onClose={() => setHistoryOpen(false)} title="Earlier versions" size="md">
        <p className="text-body-sm text-gray-500">Every time someone publishes, that version is kept (the last 30). Open one to see it in the preview. {words.history}</p>
        <ul className="mt-4 max-h-96 divide-y divide-gray-100 overflow-y-auto">
          {[...history, { version: 0 }].map((h) => (
            <li key={h.version} className="flex items-center justify-between gap-4 py-2.5">
              <div className="min-w-0">
                <p className="text-body-sm font-medium text-gray-900">{h.version ? formatDateTime(h.createdAt) : words.originalVersion}</p>
                {h.adminName && <p className="truncate text-caption text-gray-500">{h.adminName}{h.version === page.version ? ` · ${words.live}` : ''}</p>}
              </div>
              <Button size="sm" onClick={() => loadVersion(h.version)}>Open</Button>
            </li>
          ))}
        </ul>
      </Modal>
    </div>
  );
}
