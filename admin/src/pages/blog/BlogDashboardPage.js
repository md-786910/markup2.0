import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getBlogStatsApi } from '../../services/blogService';
import StatCard from '../../components/common/StatCard';
import DataTable from '../../components/common/DataTable';
import { Button, Card, PageHeader } from '../../components/common/ui';
import BlogStatus from '../../components/blog/BlogStatus';
import { timeAgo } from '../../utils/formatters';
import { toastError } from '../../utils/toast';

export default function BlogDashboardPage() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    getBlogStatsApi()
      .then(({ data: d }) => setData(d))
      .catch((err) => { toastError(err, 'Could not load the blog overview.'); setFailed(true); });
  }, []);

  const c = data?.counts;
  const stat = (label, value, to) => <StatCard label={label} value={c ? value : '–'} to={to} />;

  return (
    <div>
      <PageHeader
        title="Blog"
        description="Posts on the website's blog. Only published posts are public."
        actions={<Button variant="primary" onClick={() => navigate('/blog/posts/new')}>New post</Button>}
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        {stat('All posts', c?.total, '/blog/posts')}
        {stat('Published', c?.published, '/blog/posts?status=published')}
        {stat('Drafts', c?.draft, '/blog/posts?status=draft')}
        {stat('Scheduled', c?.scheduled, '/blog/posts?status=scheduled')}
        {stat('Archived', c?.archived, '/blog/posts?status=archived')}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <Card title="Recently updated" padded={false} actions={<Link to="/blog/posts" className="text-body-sm font-medium text-blue-600 hover:text-blue-700">All posts</Link>}>
          {failed ? (
            <p className="px-5 py-10 text-center text-body-sm text-gray-500">Could not load the posts.</p>
          ) : (
            <DataTable
              loading={!data}
              data={data?.recent || []}
              onRowClick={(row) => navigate(`/blog/posts/${row._id}`)}
              emptyMessage="No posts yet"
              emptyDescription="Write the first post with New post."
              columns={[
                { key: 'title', label: 'Title', render: (r) => <span className="font-medium text-gray-900">{r.title}</span> },
                { key: 'status', label: 'Status', render: (r) => <BlogStatus status={r.status} /> },
                { key: 'updatedAt', label: 'Updated', render: (r) => `${timeAgo(r.updatedAt)}${r.updatedBy?.name ? ` by ${r.updatedBy.name}` : ''}` },
              ]}
            />
          )}
        </Card>
        <Card title="Library">
          <ul className="space-y-2 text-body-sm">
            {[
              ['Categories', c?.categories, '/blog/categories'],
              ['Tags', c?.tags, '/blog/tags'],
              ['Authors', c?.authors, '/blog/authors'],
              ['Images', c?.media, '/blog/media'],
            ].map(([label, n, to]) => (
              <li key={label}>
                <Link to={to} className="flex items-center justify-between rounded-lg px-2 py-1.5 text-gray-700 hover:bg-gray-50">
                  <span>{label}</span>
                  <span className="tabular-nums text-gray-500">{n ?? '–'}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
