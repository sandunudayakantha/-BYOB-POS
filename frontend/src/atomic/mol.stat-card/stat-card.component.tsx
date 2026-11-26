import React from 'react';
import { Link } from 'react-router-dom';

export interface StatCardProps {
  name: string;
  value?: string | number | null;
  icon?: React.ComponentType<{ className?: string }>;
  link?: string;
  color?: string;
  description?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  name,
  value,
  icon: Icon,
  link,
  color,
  description,
}) => {
  const iconBg = color
    ? `bg-gradient-to-br ${color} text-primary-contrast shadow-card`
    : 'bg-primary-light text-primary border border-primary-border/60';

  const content = (
    <div className="p-6 rounded-2xl bg-surface border border-theme shadow-card hover:border-primary/40 hover:shadow-md transition-all group">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-semibold text-ink-muted">{name}</span>
        {Icon && (
          <div className={`p-2.5 rounded-xl ${iconBg}`}>
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
      <div className="mt-4 flex items-baseline gap-2">
        <span className="text-3xl font-extrabold text-ink tracking-tight">
          {value ?? 0}
        </span>
      </div>
      {description && <p className="mt-1.5 text-xs text-ink-muted">{description}</p>}
    </div>
  );

  if (link) {
    return (
      <Link to={link} className="block">
        {content}
      </Link>
    );
  }

  return content;
};
