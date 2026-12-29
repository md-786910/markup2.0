import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  deleteBlogPostApi, getBlogPostsApi, getBlogTermsApi, setBlogPostStatusApi,
} from '../../services/blogService';
import DataTable from '../../components/common/DataTable';
import Pagination from '../../components/common/Pagination';
import SearchInput from '../../components/common/SearchInput';
import FilterDropdown from '../../components/common/FilterDropdown';
import { Button, Card, FilterBar, PageHeader, Tabs } from '../../components/common/ui';
import BlogStatus, { BLOG_STATUSES } from '../../components/blog/BlogStatus';
import { formatDateTime, timeAgo } from '../../utils/formatters';
import { confirmDialog } from '../../utils/confirm';
import { toast, toastError } from '../../utils/toast';

const PAGE_SIZE = 20;

// Actions offered for a post in each status
const ACTIONS = {
  draft: [['published', 'Publish now']],
  scheduled: [['published', 'Publish now'], ['draft', 'Unpublish']],
  published: [['draft', 'Unpublish']],
  archived: [['draft', 'Restore as draft']],
};

function RowActions({ post, onDone }) {
  const [busy, setBusy] = useState(false);
  const run = async (fn) => {
    setBusy(true);
    try { await fn(); onDone(); } catch (err) { toastError(err, 'That did not work. Please try again.'); }
    setBusy(false);
  };
  const setStatus = (status, label) => run(async () => {
    if (status === 'draft' && ['published', 'scheduled'].includes(post.status)) {
      const ok = await confirmDialog({ title: 'Unpublish this post?', message: `"${post.title}" will be taken off the website and kept as a draft.`, confirmLabel: 'Unpublish' });
      if (!ok) return;
    }
    await setBlogPostStatusApi(post._id, status);
    toast.success(`${label}: done.`);
  });
  const archive = () => run(async () => {
    const ok = await confirmDialog({ title: 'Archive this post?', message: `"${post.title}" will be taken off the website. You can restore it later.`, confirmLabel: 'Archive' });
    if (!ok) return;
    await setBlogPostStatusApi(post._id, 'archived');
    toast.success('Post archived.');
  });
  const remove = () => run(async () => {
    const ok = await confirmDialog({ title: 'Delete this post?', message: `"${post.title}" will be deleted for good. This can't be undone.`, confirmLabel: 'Delete post', danger: true });
    if (!ok) return;
    await deleteBlogPostApi(post._id);
    toast.success('Post deleted.');
  });

  return (
    <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
      {(ACTIONS[post.status] || []).map(([status, label]) => (
        <Button key={status} size="sm" variant="ghost" disabled={busy} onClick={() => setStatus(status, label)}>{label}</Button>
      ))}
      {post.status !== 'archived' && <Button size="sm" variant="ghost" disabled={busy} onClick={archive}>Archive</Button>}
      <Button size="sm" variant="ghost" disabled={busy} onClick={remove} className="text-red-600 hover:bg-red-50 hover:text-red-700">Delete</Button>
    </div>
  );
}

export default function BlogPostsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || '';
  const q = params.get('q') || '';
  const category = params.get('category') || '';
  const author = params.get('author') || '';
  const sort = params.get('sort') || 'updated';
  const page = Math.max(1, parseInt(params.get('page'), 10) || 1);

  const [data, setData] = useState(null);
  const [categories, setCategories] = useState([]);
  const [authors, setAuthors] = useState([]);
  const [reload, setReload] = useState(0);

  const set = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: true });
  };

  useEffect(() => {
    getBlogTermsApi('categories').then(({ data: d }) => setCategories(d.items)).catch(() => {});
    getBlogTermsApi('authors').then(({ data: d }) => setAuthors(d.items)).catch(() => {});
  }, []);

  const load = useCallback(() => {
    setData(null);
    getBlogPostsApi({ status: status || undefined, q: q || undefined, category: category || undefined, author: author || undefined, sort, page, limit: PAGE_SIZE })
      .then(({ data: d }) => setData(d))
      .catch((err) => { toastError(err, 'Could not load the posts.'); setData({ posts: [], total: 0, totalPages: 1, failed: true }); });
  }, [status, q, category, author, sort, page]);

  useEffect(() => { load(); }, [load, reload]);

  const filtered = q || category || author;

  return (
    <div>
      <PageHeader
        title="Posts"
        description="Write, schedule and publish blog posts."
        actions={<Button variant="primary" onClick={() => navigate('/blog/posts/new')}>New post</Button>}
      />
      <Tabs
        active={status}
        onChange={(id) => set('status', id)}
        tabs={[{ id: '', label: 'All' }, ...BLOG_STATUSES.map(([id, label]) => ({ id, label }))]}
      />
      <Card padded={false}>
        <FilterBar>
          <div className="w-full sm:mr-auto sm:w-80"><SearchInput value={q} onChange={(v) => set('q', v)} placeholder="Search title or slug" /></div>
          <FilterDropdown label="Category" placeholder="All categories" value={category} onChange={(v) => set('category', v)}
            options={[{ value: 'none', label: 'No category' }, ...categories.map((c) => ({ value: c._id, label: c.name }))]} />
          <FilterDropdown label="Author" placeholder="All authors" value={author} onChange={(v) => set('author', v)}
            options={[{ value: 'none', label: 'No author' }, ...authors.map((a) => ({ value: a._id, label: a.name }))]} />
          <FilterDropdown label="Sort" placeholder="Last updated" value={sort === 'updated' ? '' : sort} onChange={(v) => set('sort', v)}
            options={[{ value: 'published', label: 'Publication date' }, { value: 'created', label: 'Newest first' }, { value: 'title', label: 'Title A–Z' }]} />
        </FilterBar>
        <DataTable
          loading={!data}
          data={data?.posts || []}
          onRowClick={(row) => navigate(`/blog/posts/${row._id}`)}
          emptyMessage={data?.failed ? 'Could not load the posts' : filtered || status ? 'No posts match these filters' : 'No posts yet'}
          emptyDescription={data?.failed ? 'Reload the page to try again.' : filtered || status ? 'Clear the search or pick another filter.' : 'Write the first post with New post.'}
          columns={[
            {
              key: 'title',
              label: 'Post',
              render: (r) => (
                <div className="flex min-w-0 items-center gap-3">
                  {r.featuredImage?.url
                    ? <img src={r.featuredImage.url} alt="" className="h-11 w-[72px] shrink-0 rounded-md border border-gray-200 bg-gray-100 object-cover" />
                    : <span className="h-11 w-[72px] shrink-0 rounded-md border border-gray-200 bg-gray-100" />}
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900">{r.title}{r.featured && <span className="ml-2 text-caption font-normal text-blue-600">Featured</span>}</p>
                    <p className="break-all text-caption text-gray-500">/blog/{r.slug}</p>
                  </div>
                </div>
              ),
            },
            { key: 'status', label: 'Status', render: (r) => <BlogStatus status={r.status} /> },
            { key: 'category', label: 'Category', className: '2xl:whitespace-nowrap', render: (r) => r.category?.name || <span className="text-gray-400">—</span> },
            { key: 'author', label: 'Author', className: '2xl:whitespace-nowrap', render: (r) => r.author?.name || <span className="text-gray-400">—</span> },
            {
              key: 'publishedAt',
              label: 'Date',
              className: '2xl:whitespace-nowrap',
              render: (r) => (r.status === 'scheduled' ? `Goes live ${formatDateTime(r.publishedAt)}`
                : r.status === 'published' ? formatDateTime(r.publishedAt) : `Updated ${timeAgo(r.updatedAt)}`),
            },
            { key: 'actions', label: '', align: 'right', render: (r) => <RowActions post={r} onDone={() => setReload((n) => n + 1)} /> },
          ]}
        />
        <Pagination page={page} totalPages={data?.totalPages} total={data?.total} pageSize={PAGE_SIZE} onPageChange={(p) => set('page', String(p))} />
      </Card>
    </div>
  );
}
