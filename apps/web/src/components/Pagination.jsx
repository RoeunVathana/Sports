import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export function usePagination(items = [], initialPageSize = 8, resetKey = '') {
  const list = Array.isArray(items) ? items : [];
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);

  const totalItems = list.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  useEffect(() => {
    setPage(1);
  }, [resetKey, pageSize]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const pageItems = useMemo(
    () => list.slice(startIndex, startIndex + pageSize),
    [list, startIndex, pageSize]
  );

  return {
    page: safePage,
    setPage,
    pageSize,
    setPageSize,
    totalItems,
    totalPages,
    pageItems,
    startItem: totalItems === 0 ? 0 : startIndex + 1,
    endItem: Math.min(totalItems, startIndex + pageSize)
  };
}

function buildPageNumbers(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);
  if (left > 2) pages.push('…');
  for (let p = left; p <= right; p++) pages.push(p);
  if (right < total - 1) pages.push('…');
  pages.push(total);
  return pages;
}

export function Pagination({
  page,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [4, 6, 8, 12, 24],
  className = ''
}) {
  if (!totalItems) return null;

  const start = (page - 1) * pageSize + 1;
  const end = Math.min(totalItems, page * pageSize);
  const numbers = buildPageNumbers(page, totalPages);
  const uniqueSizes = Array.from(new Set([...pageSizeOptions, pageSize])).sort((a, b) => a - b);

  return (
    <div className={`mt-5 pt-4 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-3 ${className}`}>
      <div className="flex items-center gap-3 text-xs text-slate-400">
        <span>
          Showing <strong className="text-white tabular">{start}–{end}</strong> of{' '}
          <strong className="text-emerald-400 tabular">{totalItems}</strong>
        </span>
        {onPageSizeChange && (
          <label className="inline-flex items-center gap-1.5">
            <span className="text-slate-500">Per page:</span>
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="rounded-lg bg-[#0d1629] border border-slate-700 px-2 py-1 text-xs font-bold text-slate-200 outline-none focus:border-emerald-400"
            >
              {uniqueSizes.map((sz) => (
                <option key={sz} value={sz}>{sz}</option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="flex items-center gap-1.5 flex-wrap justify-center">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
          className="px-3 py-1.5 rounded-xl bg-[#0d1629] hover:bg-slate-800 disabled:opacity-35 border border-slate-800 text-xs font-bold text-slate-200 inline-flex items-center gap-1 transition"
        >
          <ChevronLeft className="w-3.5 h-3.5" /> Prev
        </button>

        {numbers.map((item, i) =>
          item === '…' ? (
            <span key={`dots-${i}`} className="px-2 text-xs text-slate-500 select-none">…</span>
          ) : (
            <button
              key={item}
              type="button"
              onClick={() => onPageChange(item)}
              className={`min-w-[32px] h-8 px-2.5 rounded-xl text-xs font-black tabular transition ${
                item === page
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 shadow-glow'
                  : 'bg-[#0d1629] hover:bg-slate-800 border border-slate-800 text-slate-300'
              }`}
            >
              {item}
            </button>
          )
        )}

        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          className="px-3 py-1.5 rounded-xl bg-[#0d1629] hover:bg-slate-800 disabled:opacity-35 border border-slate-800 text-xs font-bold text-slate-200 inline-flex items-center gap-1 transition"
        >
          Next <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

/**
 * Drop-in wrapper component for cleanly paginating any list/grid without hook-order issues inside conditional tabs.
 */
export function PaginatedSection({
  items = [],
  initialPageSize = 8,
  resetKey = '',
  pageSizeOptions,
  children,
  className = ''
}) {
  const pg = usePagination(items, initialPageSize, resetKey);
  return (
    <div className={className}>
      {children(pg.pageItems, pg)}
      <Pagination
        page={pg.page}
        totalPages={pg.totalPages}
        totalItems={pg.totalItems}
        pageSize={pg.pageSize}
        onPageChange={pg.setPage}
        onPageSizeChange={pg.setPageSize}
        pageSizeOptions={pageSizeOptions}
      />
    </div>
  );
}
