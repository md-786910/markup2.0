import React from 'react';
import { PLAN_LABELS } from '../../config/plans';
import { relativeDays } from '../../utils/formatters';

const TONES = {
  gray: 'bg-gray-100 text-gray-700',
  blue: 'bg-blue-50 text-blue-700',
  solid: 'bg-blue-600 text-white',
  dark: 'bg-gray-800 text-white',
  green: 'bg-emerald-50 text-emerald-700',
  amber: 'bg-amber-50 text-amber-800',
  red: 'bg-red-50 text-red-700',
};
const DOTS = { gray: 'bg-gray-400', blue: 'bg-blue-600', solid: 'bg-blue-600', dark: 'bg-gray-800', green: 'bg-emerald-500', amber: 'bg-amber-500', red: 'bg-red-500' };

// A tag (plan, role, on/off), or with `dot` a status: coloured dot and a word

export function Pill({ tone = 'gray', dot = false, children }) {
  if (dot) {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-gray-200 bg-white px-2 py-0.5 text-caption font-medium text-gray-700">
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOTS[tone]}`} />
        <span>{children}</span>
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-caption font-medium ${TONES[tone]}`}>
      {children}
    </span>
  );
}

const PLAN_TONES = { free: 'gray', trial: 'amber', starter: 'blue', pro: 'solid', enterprise: 'dark' };

export function PlanBadge({ plan }) {
  return <Pill tone={PLAN_TONES[plan] || 'gray'}>{PLAN_LABELS[plan] || plan}</Pill>;
}

// Lifecycle status computed by the API (lifecycleStatus in admin.controller.js)
const STATUS = {
  paying: ['green', 'Paying'],
  past_due: ['red', 'Payment due'],
  trial: ['blue', 'In trial'],
  trial_ending: ['amber', 'Trial ending'],
  free: ['gray', 'Free'],
  cancelling: ['amber', 'Cancelling'],
  locked: ['red', 'Locked'],
  deleting: ['red', 'Deletion scheduled'],
};

// Trials show the time left instead of repeating the plan name
export function StatusBadge({ status, trialEndsAt }) {
  const [tone, label] = STATUS[status] || ['gray', status];
  const trialing = (status === 'trial' || status === 'trial_ending') && trialEndsAt;
  return <Pill tone={tone} dot>{trialing ? `Ends ${relativeDays(trialEndsAt)}` : label}</Pill>;
}

export const STATUS_OPTIONS = Object.entries(STATUS).map(([value, [, label]]) => ({ value, label }));

const ROLE_TONES = { owner: 'dark', admin: 'blue', member: 'gray', guest: 'amber', superadmin: 'red' };

export function RoleBadge({ role }) {
  return <Pill tone={ROLE_TONES[role] || 'gray'}>{role ? role[0].toUpperCase() + role.slice(1) : '—'}</Pill>;
}

const INVOICE_TONES = { paid: 'green', pending: 'amber', failed: 'red', refunded: 'gray', void: 'gray' };

export function InvoiceStatusBadge({ status }) {
  return <Pill tone={INVOICE_TONES[status] || 'gray'}>{status ? status[0].toUpperCase() + status.slice(1) : '—'}</Pill>;
}

const HEALTH_TONES = { healthy: 'green', watch: 'amber', at_risk: 'red' };
const HEALTH_LABELS = { healthy: 'Healthy', watch: 'Watch', at_risk: 'At risk' };

export function HealthBadge({ health }) {
  if (!health) return <span className="text-gray-400">—</span>;
  const score = health.score != null ? health.score : 50;
  const band = health.band || 'watch';
  const tooltip = (health.reasons && health.reasons.length > 0)
    ? `${score}/100 · ${health.reasons.join(', ')}`
    : `${score}/100`;

  return (
    <span title={tooltip} className="cursor-help inline-block">
      <Pill tone={HEALTH_TONES[band] || 'gray'} dot>
        {score} · {HEALTH_LABELS[band] || band}
      </Pill>
    </span>
  );
}

export const HEALTH_OPTIONS = [
  { value: 'healthy', label: 'Healthy (70+)' },
  { value: 'watch', label: 'Watch (40–69)' },
  { value: 'at_risk', label: 'At risk (<40)' },
];
