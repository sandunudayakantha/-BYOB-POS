import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface CheckboxProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  description?: string;
}

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ label, description, className = '', id, ...props }, ref) => {
    const control = (
      <input
        ref={ref}
        id={id}
        type="checkbox"
        className={twMerge(
          clsx(
            'w-4 h-4 rounded border-theme text-primary accent-primary focus:ring-2 focus:ring-primary/25 cursor-pointer shrink-0',
            className
          )
        )}
        {...props}
      />
    );

    if (!label && !description) return control;

    return (
      <label
        htmlFor={id}
        className="flex items-start gap-2.5 text-xs text-ink-secondary cursor-pointer leading-tight select-none"
      >
        <span className="mt-0.5">{control}</span>
        <span>
          {label && <span className="font-bold block text-ink">{label}</span>}
          {description && (
            <span className="text-[11px] text-ink-muted block mt-0.5">{description}</span>
          )}
        </span>
      </label>
    );
  }
);

Checkbox.displayName = 'Checkbox';
