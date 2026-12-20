import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
  label?: string;
  error?: any;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ hasError = false, label, error, className = '', rows = 3, ...props }, ref) => {
    const textareaEl = (
      <textarea
        ref={ref}
        rows={rows}
        className={twMerge(
          clsx(
            'w-full px-3.5 py-2.5 rounded-lg border bg-surface text-ink placeholder-ink-muted/70 text-sm focus:outline-none focus:ring-2 transition',
            hasError || error
              ? 'border-danger focus:ring-danger/25 focus:border-danger'
              : 'border-theme focus:ring-primary/25 focus:border-primary',
            className
          )
        )}
        {...props}
      />
    );

    if (!label && !error) return textareaEl;

    return (
      <div className="space-y-1.5">
        {label && (
          <label className="block text-sm font-semibold text-ink-secondary">
            {label}
          </label>
        )}
        {textareaEl}
        {error && <p className="text-xs text-danger mt-1">{error.message || error}</p>}
      </div>
    );
  }
);

Textarea.displayName = 'Textarea';
