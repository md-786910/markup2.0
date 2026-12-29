import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getStatsApi } from '../services/adminService';
import StatCard from '../components/common/StatCard';
import { Avatar, Card, PageHeader, StatGroup } from '../components/common/ui';
import { Pill, PlanBadge } from '../components/common/StatusBadge';
import LoadingSpinner from '../components/common/LoadingSpinner';
import { formatMoney, formatUsd, relativeDays, timeAgo } from '../utils/formatters';
import { PLAN_LABELS } from '../config/plans';
import { actorName, describeAction } from '../utils/actions';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// The last six calendar months, filled with zero where nobody signed up
function lastSixMonths(rows) {
  const byMonth = Object.fromEntries((rows || []).map((r) => [r._id, r.count]));
  // UTC months, like the server's grouping
  const now = new Date();
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    return { key, label: MONTHS[d.getUTCMonth()], count: byMonth[key] || 0 };
  });
}

function SignupChart({ rows }) {
  const months = lastSixMonths(rows);
  const max = Math.max(1, ...months.map((m) => m.count));
  return (
    <div className="flex min-h-[9rem] flex-1 gap-2">
      {months.map((m) => (
        <div key={m.key} className="flex min-w-0 flex-1 flex-col items-center gap-2">
          <div className="relative w-full flex-1 border-b border-gray-200">
            <div className="absolute inset-0 flex flex-col items-center justify-end">
              <span className="mb-1 text-caption font-medium tabular-nums text-gray-900">{m.count}</span>
              <div
                className={`w-full max-w-[32px] shrink-0 rounded-t ${m.count ? 'bg-blue-600' : 'bg-gray-200'}`}
                style={{ height: `${Math.max(2, (m.count / max) * 80)}%` }}
                title={`${m.count} signups`}
              />
            </div>
          </div>
          <span className="text-caption text-gray-500">{m.label}</span>
        </div>
      ))}
    </div>
  );
}

const PLAN_ORDER = ['trial', 'free', 'starter', 'pro', 'enterprise'];
const PLAN_BAR = { free: 'bg-gray-300', trial: 'bg-amber-400', starter: 'bg-blue-300', pro: 'bg-blue-600', enterprise: 'bg-gray-900' };

function PlanMix({ breakdown, total }) {
  return (
    <div>
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-gray-100">
        {PLAN_ORDER.map((p) => breakdown[p] ? (
          <div key={p} className={PLAN_BAR[p]} style={{ width: `${(breakdown[p] / Math.max(total, 1)) * 100}%` }} />
        ) : null)}
      </div>
      <ul className="mt-4 divide-y divide-gray-100">
        {PLAN_ORDER.map((p) => (
          <li key={p} className="flex items-center justify-between py-2 text-body-sm last:pb-0">
            <Link to={`/organizations?plan=${p}`} className="flex items-center gap-2 text-gray-600 hover:text-gray-900">
              <span className={`h-2 w-2 rounded-full ${PLAN_BAR[p]}`} />
              {PLAN_LABELS[p]}
            </Link>
            <span className="font-medium tabular-nums text-gray-900">{breakdown[p] || 0}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AttentionRow({ to, title, detail, badge }) {
  const body = (
    <>
      <span className="min-w-0">
        <span className="block truncate text-body-sm font-medium text-gray-900">{title}</span>
        <span className="block truncate text-caption text-gray-500">{detail}</span>
      </span>
      {badge}
    </>
  );
  // No link when the organization was deleted (its invoices are kept)
  if (!to) return <div className="flex items-center justify-between gap-4 px-5 py-3">{body}</div>;
  return <Link to={to} className="flex items-center justify-between gap-4 px-5 py-3 transition-colors hover:bg-gray-50">{body}</Link>;
}

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getStatsApi()
      .then(({ data }) => setData(data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex justify-center py-20"><LoadingSpinner /></div>;
  if (!data) return <p className="py-10 text-center text-gray-500">Could not load the overview.</p>;

  const { kpis, attention } = data;
  const unpaid = kpis.unpaidInvoices || [];
  const unpaidCount = unpaid.reduce((n, u) => n + u.count, 0);
  const overdueTickets = attention.overdueTickets || [];
  const atRisk = attention.atRiskOrgs || [];
  // Support agents don't see billing (the server leaves those numbers out)
  const showBilling = !data.billingHidden;
  const attentionCount = (attention.trialsEnding?.length || 0) + (attention.overdueInvoices?.length || 0) + (attention.lockedOrgs?.length || 0) + overdueTickets.length + atRisk.length;

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Overview"
        description={new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
      />

      <StatGroup className="grid-cols-2 lg:grid-cols-4">
        {showBilling ? (
          <StatCard label="Monthly revenue" value={formatUsd(kpis.mrr)} hint={`${kpis.payingOrgs} paying ${kpis.payingOrgs === 1 ? 'organization' : 'organizations'}`} to="/organizations?status=paying" />
        ) : (
          <StatCard label="Paying organizations" value={kpis.payingOrgs} hint={`of ${kpis.totalOrgs} organizations`} to="/organizations?status=paying" />
        )}
        <StatCard
          label="Active trials"
          value={kpis.activeTrials}
          hint={kpis.trialsEnding7d ? `${kpis.trialsEnding7d} ending in 7 days` : 'None ending this week'}
          tone={kpis.trialsEnding7d ? 'warn' : 'default'}
          to="/organizations?status=trial"
        />
        <StatCard
          label="Active organizations"
          value={kpis.activeOrgs7d}
          hint={`of ${kpis.totalOrgs} · used the app in the last 7 days`}
          to="/organizations"
        />
        {showBilling ? (
          <StatCard
            label="Unpaid invoices"
            value={unpaidCount}
            hint={unpaidCount ? unpaid.map((u) => formatMoney(u.amount, u.currency)).join(' + ') : 'All invoices are paid'}
            tone={unpaidCount ? 'bad' : 'good'}
            to="/organizations?status=unpaid"
          />
        ) : (
          <StatCard
            label="Locked organizations"
            value={kpis.lockedOrgs ?? 0}
            hint={kpis.lockedOrgs ? 'Members can only read' : 'None locked'}
            tone={kpis.lockedOrgs ? 'bad' : 'default'}
            to="/organizations?status=locked"
          />
        )}
        <StatCard label="New organizations" value={kpis.newOrgs30d} hint="Last 30 days" />
        <StatCard label="People" value={kpis.totalUsers} hint={`${kpis.activeUsers} active in the last 7 days`} to="/users" />
        <StatCard label="Projects" value={kpis.totalProjects} to="/projects" />
        <StatCard
          label="Open support requests"
          value={kpis.openTickets ?? 0}
          hint={kpis.overdueTickets ? `${kpis.overdueTickets} past the reply target` : 'All within the reply target'}
          tone={kpis.overdueTickets ? 'bad' : 'default'}
          to="/support"
        />
      </StatGroup>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card
          className="lg:col-span-2"
          title="Needs attention"
          description={attentionCount ? (showBilling ? 'Late replies, overdue invoices, trials ending soon and locked accounts' : 'Late replies, trials ending soon and locked accounts') : undefined}
          padded={false}
        >
          {attentionCount === 0 ? (
            <p className="px-5 py-8 text-center text-body-sm text-gray-500">Nothing needs attention right now.</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {atRisk.map((org) => (
                <AttentionRow
                  key={org._id}
                  to={`/organizations/${org._id}`}
                  title={org.name}
                  detail={`Health score ${org.health?.score != null ? org.health.score : 0}/100 · ${org.health?.reasons?.[0] || 'At risk of churn'}`}
                  badge={<Pill tone="red" dot>At risk</Pill>}
                />
              ))}
              {(attention.overdueInvoices || []).map((inv) => (
                <AttentionRow
                  key={inv._id}
                  to={inv.organization?._id ? `/organizations/${inv.organization._id}?tab=billing` : null}
                  title={inv.organization?.name || 'Deleted organization'}
                  detail={`Invoice ${formatMoney(inv.amount, inv.currency)} was due ${relativeDays(inv.dueAt)}`}
                  badge={<Pill tone="red" dot>Overdue</Pill>}
                />
              ))}
              {attention.trialsEnding.map((org) => (
                <AttentionRow
                  key={org._id}
                  to={`/organizations/${org._id}`}
                  title={org.name}
                  detail={`Trial ends ${relativeDays(org.trialEndsAt)} · last active ${timeAgo(org.lastActiveAt)}`}
                  badge={<Pill tone="amber" dot>Trial ending</Pill>}
                />
              ))}
              {overdueTickets.map((tk) => (
                <AttentionRow
                  key={tk._id}
                  to={`/support/${tk._id}`}
                  title={`#${tk.number} ${tk.subject}`}
                  detail={`${tk.organization?.name || 'Organization'} · first reply was due ${relativeDays(tk.dueAt)}`}
                  badge={<Pill tone="red" dot>Reply overdue</Pill>}
                />
              ))}
              {attention.lockedOrgs.map((org) => (
                <AttentionRow
                  key={org._id}
                  to={`/organizations/${org._id}`}
                  title={org.name}
                  detail={org.lockedReason || 'Locked'}
                  badge={<Pill tone="red" dot>Locked</Pill>}
                />
              ))}
            </div>
          )}
        </Card>
        <Card title="Plan mix" className="lg:self-start" description={`${kpis.totalOrgs} organizations`}>
          <PlanMix breakdown={data.planBreakdown} total={kpis.totalOrgs} />
        </Card>
        <Card title="Signups" description="New people per month" className="flex flex-col lg:col-span-3 xl:col-span-1" bodyClassName="flex flex-1 flex-col">
          <SignupChart rows={data.monthlySignups} />
        </Card>
        <Card className="lg:col-span-3 xl:col-span-2" title="Recent signups" padded={false} actions={<Link to="/users" className="text-body-sm font-medium text-blue-600 hover:text-blue-700">View all</Link>}>
          {data.recentSignups.length === 0 ? (
            <p className="px-5 py-8 text-center text-body-sm text-gray-500">No signups yet.</p>
          ) : (
            <div className="grid gap-px border-b border-gray-100 bg-gray-100 sm:grid-cols-2">
              {data.recentSignups.map((u) => (
                <Link key={u._id} to={`/users/${u._id}`} className="flex min-w-0 items-center gap-3 bg-white px-5 py-2 hover:bg-gray-50 sm:last:odd:col-span-2">
                  <Avatar name={u.name} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body-sm font-medium text-gray-900">{u.name}</span>
                    <span className="block truncate text-caption text-gray-500">{u.organization?.name || u.email}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="text-caption text-gray-400">{timeAgo(u.createdAt)}</span>
                    {u.organization?.plan && <PlanBadge plan={u.organization.plan} />}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>

      {showBilling && (
        <Card className="mt-6" title="Admin actions" padded={false} actions={<Link to="/audit" className="text-body-sm font-medium text-blue-600 hover:text-blue-700">View log</Link>}>
          {data.recentAdminActions.length === 0 ? (
            <p className="px-5 py-8 text-center text-body-sm text-gray-500">Plan changes, trial extensions, locks and refunds show up here.</p>
          ) : (
            <div className="grid gap-px bg-gray-100 lg:grid-cols-2">
              {data.recentAdminActions.map((a) => (
                <div key={a._id} className="bg-white px-5 py-3">
                  <p className="text-body-sm text-gray-700">
                    <span className="font-medium text-gray-900">{actorName(a, 'Admin')}</span> {describeAction(a)}
                    {a.organization && (
                      <> · <Link to={`/organizations/${a.organization._id}`} className="font-medium text-gray-900 hover:text-blue-700">{a.organization.name}</Link></>
                    )}
                  </p>
                  <p className="mt-0.5 text-caption text-gray-400">{timeAgo(a.createdAt)}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {data.activationFunnel && data.activationFunnel.steps && (
        <div className="mt-6">
          <Card
            title="Signup-to-activation funnel"
            description="30-day cohort progression from workspace signup through first project, pin, team invite, guest link, and paid plan"
          >
            <ol className="grid grid-cols-2 gap-x-4 gap-y-6 pt-2 sm:grid-cols-3 lg:grid-cols-6">
              {data.activationFunnel.steps.map((step, idx) => (
                <li key={step.key} className="min-w-0">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
                    <div
                      className="h-full rounded-full bg-blue-600"
                      style={{ width: `${Math.min(100, Math.max(0, step.conversionRate))}%` }}
                    />
                  </div>
                  <p className="mt-3 text-caption text-gray-500">
                    Step {idx + 1}
                  </p>
                  <p className="mt-0.5 truncate text-body-sm font-medium text-gray-900" title={step.label}>
                    {step.label}
                  </p>
                  <p className="mt-2 text-h4 font-semibold tabular-nums text-gray-900">
                    {step.count}
                  </p>
                  <p className="mt-0.5 text-caption text-gray-500">
                    <span className="font-medium text-gray-900">{step.conversionRate}%</span>
                    <span className="ml-1">conversion</span>
                  </p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      )}
    </div>
  );
}
