import React, { useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Bars3Icon,
  XMarkIcon,
  MagnifyingGlassIcon,
  ArrowRightOnRectangleIcon,
} from '@heroicons/react/24/outline';

export interface AppNavItem {
  name: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
}

export interface AppNavSection {
  title?: string;
  badge?: string;
  items: AppNavItem[];
}

export interface AppShellProps {
  brandName: string;
  brandShort?: string;
  navSections: AppNavSection[];
  user?: {
    name?: string;
    email?: string;
  } | null;
  onLogout: () => void;
  headerLeft?: ReactNode;
  headerRight?: ReactNode;
  searchableNav?: boolean;
  children: ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  brandName,
  brandShort = 'QR',
  navSections,
  user,
  onLogout,
  headerLeft,
  headerRight,
  searchableNav = true,
  children,
}) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [navQuery, setNavQuery] = useState('');

  const filteredSections = navQuery.trim()
    ? navSections
        .map((sec) => ({
          ...sec,
          items: sec.items.filter((it) =>
            it.name.toLowerCase().includes(navQuery.trim().toLowerCase())
          ),
        }))
        .filter((sec) => sec.items.length > 0)
    : navSections;

  const handleToggleSidebar = () => {
    if (window.innerWidth < 768) {
      setMobileOpen((prev) => !prev);
    } else {
      setSidebarCollapsed((prev) => !prev);
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Top Header */}
      <header className="fixed top-0 left-0 right-0 h-[70px] px-4 md:px-6 bg-surface border-b border-theme shadow-card flex items-center justify-between gap-4 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleToggleSidebar}
            aria-label="Toggle navigation"
            className="w-10 h-10 rounded-full flex items-center justify-center text-ink hover:bg-surface-hover transition-colors shrink-0"
          >
            <Bars3Icon className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center text-primary-contrast font-extrabold text-sm shadow-card shrink-0">
              {brandShort}
            </div>
            <span className="font-extrabold text-[19px] tracking-tight text-ink truncate hidden sm:block">
              {brandName}
            </span>
          </div>

          {headerLeft && <div className="ml-2 md:ml-4">{headerLeft}</div>}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {headerRight}
          <div className="hidden sm:flex items-center gap-2.5 pl-2 border-l border-theme-subtle">
            <div className="w-8 h-8 rounded-full bg-primary-light text-primary border border-primary-border flex items-center justify-center font-bold text-xs">
              {user?.name?.charAt(0)?.toUpperCase() || 'U'}
            </div>
            <div className="leading-tight max-w-[140px]">
              <p className="text-xs font-bold text-ink truncate">{user?.name || 'User'}</p>
              <p className="text-[11px] text-ink-muted truncate">{user?.email || ''}</p>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 top-[70px] z-20 bg-black/60 backdrop-blur-sm md:hidden"
        />
      )}

      {/* Sidebar Wrapper */}
      <aside
        className={`fixed top-[70px] left-0 bottom-0 w-[270px] bg-surface border-r border-theme shadow-card z-20 flex flex-col justify-between transition-all duration-300 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        } ${sidebarCollapsed ? 'md:-translate-x-full' : 'md:translate-x-0'}`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          {searchableNav && (
            <div className="px-6 py-4 border-b border-theme flex items-center justify-between gap-2">
              <div className="relative flex-1">
                <MagnifyingGlassIcon className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={navQuery}
                  onChange={(e) => setNavQuery(e.target.value)}
                  placeholder="Search menu..."
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-full bg-surface-muted border-2 border-surface-muted text-ink placeholder-ink-muted/70 focus:bg-surface focus:border-primary focus:outline-none transition"
                />
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="md:hidden p-1.5 rounded-lg text-ink-muted hover:bg-surface-hover"
                aria-label="Close menu"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>
          )}

          {/* Sidebar Navigation */}
          <nav className="px-6 py-4 space-y-5 overflow-y-auto flex-1">
            {filteredSections.map((section, idx) => (
              <div key={section.title || idx} className="space-y-1">
                {section.title && (
                  <div className="flex items-center justify-between px-3 pb-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                      {section.title}
                    </span>
                    {section.badge && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary-light text-primary border border-primary-border">
                        {section.badge}
                      </span>
                    )}
                  </div>
                )}

                <div className="space-y-0.5">
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.path}
                        to={item.path}
                        end={item.end}
                        onClick={() => setMobileOpen(false)}
                        className={({ isActive }) =>
                          `flex items-center gap-3 px-3 py-2 rounded-lg text-[15px] font-semibold transition-all duration-200 ${
                            isActive
                              ? 'bg-primary-subtle text-primary'
                              : 'text-ink hover:bg-surface-hover'
                          }`
                        }
                      >
                        <Icon className="w-[18px] h-[18px] shrink-0" />
                        <span className="truncate">{item.name}</span>
                      </NavLink>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-theme-subtle bg-surface">
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 py-2 px-4 rounded-lg border border-theme text-xs font-semibold text-danger hover:bg-danger-bg/40 transition"
          >
            <ArrowRightOnRectangleIcon className="w-4 h-4" />
            Logout
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main
        className={`pt-[70px] min-h-screen transition-all duration-300 ${
          sidebarCollapsed ? 'md:ml-0' : 'md:ml-[270px]'
        }`}
      >
        <div className="p-2.5 sm:p-6">{children}</div>
      </main>
    </div>
  );
};
