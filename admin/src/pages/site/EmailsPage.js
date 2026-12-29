import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getEmailsApi } from '../../services/sitePageService';
import DataTable from '../../components/common/DataTable';
import { Button, Card, EmptyState, PageHeader } from '../../components/common/ui';
import { formatDateTime } from '../../utils/formatters';

const DESCRIPTIONS = {
  'Accounts and invitations': 'Sent when people join or sign in.',
  'Feedback on projects': 'Sent to the members of a project. Everyone can turn these off for themselves.',
  'Free trial': 'Sent to the owner of the workspace.',
  Payments: 'Sent to the owner of the workspace.',
  Support: 'Sent to customers who asked for help.',
  'To your own team': 'Customers never see these.',
  'Shared by several emails': 'Change these once and every email that uses them changes.',
};

export default function EmailsPage() {
  const navigate = useNavigate();
  const [emails, setEmails] = useState(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    getEmailsApi().then(({ data }) => setEmails(data.emails)).catch(() => setFailed(true));
  }, []);
  useEffect(() => { load(); }, [load]);

  const columns = [
    {
      key: 'name',
      label: 'Email',
      width: '34%',
      render: (e) => (
        <div>
          <Link to={`/emails/${e.key}`} onClick={(ev) => ev.stopPropagation()} className="font-medium text-gray-900 hover:text-blue-700">{e.name}</Link>
          <p className="text-caption text-gray-500">{e.when}</p>
        </div>
      ),
    },
    { key: 'subjects', label: 'Subject', render: (e) => e.subjects.map((s) => <span key={s} className="block">{s}</span>) },
    {
      key: 'updatedAt',
      label: 'Last published',
      width: '13rem',
      render: (e) => (e.updatedAt
        ? <span>{formatDateTime(e.updatedAt)}<span className="block text-caption text-gray-500">{e.updatedByName}{e.changed ? '' : ' · back to the original'}</span></span>
        : <span className="text-gray-400">Original texts</span>),
    },
    {
      key: 'edit',
      label: '',
      width: '5rem',
      align: 'right',
      render: (e) => <Link to={`/emails/${e.key}`} aria-label={`Edit ${e.name}`} onClick={(ev) => ev.stopPropagation()} className="text-label text-blue-700 hover:underline">Edit</Link>,
    },
  ];
  const groups = emails ? [...new Set(emails.map((e) => e.group))] : [''];

  return (
    <div>
      <PageHeader title="Emails" description="Every email Kommently sends. Choose one, change its texts and see the result as you type. Emails change only when you publish." />
      {failed ? (
        <Card>
          <EmptyState
            title="Could not load the emails"
            description="The server did not answer as expected. Try again in a moment."
            action={<Button onClick={load}>Try again</Button>}
          />
        </Card>
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <Card key={group} title={group || 'Emails'} description={DESCRIPTIONS[group]} padded={false}>
              <DataTable
                columns={columns}
                loading={!emails}
                data={(emails || []).filter((e) => e.group === group).map((e) => ({ ...e, id: e.key }))}
                onRowClick={(e) => navigate(`/emails/${e.key}`)}
              />
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
