import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const Skeleton = ({
  className = '',
  variant = 'rect',
}) => {
  const base = 'animate-pulse bg-surface-subtle';

  const variants = {
    rect: 'rounded-xl',
    circle: 'rounded-full',
    text: 'rounded h-4 w-full',
  };

  return (
    <div
      className={twMerge(clsx(base, variants[variant], className))}
    />
  );
};

export const TableSkeleton = ({ rows = 5, cols = 4 }) => (
  <div className="space-y-3 p-4 bg-surface rounded-2xl border border-theme shadow-card">
    <div className="flex gap-4 pb-2 border-b border-theme-subtle">
      {Array.from({ length: cols }).map((_, i) => (
        <Skeleton key={i} className="h-4 flex-1" />
      ))}
    </div>
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="flex gap-4 py-2">
        {Array.from({ length: cols }).map((_, j) => (
          <Skeleton key={j} className="h-4 flex-1" />
        ))}
      </div>
    ))}
  </div>
);

export const CardSkeleton = () => (
  <div className="p-6 bg-surface rounded-2xl border border-theme shadow-card space-y-4">
    <Skeleton className="h-5 w-1/3" />
    <Skeleton className="h-8 w-1/2" />
    <Skeleton className="h-3 w-2/3" />
  </div>
);
