import React from 'react';
import { Button } from '@/atomic/atm.button';
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';

export interface PaginationBarProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (nextPage: number) => void;
  itemLabel?: string;
}

export const PaginationBar: React.FC<PaginationBarProps> = ({
  page,
  pageSize,
  total,
  onPageChange,
  itemLabel = 'records',
}) => {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= 0) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 text-xs text-ink-muted">
      <span>
        Showing <strong className="text-ink">{start}</strong> –{' '}
        <strong className="text-ink">{end}</strong> of{' '}
        <strong className="text-ink">{total}</strong> {itemLabel}
      </span>
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
          className="px-2.5 py-1.5 rounded-lg border border-theme disabled:opacity-30 disabled:pointer-events-none"
        >
          <ChevronLeftIcon className="w-4 h-4" />
          <span>Prev</span>
        </Button>
        <span className="px-2 font-bold text-ink-secondary">
          {page} / {totalPages}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          className="px-2.5 py-1.5 rounded-lg border border-theme disabled:opacity-30 disabled:pointer-events-none"
        >
          <span>Next</span>
          <ChevronRightIcon className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
};
