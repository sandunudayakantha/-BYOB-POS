import React, { type ReactNode } from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  hoverable?: boolean;
}

export const Card: React.FC<CardProps> = ({
  children,
  hoverable = false,
  className = '',
  ...props
}) => (
  <div
    className={twMerge(
      clsx(
        'bg-surface border border-theme rounded-2xl shadow-card',
        hoverable && 'transition-all duration-200 hover:border-primary/40 hover:shadow-md',
        className
      )
    )}
    {...props}
  >
    {children}
  </div>
);

export const CardHeader: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  children,
  className = '',
  ...props
}) => (
  <div
    className={twMerge(clsx('px-6 py-4 border-b border-theme-subtle flex items-center justify-between gap-4', className))}
    {...props}
  >
    {children}
  </div>
);

export const CardBody: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  children,
  className = '',
  ...props
}) => (
  <div className={twMerge(clsx('p-6', className))} {...props}>
    {children}
  </div>
);

export const CardFooter: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  children,
  className = '',
  ...props
}) => (
  <div
    className={twMerge(clsx('px-6 py-4 border-t border-theme-subtle bg-surface-muted/60 rounded-b-2xl', className))}
    {...props}
  >
    {children}
  </div>
);
