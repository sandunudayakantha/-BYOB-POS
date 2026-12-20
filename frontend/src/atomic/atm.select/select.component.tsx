import React from 'react';
import { ChevronDownIcon } from '@heroicons/react/24/outline';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface SelectOption {
  value: string | number;
  label: string;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  options?: SelectOption[];
  hasError?: boolean;
  label?: string;
  error?: any;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ options = [], hasError = false, label, error, className = '', children, ...props }, ref) => {
    const selectEl = (
      <div className="relative">
        <select
          ref={ref}
          className={twMerge(
            clsx(
              'w-full appearance-none pl-3.5 pr-10 py-2.5 rounded-lg border bg-surface text-ink text-sm focus:outline-none focus:ring-2 transition cursor-pointer',
              hasError || error
                ? 'border-danger focus:ring-danger/25 focus:border-danger'
                : 'border-theme focus:ring-primary/25 focus:border-primary',
              className
            )
          )}
          {...props}
        >
          {children ??
            options.map((opt) => (
              <option key={opt.value} value={opt.value} className="bg-surface text-ink">
                {opt.label}
              </option>
            ))}
        </select>
        <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-ink-muted">
          <ChevronDownIcon className="w-4 h-4 stroke-[2]" />
        </div>
      </div>
    );

    if (!label && !error) return selectEl;

    return (
      <div className="space-y-1.5">
        {label && (
          <label className="block text-sm font-semibold text-ink-secondary">
            {label}
          </label>
        )}
        {selectEl}
        {error && <p className="text-xs text-danger mt-1">{error.message || error}</p>}
      </div>
    );
  }
);

Select.displayName = 'Select';
