import React, { type ReactNode } from 'react';
import { Badge } from '@/atomic/atm.badge';

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  badge?: string;
  actions?: ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  badge,
  actions,
}) => (
  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
    <div>
      <h1 className="text-2xl font-extrabold text-ink flex flex-wrap items-center gap-2.5 tracking-tight">
        <span>{title}</span>
        {badge && (
          <Badge variant="primary" size="sm" className="uppercase tracking-wider">
            {badge}
          </Badge>
        )}
      </h1>
      {subtitle && (
        <p className="text-sm text-ink-muted mt-1">{subtitle}</p>
      )}
    </div>
    {actions && (
      <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
        {actions}
      </div>
    )}
  </div>
);
