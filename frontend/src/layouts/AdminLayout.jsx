import React from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { AppShell } from '@/atomic/org.app-shell';
import { Squares2X2Icon, BuildingStorefrontIcon } from '@heroicons/react/24/outline';

const AdminLayout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navSections = [
    {
      title: 'Platform',
      items: [
        { name: 'Dashboard', path: '/admin', icon: Squares2X2Icon, end: true },
        { name: 'Restaurants', path: '/admin/restaurants', icon: BuildingStorefrontIcon },
      ],
    },
  ];

  return (
    <AppShell
      brandName="Super Admin"
      brandShort="QR"
      navSections={navSections}
      user={user}
      onLogout={handleLogout}
      headerLeft={
        <span className="text-sm font-bold text-ink-secondary hidden md:inline">
          SaaS Admin Control Center
        </span>
      }
    >
      <Outlet />
    </AppShell>
  );
};

export default AdminLayout;
