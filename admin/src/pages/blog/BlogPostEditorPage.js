import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  createBlogPostApi, createBlogTermApi, deleteBlogPostApi, getBlogPostApi, getBlogTermsApi,
  setBlogPostStatusApi, updateBlogPostApi,
} from '../../services/blogService';
import BlogEditor from '../../components/blog/BlogEditor';
import BlogPreview from '../../components/blog/BlogPreview';
import { ImageField } from '../../components/blog/MediaPicker';
import BlogStatus from '../../components/blog/BlogStatus';
import DateTimePicker from '../../components/blog/DateTimePicker';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { Button, Card, Field, PageHeader, Toggle, inputClass } from '../../components/common/ui';
import { confirmDialog } from '../../utils/confirm';
import { toast, toastError } from '../../utils/toast';
import { formatDateTime } from '../../utils/formatters';
import { SLUG_RE, slugify } from '../../utils/slug';
import Select from '../../components/common/Select';


// "YYYY-MM-DDTHH:mm" in local time for a datetime-local input
const toLocalInput = (date) => {
  if (!date) return '';
  const d = new Date(date);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

const textarea = `${inputClass} h-auto py-2 leading-normal`;

function Counter({ value, max, ideal }) {
  const n = value.length;
  const tone = n > max ? 'text-red-600' : ideal && n > 0 && (n < ideal[0] || n > ideal[1]) ? 'text-amber-600' : 'text-gray-400';
  return <span className={`text-caption tabular-nums ${tone}`}>{n}/{max}</span>;
}

const emptyForm = {
  title: '', slug: '', excerpt: '', featuredImage: null, category: '', tags: [], author: '',
  publishedAt: '', featured: false, showShare: true,
  seo: { metaTitle: '', metaDescription: '', focusKeyword: '', secondaryKeywords: '', canonicalUrl: '', ogTitle: '', ogDescription: '', ogImage: null, index: true, follow: true },
};

function formFromPost(p) {
  return {
    title: p.title,
    slug: p.slug,
    excerpt: p.excerpt || '',
    featuredImage: p.featuredImage?.path ? { path: p.featuredImage.path, url: p.featuredImage.url, alt: p.featuredImage.alt || '' } : null,
    category: p.category?._id || '',
    tags: (p.tags || []).map((t) => t._id),
    author: p.author?._id || '',
    publishedAt: toLocalInput(p.publishedAt),
    featured: !!p.featured,
    showShare: p.showShare !== false,
    seo: {
      metaTitle: p.seo?.metaTitle || '',
      metaDescription: p.seo?.metaDescription || '',
      focusKeyword: p.seo?.focusKeyword || '',
      secondaryKeywords: (p.seo?.secondaryKeywords || []).join(', '),
      canonicalUrl: p.seo?.canonicalUrl || '',
      ogTitle: p.seo?.ogTitle || '',
      ogDescription: p.seo?.ogDescription || '',
      ogImage: p.seo?.ogImage ? { path: p.seo.ogImage, url: p.seo.ogImageUrl } : null,
      index: p.seo?.index !== false,
      follow: p.seo?.follow !== false,
    },
  };
}

// Honest checks on what the author wrote; nothing is generated for them
function keywordChecks(form, html) {
  const kw = form.seo.focusKeyword.trim().toLowerCase();
  if (!kw) return [];
  const text = (html || '').replace(/<[^>]+>/g, ' ').toLowerCase();
  const title = (form.seo.metaTitle || form.title).toLowerCase();
  const desc = (form.seo.metaDescription || form.excerpt).toLowerCase();
  return [
    ['In the title', title.includes(kw)],
    ['In the description', desc.includes(kw)],
    ['In the URL slug', form.slug.includes(slugify(kw))],
    ['In the post', text.includes(kw)],
  ];
}

export default function BlogPostEditorPage() {
  const { postId } = useParams();
  const isNew = !postId;
  const navigate = useNavigate();
  const editorRef = useRef(null);

  const [post, setPost] = useState(null); // saved state from the server
  const [form, setForm] = useState(isNew ? emptyForm : null);
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [terms, setTerms] = useState({ categories: [], tags: [], authors: [] });
  const [newTag, setNewTag] = useState('');
  const [preview, setPreview] = useState(null);
  const [warnings, setWarnings] = useState([]);
  const [contentHtml, setContentHtml] = useState('');

  useEffect(() => {
    Promise.all(['categories', 'tags', 'authors'].map((k) => getBlogTermsApi(k).then(({ data }) => [k, data.items])))
      .then((pairs) => setTerms(Object.fromEntries(pairs)))
      .catch((err) => toastError(err, 'Could not load categories, tags and authors.'));
  }, []);

  useEffect(() => {
    if (isNew) return;
    getBlogPostApi(postId)
      .then(({ data }) => {
        setPost(data.post);
        setForm(formFromPost(data.post));
        setContentHtml(data.post.content || '');
      })
      .catch((err) => { toastError(err, 'Could not load the post.'); setLoadFailed(true); });
  }, [postId, isNew]);

  // Leaving with unsaved changes asks first
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const update = (patch) => { setForm((f) => ({ ...f, ...patch })); setDirty(true); };
  const updateSeo = (patch) => { setForm((f) => ({ ...f, seo: { ...f.seo, ...patch } })); setDirty(true); };

  const setTitle = (title) => update(slugTouched ? { title } : { title, slug: slugify(title) });

  const checks = useMemo(() => (form ? keywordChecks(form, contentHtml) : []), [form, contentHtml]);

  if (loadFailed) {
    return (
      <div className="py-16 text-center">
        <p className="text-body-sm text-gray-500">Could not load this post. It may have been deleted.</p>
        <Button className="mt-4" onClick={() => navigate('/blog/posts')}>Back to posts</Button>
      </div>
    );
  }
  if (!form) return <div className="flex justify-center py-20"><LoadingSpinner /></div>;

  const status = post?.status || 'draft';
  const dateInFuture = form.publishedAt && new Date(form.publishedAt).getTime() > Date.now();

  const payload = (extra = {}) => ({
    title: form.title,
    slug: form.slug,
    excerpt: form.excerpt,
    content: editorRef.current?.getHtml() ?? contentHtml,
    featuredImage: { path: form.featuredImage?.path || null, alt: form.featuredImage?.alt || '' },
    category: form.category || null,
    tags: form.tags,
    author: form.author || null,
    featured: form.featured,
    showShare: form.showShare,
    publishedAt: form.publishedAt ? new Date(form.publishedAt).toISOString() : null,
    seo: { ...form.seo, ogImage: form.seo.ogImage?.path || null, secondaryKeywords: form.seo.secondaryKeywords.split(',').map((k) => k.trim()).filter(Boolean) },
    ...extra,
  });

  const validate = (publishing) => {
    if (!form.title.trim()) return 'Add a title.';
    if (form.slug && !SLUG_RE.test(form.slug)) return 'The URL slug can only use lowercase letters, numbers and single hyphens.';
    if (form.seo.canonicalUrl && !/^https?:\/\//i.test(form.seo.canonicalUrl)) return 'The canonical URL must start with https://';
    if (publishing && form.featuredImage && !form.featuredImage.alt.trim()) return 'Add alt text for the featured image.';
    return null;
  };

  // status: what to save as ('draft', 'published' = publish or schedule, or the current one)
  const save = async (nextStatus) => {
    const publishing = ['published', 'scheduled'].includes(nextStatus);
    const problem = validate(publishing);
    if (problem) { toast.error(problem); return; }
    setSaving(true);
    try {
      const body = payload({ status: nextStatus });
      const { data } = isNew
        ? await createBlogPostApi(body)
        : await updateBlogPostApi(post._id, { ...body, expectedUpdatedAt: post.updatedAt });
      setPost(data.post);
      setForm(formFromPost(data.post));
      setSlugTouched(true);
      setDirty(false);
      setWarnings(data.warnings || []);
      const s = data.post.status;
      toast.success(s === 'scheduled' ? `Scheduled for ${formatDateTime(data.post.publishedAt)}.`
        : s === 'published' ? (status === 'published' ? 'Post updated.' : 'Post published.') : 'Saved.');
      if (isNew) navigate(`/blog/posts/${data.post._id}`, { replace: true });
    } catch (err) {
      toastError(err, 'Could not save the post.');
    }
    setSaving(false);
  };

  const changeStatus = async (next, { title, message, confirmLabel, danger } = {}) => {
    if (dirty) { toast.error('Save your changes first.'); return; }
    if (title && !(await confirmDialog({ title, message, confirmLabel, danger }))) return;
    setSaving(true);
    try {
      const { data } = await setBlogPostStatusApi(post._id, next);
      setPost(data.post);
      setForm(formFromPost(data.post));
      toast.success(next === 'archived' ? 'Post archived.' : next === 'draft' ? 'The post is a draft now.' : 'Post published.');
    } catch (err) {
      toastError(err, 'Could not change the status.');
    }
    setSaving(false);
  };

  const remove = async () => {
    const ok = await confirmDialog({ title: 'Delete this post?', message: `"${post.title}" will be deleted for good. This can't be undone.`, confirmLabel: 'Delete post', danger: true });
    if (!ok) return;
    try {
      await deleteBlogPostApi(post._id);
      setDirty(false);
      toast.success('Post deleted.');
      navigate('/blog/posts');
    } catch (err) {
      toastError(err, 'Could not delete the post.');
    }
  };

  const addTag = async () => {
    const name = newTag.trim();
    if (!name) return;
    const existing = terms.tags.find((t) => t.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      if (!form.tags.includes(existing._id)) update({ tags: [...form.tags, existing._id] });
      setNewTag('');
      return;
    }
    try {
      const { data } = await createBlogTermApi('tags', { name });
      setTerms((t) => ({ ...t, tags: [...t.tags, data.item].sort((a, b) => a.name.localeCompare(b.name)) }));
      update({ tags: [...form.tags, data.item._id] });
      setNewTag('');
    } catch (err) {
      toastError(err, 'Could not add the tag.');
    }
  };

  const openPreview = () => {
    setPreview({
      title: form.title || 'Untitled post',
      excerpt: form.excerpt,
      content: editorRef.current?.getHtml() ?? contentHtml,
      image: form.featuredImage,
      category: terms.categories.find((c) => c._id === form.category)?.name,
      author: terms.authors.find((a) => a._id === form.author),
      tags: terms.tags.filter((t) => form.tags.includes(t._id)).map((t) => t.name),
      date: form.publishedAt ? new Date(form.publishedAt) : new Date(),
    });
  };

  const primaryLabel = dateInFuture ? 'Schedule' : status === 'published' ? 'Update' : 'Publish';
  const seoTitle = form.seo.metaTitle || form.title;
  const seoDesc = form.seo.metaDescription || form.excerpt;

  return (
    <div>
      <PageHeader
        back={{ to: '/blog/posts', label: 'Posts' }}
        title={isNew ? 'New post' : (post?.title || 'Edit post')}
        actions={(
          <>
            {post?.publicUrl && status === 'published' && (
              <a href={post.publicUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center rounded-lg px-3.5 text-label font-medium text-gray-600 hover:bg-gray-100">View on site</a>
            )}
            <Button onClick={openPreview}>Preview</Button>
            {status !== 'published' && (
              <Button onClick={() => save(status === 'archived' ? 'archived' : 'draft')} disabled={saving}>
                {status === 'scheduled' ? 'Save as draft' : status === 'archived' ? 'Save' : 'Save draft'}
              </Button>
            )}
            {status !== 'archived' && (
              <Button variant="primary" onClick={() => save('published')} disabled={saving}>{saving ? 'Saving…' : primaryLabel}</Button>
            )}
          </>
        )}
      >
        {post && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-body-sm text-gray-500">
            <BlogStatus status={status} />
            {status === 'scheduled' && <span>Goes live {formatDateTime(post.publishedAt)}</span>}
            {status === 'published' && <span>Published {formatDateTime(post.publishedAt)}</span>}
            {dirty && <span className="text-amber-700">Unsaved changes</span>}
          </div>
        )}
      </PageHeader>

      {warnings.length > 0 && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-body-sm text-amber-800">
          {warnings.map((w) => <p key={w}>{w}</p>)}
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <Card>
            <div className="space-y-4">
              <Field label="Title">
                <input className={`${inputClass} h-11 text-body-lg font-semibold`} value={form.title} maxLength={160} onChange={(e) => setTitle(e.target.value)} placeholder="Post title" />
              </Field>
              <Field label="URL slug" hint={`/blog/${form.slug || 'your-post'}${status === 'published' ? ' · Changing it breaks links to the old address.' : ''}`}>
                <input
                  className={inputClass}
                  value={form.slug}
                  maxLength={120}
                  onChange={(e) => { setSlugTouched(true); update({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') }); }}
                  onBlur={() => update({ slug: slugify(form.slug) || slugify(form.title) })}
                  placeholder="generated-from-the-title"
                />
              </Field>
              <Field label="Short description" hint="Shown on blog cards and used as the search description when no meta description is set.">
                <textarea className={textarea} rows={3} value={form.excerpt} maxLength={400} onChange={(e) => update({ excerpt: e.target.value })} />
              </Field>
            </div>
          </Card>
          <BlogEditor
            key={post?._id || 'new'}
            ref={editorRef}
            defaultValue={contentHtml}
            onChange={(source) => {
              if (source === 'user') setDirty(true);
              setContentHtml(editorRef.current?.getHtml() || '');
            }}
          />

          <Card title="Search and sharing" description="How the post appears in search results and when shared. Empty fields use the title, short description and featured image.">
            <div className="mb-5 rounded-lg bg-gray-50 p-4">
              <p className="truncate text-caption text-gray-500">kommently.app › blog › {form.slug || 'your-post'}</p>
              <p className="mt-0.5 truncate text-body-lg text-blue-700">{seoTitle || 'Post title'}</p>
              <p className="mt-0.5 line-clamp-2 text-body-sm text-gray-600">{seoDesc || 'Add a short description or a meta description.'}</p>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label={<span className="flex justify-between">Meta title <Counter value={form.seo.metaTitle} max={70} ideal={[30, 60]} /></span>}>
                <input className={inputClass} value={form.seo.metaTitle} maxLength={70} onChange={(e) => updateSeo({ metaTitle: e.target.value })} placeholder={form.title} />
              </Field>
              <Field label="Focus keyword" hint="The search phrase this post is for. Only used for the checks below.">
                <input className={inputClass} value={form.seo.focusKeyword} maxLength={80} onChange={(e) => updateSeo({ focusKeyword: e.target.value })} />
              </Field>
              <div className="md:col-span-2">
                <Field label="Secondary keywords" hint="Related phrases, separated by commas (up to 10). Added to the post's structured data.">
                  <input className={inputClass} value={form.seo.secondaryKeywords} maxLength={600} onChange={(e) => updateSeo({ secondaryKeywords: e.target.value })} />
                </Field>
              </div>
              <div className="md:col-span-2">
                <Field label={<span className="flex justify-between">Meta description <Counter value={form.seo.metaDescription} max={170} ideal={[70, 160]} /></span>}>
                  <textarea className={textarea} rows={2} value={form.seo.metaDescription} maxLength={170} onChange={(e) => updateSeo({ metaDescription: e.target.value })} placeholder={form.excerpt} />
                </Field>
              </div>
              {checks.length > 0 && (
                <ul className="flex flex-wrap gap-2 md:col-span-2">
                  {checks.map(([label, ok]) => (
                    <li key={label} className={`rounded-md px-2 py-1 text-caption font-medium ${ok ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}>
                      {ok ? '✓' : '–'} {label}
                    </li>
                  ))}
                </ul>
              )}
              <div className="md:col-span-2">
                <Field label="Canonical URL" hint="Only when this post was first published elsewhere. Leave empty to use the post's own address.">
                  <input className={inputClass} value={form.seo.canonicalUrl} maxLength={300} onChange={(e) => updateSeo({ canonicalUrl: e.target.value.trim() })} placeholder="https://" />
                </Field>
              </div>
              <Field label={<span className="flex justify-between">Open Graph title <Counter value={form.seo.ogTitle} max={100} /></span>}>
                <input className={inputClass} value={form.seo.ogTitle} maxLength={100} onChange={(e) => updateSeo({ ogTitle: e.target.value })} placeholder={seoTitle} />
              </Field>
              <Field label={<span className="flex justify-between">Open Graph description <Counter value={form.seo.ogDescription} max={200} /></span>}>
                <input className={inputClass} value={form.seo.ogDescription} maxLength={200} onChange={(e) => updateSeo({ ogDescription: e.target.value })} placeholder={seoDesc} />
              </Field>
              <ImageField label="Open Graph image" hint="Shown when the post is shared. 1200×630 works best. Defaults to the featured image."
                value={form.seo.ogImage} onChange={(item) => updateSeo({ ogImage: item ? { path: item.path, url: item.url } : null })} />
              <div className="space-y-4">
                <Toggle label="Let search engines index this post" checked={form.seo.index} onChange={(v) => updateSeo({ index: v })} hint="Off adds noindex and leaves it out of the sitemap." />
                <Toggle label="Let search engines follow its links" checked={form.seo.follow} onChange={(v) => updateSeo({ follow: v })} />
              </div>
            </div>
          </Card>
        </div>

        <aside className="min-w-0 space-y-6">
          <Card title="Publishing">
            <div className="space-y-4">
              <DateTimePicker label="Publication date" hint={dateInFuture ? 'In the future: the post goes live then.' : 'Empty: the moment you publish.'}
                value={form.publishedAt} onChange={(v) => update({ publishedAt: v })} />
              <Toggle label="Featured post" hint="Shown at the top of the blog." checked={form.featured} onChange={(v) => update({ featured: v })} />
              <Toggle label="Show share buttons" hint="LinkedIn, X, Facebook, Email and Copy link under the post." checked={form.showShare} onChange={(v) => update({ showShare: v })} />
              {post && (
                <div className="flex flex-wrap gap-2 border-t border-gray-100 pt-4">
                  {status === 'scheduled' && <Button size="sm" onClick={() => changeStatus('published', { title: 'Publish now?', message: 'The post goes live now instead of at its scheduled time.', confirmLabel: 'Publish now' })}>Publish now</Button>}
                  {['published', 'scheduled'].includes(status) && <Button size="sm" onClick={() => changeStatus('draft', { title: 'Unpublish this post?', message: 'It will be taken off the website and kept as a draft.', confirmLabel: 'Unpublish' })}>Unpublish</Button>}
                  {status === 'archived'
                    ? <Button size="sm" onClick={() => changeStatus('draft')}>Restore as draft</Button>
                    : <Button size="sm" onClick={() => changeStatus('archived', { title: 'Archive this post?', message: 'It will be taken off the website. You can restore it later.', confirmLabel: 'Archive' })}>Archive</Button>}
                  <Button size="sm" variant="danger-soft" onClick={remove}>Delete</Button>
                </div>
              )}
            </div>
          </Card>

          <Card title="Featured image">
            <div className="space-y-3">
              <ImageField label="Image" value={form.featuredImage} onChange={(item) => update({ featuredImage: item ? { path: item.path, url: item.url, alt: item.alt || form.featuredImage?.alt || '' } : null })} />
              {form.featuredImage && (
                <Field label="Alt text" hint="Describe the image. Needed to publish.">
                  <input className={inputClass} value={form.featuredImage.alt} maxLength={200} onChange={(e) => update({ featuredImage: { ...form.featuredImage, alt: e.target.value } })} />
                </Field>
              )}
            </div>
          </Card>

          <Card title="Organize">
            <div className="space-y-4">
              <Field label="Category">
                <Select value={form.category} onChange={(e) => update({ category: e.target.value })}>
                  <option value="">No category</option>
                  {terms.categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
                </Select>
              </Field>
              <Field label="Author">
                <Select value={form.author} onChange={(e) => update({ author: e.target.value })}>
                  <option value="">No author (shown as Kommently)</option>
                  {terms.authors.map((a) => <option key={a._id} value={a._id}>{a.name}</option>)}
                </Select>
              </Field>
              <div>
                <span className="mb-1.5 block text-label text-gray-700">Tags</span>
                <div className="flex flex-wrap gap-1.5">
                  {terms.tags.map((t) => {
                    const on = form.tags.includes(t._id);
                    return (
                      <button
                        key={t._id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => update({ tags: on ? form.tags.filter((id) => id !== t._id) : [...form.tags, t._id] })}
                        className={`rounded-md border px-2.5 py-1 text-caption font-medium transition-colors ${on ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}
                      >
                        {t.name}
                      </button>
                    );
                  })}
                  {terms.tags.length === 0 && <p className="text-caption text-gray-500">No tags yet.</p>}
                </div>
                <div className="mt-2 flex gap-2">
                  <input className={inputClass} value={newTag} maxLength={60} placeholder="New tag" onChange={(e) => setNewTag(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } }} />
                  <Button onClick={addTag} disabled={!newTag.trim()}>Add</Button>
                </div>
              </div>
            </div>
          </Card>
        </aside>
      </div>

      <BlogPreview post={preview} onClose={() => setPreview(null)} />
    </div>
  );
}
