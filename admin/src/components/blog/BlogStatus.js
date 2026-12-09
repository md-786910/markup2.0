import React from 'react';
import { Pill } from '../common/StatusBadge';

export const BLOG_STATUSES = [
  ['draft', 'Draft', 'gray'],
  ['scheduled', 'Scheduled', 'blue'],
  ['published', 'Published', 'green'],
  ['archived', 'Archived', 'amber'],
];

export default function BlogStatus({ status }) {
  const [, label, tone] = BLOG_STATUSES.find(([s]) => s === status) || [status, status, 'gray'];
  return <Pill tone={tone} dot>{label}</Pill>;
}

