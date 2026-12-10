import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { PageSizeOption, PaginationInfo } from '../types';

interface PaginationBarProps {
  pagination: PaginationInfo;
  pageSize: PageSizeOption;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (size: PageSizeOption) => void;
}

const PAGE_SIZE_OPTIONS: PageSizeOption[] = [20, 50, 100];

function buildPageNumbers(current: number, totalPages: number): (number | 'ellipsis')[] {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: (number | 'ellipsis')[] = [1];
  if (current > 3) pages.push('ellipsis');
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  if (current < totalPages - 2) pages.push('ellipsis');
  pages.push(totalPages);
  return pages;
}

export function PaginationBar({
  pagination,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: PaginationBarProps) {
  const { page, total, totalPages } = pagination;
  if (total === 0) return null;

  const startItem = (page - 1) * pageSize + 1;
  const endItem = Math.min(page * pageSize, total);
  const pageNumbers = buildPageNumbers(page, totalPages);

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between sm:px-4">
      <div className="flex items-center justify-between gap-3 sm:justify-start">
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Showing <strong className="font-semibold text-slate-700 dark:text-slate-200">{startItem}–{endItem}</strong> of{' '}
          <strong className="font-semibold text-slate-700 dark:text-slate-200">{total}</strong>
        </span>

        <label className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <span>Show</span>
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value) as PageSizeOption)}
            aria-label="Clips per page"
            className="input-field rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {PAGE_SIZE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex items-center justify-between gap-1.5 sm:justify-end">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <ChevronLeft className="h-3.5 w-3.5 overflow-hidden" />
          Prev
        </button>

        <div className="flex items-center gap-1 sm:hidden">
          <span className="px-2 text-xs font-medium text-slate-600 dark:text-slate-300">
            Page {page} of {totalPages}
          </span>
        </div>

        <div className="hidden items-center gap-1 sm:flex">
          {pageNumbers.map((item, idx) =>
            item === 'ellipsis' ? (
              <span key={`e-${idx}`} className="px-1.5 text-xs text-slate-400">
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                onClick={() => onPageChange(item)}
                className={`min-w-[2rem] rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  item === page
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {item}
              </button>
            )
          )}
        </div>

        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5 overflow-hidden" />
        </button>
      </div>
    </div>
  );
}
