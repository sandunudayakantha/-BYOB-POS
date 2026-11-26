import React, { type ReactNode } from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export type AlertVariant = 'primary' | 'info' | 'success' | 'warning' | 'danger';

export interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: AlertVariant;
  title?: string;
  icon?: React.ComponentType<{ className?: string }>;
  children: ReactNode;
}

const variantStyles: Record<AlertVariant, string> = {
  primary: 'bg-primary-light text-primary border-primary-border',
  info: 'bg-info-bg/60 text-info-text border-info-border',
  success: 'bg-success-bg/60 text-success-text border-success-border',
  warning: 'bg-warning-bg/70 text-warning-text border-warning-border',
  danger: 'bg-danger-bg/70 text-danger-text border-danger-border',
};

export const Alert: React.FC<AlertProps> = ({
  variant = 'info',
  title,
  icon: Icon,
  children,
  className = '',
  ...props
}) => (
  <div
    role="alert"
    className={twMerge(
      clsx('flex items-start gap-3 p-4 rounded-xl border text-sm', variantStyles[variant], className)
    )}
    {...props}
  >
    {Icon && <Icon className="w-5 h-5 shrink-0 mt-0.5" />}
    <div className="min-w-0 flex-1">
      {title && <p className="font-bold mb-0.5">{title}</p>}
      <div className="text-xs leading-relaxed">{children}</div>
    </div>
  </div>
);
