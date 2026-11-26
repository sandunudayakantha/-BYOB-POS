import React from "react";
import { NavLink } from "react-router-dom";

export interface NavItem {
  label: string;
  path: string;
  icon?: React.ReactNode;
}

export interface SidebarProps {
  title: string;
  subtitle?: string;
  items: NavItem[];
  footer?: React.ReactNode;
}

export const Sidebar: React.FC<SidebarProps> = ({
  title,
  subtitle,
  items,
  footer,
}) => {
  return (
    <aside className="w-64 min-h-screen bg-surface border-r border-theme flex flex-col justify-between">
      <div>
        <div className="p-6 border-b border-theme-subtle">
          <h2 className="text-xl font-bold tracking-tight text-ink flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-primary animate-pulse" />
            {title}
          </h2>
          {subtitle && <p className="text-xs text-ink-muted mt-1 font-medium">{subtitle}</p>}
        </div>

        <nav className="p-4 space-y-1">
          {items.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-all ${
                  isActive
                    ? "bg-primary-subtle text-primary"
                    : "text-ink-secondary hover:text-ink hover:bg-surface-hover"
                }`
              }
            >
              {item.icon && <span className="w-5 h-5 flex items-center justify-center">{item.icon}</span>}
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      {footer && <div className="p-4 border-t border-slate-800/80">{footer}</div>}
    </aside>
  );
};
