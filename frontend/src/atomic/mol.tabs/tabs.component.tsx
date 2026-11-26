import React from 'react';
import { clsx } from 'clsx';

export interface TabItem {
  key: string;
  label: string;
  count?: number;
  icon?: React.ComponentType<{ className?: string }>;
}

export interface TabsProps {
  items: TabItem[];
  activeKey: string;
  onChange: (key: string) => void;
  className?: string;
}

export const Tabs: React.FC<TabsProps> = ({
  items,
  activeKey,
  onChange,
  className = '',
}) => (
  <div
    className={clsx(
      'inline-flex flex-wrap p-1 bg-surface-subtle/70 rounded-xl border border-theme gap-1',
      className
    )}
  >
    {items.map((item) => {
      const Icon = item.icon;
      const isActive = item.key === activeKey;
      return (
        <button
          key={item.key}
          type="button"
          onClick={() => onChange(item.key)}
          className={clsx(
            'flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all',
            isActive
              ? 'bg-surface text-primary shadow-card border border-theme/80'
              : 'text-ink-muted hover:text-ink'
          )}
        >
          {Icon && <Icon className="w-4 h-4" />}
          <span>
            {item.label}
            {item.count !== undefined ? ` (${item.count})` : ''}
          </span>
        </button>
      );
    })}
  </div>
);
