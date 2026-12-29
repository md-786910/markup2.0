import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getSitePagesApi } from '../../services/sitePageService';
import { IndexingNotice } from '../../components/site/SeoFields';
import { checkSeo } from '../../components/site/seoCheck';
import DataTable from '../../components/common/DataTable';
import { Button, Card, EmptyState, PageHeader } from '../../components/common/ui';
import { formatDateTime } from '../../utils/formatters';

const DESCRIPTIONS = {
  'Main pages': 'The pages most visitors see first.',
  'Product pages': 'One page for each thing Kommently does, in the Product menu.',
  'Comparison pages': 'How Kommently compares with other tools.',
  'Legal pages': 'Privacy policy, terms and cookie policy. Have a lawyer check changes to their meaning.',
  'Log in and sign up': 'The screens of the app where people log in, create an account or reset their password. They are not in Google.',
  'Shared by several pages': 'Change these once and every page that uses them changes.',
};
const NOTES = { site: 'The menu at the top and the footer of every page', 'compare-facts': 'The table all comparison pages use', 'app-login': 'The log in form', 'app-signup': 'The three steps to a new account', 'app-invite': 'What people see who were invited by email', 'app-forgot': 'Where people ask for a reset link', 'app-reset': 'Where the link in the email leads', 'app-panel': 'Picture and slogan next to all these forms' };

// How many points of the search check are open, per page
function withChecks(pages) {
  const texts = pages.filter((p) => p.seo).map((p) => ({ key: p.key, name: p.name, title: p.seo.title, description: p.seo.description, phrase: p.phrase }));
  return pages.map((p) => ({ ...p, seoTodo: p.seo ? checkSeo(p, texts.filter((t) => t.key !== p.key)).filter((c) => !c.ok).length : null }));
}

export default function SitePagesPage() {
  const navigate = useNavigate();
  const [pages, setPages] = useState(null);
  const [indexing, setIndexing] = useState(null);

  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    getSitePagesApi()
      .then(({ data }) => { setPages(withChecks(data.pages)); setIndexing(data.indexing); })
      .catch(() => setFailed(true));
  }, []);
  useEffect(() => { load(); }, [load]);

  const groups = pages ? [...new Set(pages.map((p) => p.group))] : [''];
  const columns = [
    {
      key: 'name',
      label: 'Page',
      width: '23%',
      render: (p) => (
        <div>
          <Link to={`/site-pages/${p.key}`} onClick={(e) => e.stopPropagation()} className="font-medium text-gray-900 hover:text-blue-700">{p.name}</Link>
          <p className="text-caption text-gray-500">{p.path || NOTES[p.key]}</p>
        </div>
      ),
    },
    { key: 'seoTitle', label: 'Title in Google', className: 'break-words', render: (p) => p.seo?.title || <span className="text-gray-400">{p.app ? 'Not in Google' : 'Not a page of its own'}</span> },
    {
      key: 'seoTodo',
      label: 'Search check',
      width: '8rem',
      render: (p) => (p.seoTodo === null ? null
        : p.seoTodo === 0 ? <span className="text-emerald-700">Ready for Google</span>
          : <Link to={`/site-pages/${p.key}?tab=seo`} onClick={(e) => e.stopPropagation()} className="whitespace-nowrap text-amber-700 hover:underline">{p.seoTodo} to improve</Link>),
    },
    {
      key: 'updatedAt',
      label: 'Last published',
      width: '11rem',
      render: (p) => (p.updatedAt
        ? <span>{formatDateTime(p.updatedAt)}<span className="block text-caption text-gray-500">{p.updatedByName}{p.changed ? '' : ' · back to the original'}</span></span>
        : <span className="text-gray-400">Original content</span>),
    },
    {
      key: 'url',
      label: '',
      width: '7rem',
      align: 'right',
      render: (p) => (
        <span className="flex justify-end gap-4 whitespace-nowrap text-label">
          {p.url && <a href={p.url} target="_blank" rel="noopener noreferrer" aria-label={`View ${p.name}`} onClick={(e) => e.stopPropagation()} className="text-gray-600 hover:text-gray-900 hover:underline">View</a>}
          <Link to={`/site-pages/${p.key}`} aria-label={`Edit ${p.name}`} onClick={(e) => e.stopPropagation()} className="text-blue-700 hover:underline">Edit</Link>
        </span>
      ),
    },
  ];

  return (
    <div>
      <PageHeader title="Landing pages" description="Choose a page or a log in screen, change its texts, images and buttons, and see the result as you type. Nothing changes on the website until you publish." />
      <IndexingNotice indexing={indexing} />
      {failed && (
        <Card>
          <EmptyState
            title="Could not load the landing pages"
            description="The server did not answer as expected. Try again in a moment."
            action={<Button onClick={load}>Try again</Button>}
          />
        </Card>
      )}
      {!failed && <div className="space-y-6">
        {groups.map((group) => (
          <Card key={group} title={group || 'Pages'} description={DESCRIPTIONS[group]} padded={false}>
            <DataTable
              columns={columns}
              loading={!pages}
              data={(pages || []).filter((p) => p.group === group).map((p) => ({ ...p, id: p.key }))}
              onRowClick={(p) => navigate(`/site-pages/${p.key}`)}
            />
          </Card>
        ))}
      </div>}
    </div>
  );
}
