import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'glass'
  | 'soft-primary'
  | 'outline-primary'
  | 'success'
  | 'emerald'
  | 'amber'
  | 'warning'
  | 'danger'
  | 'info'
  | 'ghost'
  | 'outline';

export type ButtonSize = 'sm' | 'md' | 'lg';
export type ButtonRounded = 'full' | 'pill' | 'xl' | 'lg' | 'md' | 'sm' | 'none';

export interface ButtonProps {
  children?: React.ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  rounded?: ButtonRounded;
  className?: string;
  disabled?: boolean;
  isLoading?: boolean;
  type?: 'button' | 'submit' | 'reset';
  as?: React.ElementType;
  onClick?: React.MouseEventHandler<HTMLElement>;
  [key: string]: any;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  rounded = 'lg',
  className = '',
  disabled = false,
  isLoading = false,
  type = 'button',
  as: Component = 'button',
  onClick,
  ...props
}) => {
  const baseStyles =
    'inline-flex items-center justify-center font-semibold transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed select-none active:scale-[0.98]';

  const roundness: Record<ButtonRounded, string> = {
    full: 'rounded-full',
    pill: 'rounded-full',
    xl: 'rounded-2xl',
    lg: 'rounded-lg',
    md: 'rounded-md',
    sm: 'rounded',
    none: 'rounded-none',
  };

  const variants: Record<ButtonVariant, string> = {
    primary:
      'bg-primary hover:bg-primary-hover text-primary-contrast shadow-card focus:ring-primary/40',
    secondary:
      'bg-surface hover:bg-surface-muted text-ink border border-theme focus:ring-primary/25 shadow-card',
    glass:
      'bg-surface hover:bg-surface-muted text-ink border border-theme focus:ring-primary/25 shadow-card',
    'soft-primary':
      'bg-primary-light hover:bg-primary-border/40 text-primary border border-primary-border focus:ring-primary/30',
    'outline-primary':
      'border border-primary bg-transparent hover:bg-primary text-primary hover:text-primary-contrast focus:ring-primary/30',
    success:
      'bg-success hover:bg-success-hover text-primary-contrast shadow-card focus:ring-success/40',
    emerald:
      'bg-success-bg/70 hover:bg-success-bg text-success-text border border-success-border focus:ring-success/30',
    amber:
      'bg-warning-bg/80 hover:bg-warning-bg text-warning-text border border-warning-border focus:ring-warning/30',
    warning:
      'bg-warning hover:bg-warning-hover text-primary-contrast shadow-card focus:ring-warning/40',
    danger:
      'bg-danger hover:bg-danger-hover text-primary-contrast shadow-card focus:ring-danger/40',
    info:
      'bg-info hover:bg-info-hover text-primary-contrast shadow-card focus:ring-info/40',
    ghost:
      'bg-transparent hover:bg-surface-subtle/70 text-ink-secondary focus:ring-primary/20',
    outline:
      'border border-theme bg-surface hover:bg-surface-muted text-ink-secondary focus:ring-primary/25',
  };

  const sizes: Record<ButtonSize, string> = {
    sm: 'text-xs px-3 py-1.5 gap-1.5',
    md: 'text-[14px] px-4 py-2 gap-2',
    lg: 'text-[15px] px-5 py-2.5 gap-2.5',
  };

  const resolvedRound = roundness[rounded] || roundness.lg;

  return (
    <Component
      type={Component === 'button' ? type : undefined}
      disabled={disabled || isLoading}
      onClick={onClick}
      className={twMerge(clsx(baseStyles, resolvedRound, variants[variant] || variants.primary, sizes[size], className))}
      {...props}
    >
      {isLoading && (
        <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-current" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
        </svg>
      )}
      {children}
    </Component>
  );
};
