import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const Badge = ({
  children,
  variant = 'default',
  size = 'md',
  className = '',
  ...props
}) => {
  const baseStyles = 'inline-flex items-center font-semibold rounded-full tracking-wide border';

  const variants = {
    default: 'bg-surface-subtle text-ink-secondary border-theme',
    secondary: 'bg-surface-subtle text-ink-secondary border-theme',
    inactive: 'bg-surface-subtle text-ink-muted border-theme',
    primary: 'bg-primary-light text-primary border-primary-border',
    active: 'bg-success-bg/70 text-success-text border-success-border',
    success: 'bg-success-bg/70 text-success-text border-success-border',
    emerald: 'bg-success-bg/70 text-success-text border-success-border',
    warning: 'bg-warning-bg/80 text-warning-text border-warning-border',
    danger: 'bg-danger-bg/80 text-danger-text border-danger-border',
    suspended: 'bg-danger-bg/80 text-danger-text border-danger-border',
    info: 'bg-info-bg/80 text-info-text border-info-border',
  };

  const sizes = {
    sm: 'text-[11px] px-2 py-0.5',
    md: 'text-xs px-2.5 py-0.5',
    lg: 'text-sm px-3 py-1',
  };

  const key = typeof variant === 'string' ? variant.toLowerCase() : 'default';

  return (
    <span
      className={twMerge(clsx(baseStyles, variants[key] || variants.default, sizes[size], className))}
      {...props}
    >
      {children}
    </span>
  );
};
