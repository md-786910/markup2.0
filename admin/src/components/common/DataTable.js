import React from 'react';
import { EmptyState } from './ui';

// Columns: { key, label, render?(row), align?: 'right', className?, width? }
// `width` (any CSS width) keeps columns lined up across several tables. On
// phones every row is stacked: the first cell, then label and value. Tables with
// six or more columns do that on tablets too, with the values side by side, as
// soon as the space for the table is too narrow (index.css).
export default function DataTable({ columns, data, loading, onRowClick, emptyMessage = 'Nothing here yet', emptyDescription }) {
  if (loading) {
    return (
      <div className="divide-y divide-gray-100" aria-busy="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center gap-4 px-5 py-4">
            <div className="h-8 w-8 animate-pulse rounded-full bg-gray-100" />
            <div className="h-3 flex-1 animate-pulse rounded bg-gray-100" />
            <div className="h-3 w-24 animate-pulse rounded bg-gray-100" />
          </div>
        ))}
      </div>
    );
  }

  if (!data || data.length === 0) return <EmptyState title={emptyMessage} description={emptyDescription} />;

  const fixed = columns.some((col) => col.width);
  return (
    <div className="data-table-box overflow-x-auto">
      <table className={`data-table w-full ${columns.length >= 6 ? 'data-table-wide' : ''} ${fixed ? 'lg:table-fixed' : ''}`}>
        <thead>
          <tr className="border-b border-gray-200 bg-gray-50">
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                style={col.width ? { width: col.width } : undefined}
                className={`whitespace-nowrap px-2 py-2.5 text-caption font-medium text-gray-600 first:pl-5 last:pr-5 2xl:px-3 2xl:first:pl-5 2xl:last:pr-5 ${col.align === 'right' ? 'text-right' : 'text-left'}`}
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {data.map((row, idx) => (
            <tr
              key={row._id || row.id || idx}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={onRowClick ? 'cursor-pointer transition-colors hover:bg-gray-50' : ''}
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  data-label={col.label || undefined}
                  className={`px-2 py-3 text-body-sm text-gray-700 first:pl-5 last:pr-5 2xl:px-3 2xl:first:pl-5 2xl:last:pr-5 ${col.align === 'right' ? 'text-right tabular-nums' : ''} ${col.className || ''}`}
                >
                  {col.render ? col.render(row) : row[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
