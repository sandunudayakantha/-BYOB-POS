import React, { useState, useEffect, useRef } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useBranch } from '../contexts/BranchContext';
import { AppShell } from '@/atomic/org.app-shell';
import { Button } from '@/atomic/atm.button';
import {
  Squares2X2Icon,
  BuildingOffice2Icon,
  ShoppingBagIcon,
  DocumentTextIcon,
  FireIcon,
  QrCodeIcon,
  UserCircleIcon,
  ArchiveBoxIcon,
  ChevronDownIcon,
  PrinterIcon,
  UsersIcon,
  BanknotesIcon,
  NoSymbolIcon,
  CalendarDaysIcon,
  ClockIcon,
  ClipboardDocumentListIcon,
  UserIcon,
  MegaphoneIcon,
} from '@heroicons/react/24/outline';

const OwnerLayout = () => {
  const { user, logout } = useAuth();
  const { branches, activeBranch, switchBranch, isBranchLocked } = useBranch();
  const [branchDropdownOpen, setBranchDropdownOpen] = useState(false);
  const branchDropdownRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (branchDropdownRef.current && !branchDropdownRef.current.contains(event.target)) {
        setBranchDropdownOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setBranchDropdownOpen(false);
      }
    };
    if (branchDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [branchDropdownOpen]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const hasPerm = (perm) => {
    if (!perm || !user || user.role === 'RESTAURANT_OWNER' || user.role === 'SUPER_ADMIN') return true;
    const perms = Array.isArray(user.permissions) ? user.permissions : [];
    return perms.includes(perm);
  };

  const navSections = [
    {
      title: 'Operations',
      items: [
        { name: 'Dashboard', path: '/dashboard', icon: Squares2X2Icon, end: true, perm: 'dashboard.view' },
        { name: 'Branches', path: '/branches', icon: BuildingOffice2Icon, perm: 'branch.manage' },
        { name: 'Product Catalog', path: '/catalog', icon: ShoppingBagIcon, perm: 'product.manage' },
        { name: 'Inventory & Kitchen', path: '/inventory', icon: ArchiveBoxIcon, perm: 'inventory.manage' },
        { name: 'Print Routing', path: '/print-routing', icon: PrinterIcon, perm: 'print_routing.manage' },
        { name: 'Users & Roles', path: '/users', icon: UsersIcon, perm: 'users.manage' },
        { name: 'My Roster', path: '/my-roster', icon: UserIcon, perm: null },
        { name: 'Roster Planning', path: '/roster-planning', icon: ClipboardDocumentListIcon, perm: 'hrm.manage' },
        { name: 'HRM & Roster', path: '/roster', icon: ClockIcon, perm: 'hrm.manage' },
        { name: 'Finance & Profit', path: '/finance', icon: BanknotesIcon, perm: 'finance.manage' },
        { name: 'Voided Bills', path: '/voided-bills', icon: NoSymbolIcon, perm: 'finance.manage' },
        { name: 'VIP & Bookings', path: '/bookings', icon: CalendarDaysIcon, perm: 'bookings.manage' },
        { name: 'Campaigns & Promos', path: '/campaigns', icon: MegaphoneIcon, perm: 'campaigns.manage' },
      ].filter((item) => !item.perm || hasPerm(item.perm)),
    },
    {
      title: 'QR Menu Suite',
      badge: 'Digital Menu',
      items: [
        { name: 'Menus', path: '/menus', icon: DocumentTextIcon, perm: 'menu.manage' },
        { name: 'Featured Sections', path: '/featured', icon: FireIcon, perm: 'featured.manage' },
        { name: 'QR Codes Studio', path: '/qr-codes', icon: QrCodeIcon, perm: 'qr.manage' },
      ].filter((item) => hasPerm(item.perm)),
    },
    {
      title: 'Account',
      items: [{ name: 'My Profile', path: '/profile', icon: UserCircleIcon }],
    },
  ].filter((sec) => sec.items.length > 0);

  const branchSelector =
    branches.length > 0 ? (
      <div ref={branchDropdownRef} className="relative">
        {isBranchLocked ? (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-muted border border-theme text-xs font-bold text-ink">
            <BuildingOffice2Icon className="w-4 h-4 text-primary shrink-0" />
            <span className="leading-none truncate max-w-[160px]">
              {activeBranch ? activeBranch.name : 'Assigned Branch'}
            </span>
          </div>
        ) : (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => setBranchDropdownOpen((prev) => !prev)}
          className="bg-surface-muted hover:bg-surface"
        >
          <BuildingOffice2Icon className="w-4 h-4 text-primary shrink-0" />
          <span className="leading-none truncate max-w-[160px]">
            {activeBranch ? activeBranch.name : 'Select Branch'}
          </span>
          <ChevronDownIcon className="w-3.5 h-3.5 text-ink-muted shrink-0" />
        </Button>
        )}

        {!isBranchLocked && branchDropdownOpen && (
          <div className="absolute left-0 mt-2 w-60 bg-surface rounded-2xl shadow-modal border border-theme py-1.5 z-40">
            <div className="px-3 py-1.5 text-[10px] font-bold text-ink-muted uppercase tracking-wider">
              Select Active Location
            </div>
            {branches.map((b) => (
              <Button
                key={b._id}
                type="button"
                variant="ghost"
                size="sm"
                rounded="none"
                onClick={() => {
                  switchBranch(b);
                  setBranchDropdownOpen(false);
                }}
                className={`w-full justify-between px-3 py-2 text-xs font-medium ${
                  activeBranch?._id === b._id
                    ? 'font-bold text-primary bg-primary-light'
                    : 'text-ink'
                }`}
              >
                <span className="truncate">{b.name}</span>
                {b.isMain && (
                  <span className="text-[10px] bg-primary text-primary-contrast px-2 py-0.5 rounded-full font-bold">
                    Main
                  </span>
                )}
              </Button>
            ))}
          </div>
        )}
      </div>
    ) : null;

  return (
    <AppShell
      brandName={user?.restaurant?.name || 'Restaurant Portal'}
      brandShort="QR"
      navSections={navSections}
      user={user}
      onLogout={handleLogout}
      headerLeft={branchSelector}
    >
      <Outlet />
    </AppShell>
  );
};

export default OwnerLayout;
