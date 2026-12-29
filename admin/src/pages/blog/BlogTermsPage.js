import React, { useCallback, useEffect, useState } from 'react';
import {
  createBlogTermApi, deleteBlogTermApi, getBlogTermsApi, updateBlogTermApi,
} from '../../services/blogService';
import DataTable from '../../components/common/DataTable';
import Modal from '../../components/common/Modal';
import { Avatar, Button, Card, Field, PageHeader, inputClass } from '../../components/common/ui';
import { ImageField } from '../../components/blog/MediaPicker';
import { confirmDialog } from '../../utils/confirm';
import { toast, toastError } from '../../utils/toast';
import { slugify } from '../../utils/slug';

const textarea = `${inputClass} h-auto py-2 leading-normal`;

// Categories, tags and authors share one page; each kind lists its own fields
const KINDS = {
  categories: {
    title: 'Categories',
    one: 'category',
    description: 'Each post can have one category. Categories have their own page on the blog.',
    publicPath: '/blog/category/',
    nameMax: 80,
    empty: { name: '', slug: '', description: '', image: null, seoTitle: '', seoDescription: '' },
    fromItem: (i) => ({ name: i.name, slug: i.slug, description: i.description || '', image: i.image ? { path: i.image, url: i.imageUrl } : null, seoTitle: i.seoTitle || '', seoDescription: i.seoDescription || '' }),
    toBody: (f) => ({ ...f, image: f.image?.path || null }),
  },
  tags: {
    title: 'Tags',
    one: 'tag',
    description: 'Posts can have several tags. Each tag has its own page on the blog.',
    publicPath: '/blog/tag/',
    nameMax: 60,
    empty: { name: '', slug: '', description: '' },
    fromItem: (i) => ({ name: i.name, slug: i.slug, description: i.description || '' }),
    toBody: (f) => f,
  },
  authors: {
    title: 'Authors',
    one: 'author',
    description: 'The byline shown on posts. Authors don’t need an admin account.',
    nameMax: 80,
    empty: { name: '', slug: '', role: '', bio: '', photo: null },
    fromItem: (i) => ({ name: i.name, slug: i.slug, role: i.role || '', bio: i.bio || '', photo: i.photo ? { path: i.photo, url: i.photoUrl } : null }),
    toBody: (f) => ({ ...f, photo: f.photo?.path || null }),
  },
};

function TermForm({ kind, cfg, form, setForm }) {
  const set = (patch) => setForm({ ...form, ...patch });
  return (
    <div className="space-y-4">
      <Field label="Name">
        <input className={inputClass} value={form.name} maxLength={cfg.nameMax} autoFocus onChange={(e) => set({ name: e.target.value })} />
      </Field>
      <Field label="Slug" hint={cfg.publicPath ? `${cfg.publicPath}${form.slug || slugify(form.name) || '…'}` : 'Empty: made from the name.'}>
        <input className={inputClass} value={form.slug} maxLength={cfg.nameMax} placeholder={slugify(form.name)}
          onChange={(e) => set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} />
      </Field>
      {kind === 'authors' && (
        <>
          <Field label="Role"><input className={inputClass} value={form.role} maxLength={80} placeholder="e.g. Product designer" onChange={(e) => set({ role: e.target.value })} /></Field>
          <Field label="Bio"><textarea className={textarea} rows={3} value={form.bio} maxLength={600} onChange={(e) => set({ bio: e.target.value })} /></Field>
          <ImageField label="Photo" value={form.photo} onChange={(item) => set({ photo: item ? { path: item.path, url: item.url } : null })} />
        </>
      )}
      {kind !== 'authors' && (
        <Field label={kind === 'tags' ? 'Description (optional)' : 'Description'}>
          <textarea className={textarea} rows={2} value={form.description} maxLength={kind === 'tags' ? 300 : 500} onChange={(e) => set({ description: e.target.value })} />
        </Field>
      )}
      {kind === 'categories' && (
        <>
          <ImageField label="Image (optional)" value={form.image} onChange={(item) => set({ image: item ? { path: item.path, url: item.url } : null })} />
          <Field label="SEO title" hint="Empty: the name followed by Kommently Blog.">
            <input className={inputClass} value={form.seoTitle} maxLength={70} onChange={(e) => set({ seoTitle: e.target.value })} />
          </Field>
          <Field label="SEO description" hint="Empty: the description.">
            <textarea className={textarea} rows={2} value={form.seoDescription} maxLength={170} onChange={(e) => set({ seoDescription: e.target.value })} />
          </Field>
        </>
      )}
    </div>
  );
}

export default function BlogTermsPage({ kind }) {
  const cfg = KINDS[kind];
  const [items, setItems] = useState(null);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(null); // { id?, form }
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    getBlogTermsApi(kind)
      .then(({ data }) => setItems(data.items))
      .catch((err) => { toastError(err, `Could not load the ${cfg.title.toLowerCase()}.`); setFailed(true); setItems([]); });
  }, [kind, cfg.title]);

  useEffect(() => { setItems(null); load(); }, [load]);

  const save = async () => {
    if (!editing.form.name.trim()) { toast.error('Add a name.'); return; }
    setSaving(true);
    try {
      const body = cfg.toBody(editing.form);
      if (editing.id) await updateBlogTermApi(kind, editing.id, body);
      else await createBlogTermApi(kind, body);
      toast.success(editing.id ? 'Saved.' : `${cfg.one[0].toUpperCase()}${cfg.one.slice(1)} added.`);
      setEditing(null);
      load();
    } catch (err) {
      toastError(err, 'Could not save.');
    }
    setSaving(false);
  };

  const remove = async (item) => {
    const used = item.postCount;
    const ok = await confirmDialog({
      title: `Delete the ${cfg.one} "${item.name}"?`,
      message: used
        ? `${used} post${used === 1 ? ' uses' : 's use'} it. It will be removed from ${used === 1 ? 'that post' : 'those posts'}; the posts themselves stay.`
        : 'This can’t be undone.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteBlogTermApi(kind, item._id, used > 0);
      toast.success('Deleted.');
      load();
    } catch (err) {
      toastError(err, 'Could not delete.');
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Name',
      render: (r) => (
        <div className="flex min-w-0 items-center gap-3">
          {kind === 'authors' && (r.photoUrl ? <img src={r.photoUrl} alt="" className="h-8 w-8 rounded-full object-cover" /> : <Avatar name={r.name} size="sm" />)}
          {kind === 'categories' && r.imageUrl && <img src={r.imageUrl} alt="" className="h-8 w-12 rounded object-cover" />}
          <div className="min-w-0">
            <p className="truncate font-medium text-gray-900">{r.name}</p>
            <p className="truncate text-caption text-gray-500">{kind === 'authors' ? (r.role || r.slug) : `${cfg.publicPath}${r.slug}`}</p>
          </div>
        </div>
      ),
    },
    ...(kind !== 'authors' ? [{ key: 'description', label: 'Description', render: (r) => <span className="text-gray-500 sm:line-clamp-1">{r.description || '—'}</span> }] : []),
    { key: 'postCount', label: 'Posts', align: 'right' },
    {
      key: 'actions',
      label: '',
      align: 'right',
      render: (r) => (
        <div className="-mr-3 flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="ghost" onClick={() => setEditing({ id: r._id, form: cfg.fromItem(r) })}>Edit</Button>
          <Button size="sm" variant="ghost" className="text-red-600 hover:bg-red-50 hover:text-red-700" onClick={() => remove(r)}>Delete</Button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title={cfg.title}
        description={cfg.description}
        actions={<Button variant="primary" onClick={() => setEditing({ form: { ...cfg.empty } })}>Add {cfg.one}</Button>}
      />
      <Card padded={false}>
        <DataTable
          loading={!items}
          data={items || []}
          columns={columns}
          onRowClick={(r) => setEditing({ id: r._id, form: cfg.fromItem(r) })}
          emptyMessage={failed ? `Could not load the ${cfg.title.toLowerCase()}` : `No ${cfg.title.toLowerCase()} yet`}
          emptyDescription={failed ? 'Reload the page to try again.' : `Add the first ${cfg.one}.`}
        />
      </Card>
      <Modal isOpen={!!editing} onClose={() => setEditing(null)} title={editing?.id ? `Edit ${cfg.one}` : `Add ${cfg.one}`} size="2xl">
        {editing && (
          <div className="space-y-5">
            <TermForm kind={kind} cfg={cfg} form={editing.form} setForm={(form) => setEditing({ ...editing, form })} />
            <div className="flex justify-end gap-2">
              <Button onClick={() => setEditing(null)}>Cancel</Button>
              <Button variant="primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
