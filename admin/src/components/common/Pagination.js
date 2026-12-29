import React from 'react';

export default function Pagination({ page, totalPages, total, pageSize = 20, onPageChange }) {
  if (!totalPages || totalPages <= 1) return null;
  const from = (page - 1) * pageSize + 1;
  const to = total ? Math.min(page * pageSize, total) : page * pageSize;

  const button = 'h-8 rounded-lg border border-gray-200 bg-white px-3 text-label text-gray-700 shadow-sm transition-colors hover:border-gray-300 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40';
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 px-5 py-3">
      <p className="text-body-sm text-gray-500">
        {total ? <>Showing <span className="font-medium text-gray-700">{from}–{to}</span> of {total}</> : <>Page {page} of {totalPages}</>}
      </p>
      <div className="flex gap-2">
        <button type="button" onClick={() => onPageChange(page - 1)} disabled={page <= 1} className={button}>Previous</button>
        <button type="button" onClick={() => onPageChange(page + 1)} disabled={page >= totalPages} className={button}>Next</button>
      </div>
    </div>
  );
}
