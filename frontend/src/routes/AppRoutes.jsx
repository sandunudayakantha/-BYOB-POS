import React from 'react';
import { Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { BranchProvider } from '../contexts/BranchContext';

// Layouts
import AdminLayout from '../layouts/AdminLayout';
import OwnerLayout from '../layouts/OwnerLayout';

// DDD Application Pages
import { LoginPage } from '../app/pages/auth/login.page';
import { AdminDashboardPage } from '../app/pages/admin/admin-dashboard.page';
import { AdminRestaurantsPage } from '../app/pages/admin/admin-restaurants.page';

import { OwnerDashboardPage } from '../app/pages/owner/owner-dashboard.page';
import { BranchesPage } from '../app/pages/owner/branches.page';
import { CatalogPage } from '../app/pages/owner/catalog.page';
import { InventoryPage } from '../app/pages/owner/inventory.page';
import { MenusPage } from '../app/pages/owner/menus.page';
import { MenuBuilderPage } from '../app/pages/owner/menu-builder.page';
import { FeaturedPage } from '../app/pages/owner/featured.page';
import { QRCodesPage } from '../app/pages/owner/qrcodes.page';
import { PrintRoutingPage } from '../app/pages/owner/print-routing.page';
import { UsersPage } from '../app/pages/owner/users.page';
import { FinancePage } from '../app/pages/owner/finance.page';
import { VoidedBillsPage } from '../app/pages/owner/voided-bills.page';
import { BookingsPage } from '../app/pages/owner/bookings.page';
import { CampaignsPage } from '../app/pages/owner/campaigns.page';
import { HrmRosterPage } from '../app/pages/owner/hrm-roster.page';
import { MyRosterPage } from '../app/pages/owner/my-roster.page';
import { RosterPlanningPage } from '../app/pages/owner/roster-planning.page';
import { ProfilePage } from '../app/pages/owner/profile.page';

import { CustomerMenuPage } from '../app/pages/public/customer-menu.page';


const ProtectedRoute = ({ children, allowedRoles }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-canvas text-ink space-y-4">
        <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-bold text-ink-muted uppercase tracking-wider">Verifying session...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={user.role === 'SUPER_ADMIN' ? '/admin' : '/dashboard'} replace />;
  }

  return children;
};

const TenantRoute = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-canvas text-ink space-y-4">
        <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-bold text-ink-muted uppercase tracking-wider">Verifying session...</p>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'SUPER_ADMIN') return <Navigate to="/admin" replace />;
  return children;
};

const PermissionRoute = ({ permission, children }) => {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'RESTAURANT_OWNER' || user.role === 'SUPER_ADMIN') return children;
  const perms = Array.isArray(user.permissions) ? user.permissions : [];
  if (permission && !perms.includes(permission)) {
    return <Navigate to="/profile" replace />;
  }
  return children;
};

// Wrapper for all routes that need Authentication/Branch Context
const ProviderWrapper = () => (
  <AuthProvider>
    <BranchProvider>
      <Outlet />
    </BranchProvider>
  </AuthProvider>
);

const LoginRoute = () => {
  const { user } = useAuth();
  if (user) {
    return <Navigate to={user.role === 'SUPER_ADMIN' ? '/admin' : '/dashboard'} replace />;
  }
  return <LoginPage />;
};

const FallbackRoute = () => {
  const { user } = useAuth();
  return <Navigate to={user ? (user.role === 'SUPER_ADMIN' ? '/admin' : '/dashboard') : '/login'} replace />;
};

const AppRoutes = () => {
  return (
    <Routes>
      {/* Public Customer QR Route - Instant Load Without Session Block */}
      {/* Not wrapped in ProviderWrapper, so no /auth/me check is ever run! */}
      <Route path="/q/:token" element={<CustomerMenuPage />} />

      {/* Auth-Aware Routes */}
      <Route element={<ProviderWrapper />}>
        {/* Auth Route */}
        <Route path="/login" element={<LoginRoute />} />

        {/* Super Admin Protected Routes */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
              <AdminLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<AdminDashboardPage />} />
          <Route path="restaurants" element={<AdminRestaurantsPage />} />
        </Route>

        {/* Restaurant Owner & Authorized Staff Protected Routes */}
        <Route
          path="/"
          element={
            <TenantRoute>
              <OwnerLayout />
            </TenantRoute>
          }
        >
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<PermissionRoute permission="dashboard.view"><OwnerDashboardPage /></PermissionRoute>} />
          <Route path="branches" element={<PermissionRoute permission="branch.manage"><BranchesPage /></PermissionRoute>} />
          <Route path="catalog" element={<PermissionRoute permission="product.manage"><CatalogPage /></PermissionRoute>} />
          <Route path="inventory" element={<PermissionRoute permission="inventory.manage"><InventoryPage /></PermissionRoute>} />
          <Route path="products" element={<Navigate to="/catalog?tab=products" replace />} />
          <Route path="categories" element={<Navigate to="/catalog?tab=categories" replace />} />
          <Route path="menus" element={<PermissionRoute permission="menu.manage"><MenusPage /></PermissionRoute>} />
          <Route path="menus/:menuId/builder" element={<PermissionRoute permission="menu.manage"><MenuBuilderPage /></PermissionRoute>} />
          <Route path="featured" element={<PermissionRoute permission="featured.manage"><FeaturedPage /></PermissionRoute>} />
          <Route path="qr-codes" element={<PermissionRoute permission="qr.manage"><QRCodesPage /></PermissionRoute>} />
          <Route path="print-routing" element={<PermissionRoute permission="print_routing.manage"><PrintRoutingPage /></PermissionRoute>} />
          <Route path="users" element={<PermissionRoute permission="users.manage"><UsersPage /></PermissionRoute>} />
          <Route path="finance" element={<PermissionRoute permission="finance.manage"><FinancePage /></PermissionRoute>} />
          <Route path="voided-bills" element={<PermissionRoute permission="finance.manage"><VoidedBillsPage /></PermissionRoute>} />
          <Route path="bookings" element={<PermissionRoute permission="bookings.manage"><BookingsPage /></PermissionRoute>} />
          <Route path="campaigns" element={<PermissionRoute permission="campaigns.manage"><CampaignsPage /></PermissionRoute>} />
          <Route path="roster" element={<PermissionRoute permission="hrm.manage"><HrmRosterPage /></PermissionRoute>} />
          <Route path="roster-planning" element={<PermissionRoute permission="hrm.manage"><RosterPlanningPage /></PermissionRoute>} />
          <Route path="my-roster" element={<MyRosterPage />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>

        {/* Fallback Catch-All */}
        <Route path="*" element={<FallbackRoute />} />
      </Route>
    </Routes>
  );
};

export default AppRoutes;
