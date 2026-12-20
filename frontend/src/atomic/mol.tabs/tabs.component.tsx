import React, { useLayoutEffect, useRef, useState } from 'react';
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
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicatorStyle, setIndicatorStyle] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
    ready: boolean;
  }>({ left: 0, top: 0, width: 0, height: 0, ready: false });

  useLayoutEffect(() => {
    const updateIndicator = () => {
      const activeBtn = buttonRefs.current[activeKey];
      if (!activeBtn) return;
      setIndicatorStyle({
        left: activeBtn.offsetLeft,
        top: activeBtn.offsetTop,
        width: activeBtn.offsetWidth,
        height: activeBtn.offsetHeight,
        ready: true,
      });
    };

    updateIndicator();
    window.addEventListener('resize', updateIndicator);
    return () => window.removeEventListener('resize', updateIndicator);
  }, [activeKey, items]);

  return (
    <div
      ref={containerRef}
      className={clsx(
        'relative inline-flex flex-wrap p-1 bg-surface-subtle/70 rounded-xl border border-theme gap-1',
        className
      )}
    >
      {indicatorStyle.ready && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-lg bg-surface shadow-card border border-theme/80"
          style={{
            width: indicatorStyle.width,
            height: indicatorStyle.height,
            transform: `translate3d(${indicatorStyle.left}px, ${indicatorStyle.top}px, 0)`,
            top: 0,
            left: 0,
            transition:
              'transform 320ms cubic-bezier(0.32, 0.72, 0, 1), width 320ms cubic-bezier(0.32, 0.72, 0, 1)',
          }}
        />
      )}
      {items.map((item) => {
        const Icon = item.icon;
        const isActive = item.key === activeKey;
        return (
          <button
            key={item.key}
            ref={(el) => {
              buttonRefs.current[item.key] = el;
            }}
            type="button"
            onClick={() => onChange(item.key)}
            className={clsx(
              'relative z-10 flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors duration-200 outline-none focus:outline-none focus-visible:outline-none',
              isActive ? 'text-primary' : 'text-ink-muted hover:text-ink'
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
};
