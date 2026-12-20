import React from 'react';
import { useBranch } from '@/contexts/BranchContext';
import { useOwnerDashboardStats } from '@/app/domain/restaurants/use-owner-dashboard-stats.use-case';
import { CardSkeleton } from '@/atomic/atm.skeleton';
import { Link } from 'react-router-dom';
import { Button } from '@/atomic/atm.button';
import { Card } from '@/atomic/atm.card';
import { StatCard } from '@/atomic/mol.stat-card';
import { Badge } from '@/atomic/atm.badge';
import {
  ShoppingBagIcon,
  DocumentTextIcon,
  QrCodeIcon,
  TagIcon,
  BuildingOffice2Icon,
  FireIcon,
  PlusIcon,
} from '@heroicons/react/24/outline';

export const OwnerDashboardPage: React.FC = () => {
  const { activeBranch } = useBranch();
  const branchId = activeBranch?._id || activeBranch?.id;

  const { data: stats, isLoading } = useOwnerDashboardStats(branchId || null);

  const cards = [
    {
      name: 'Products Catalog',
      value: stats?.totalProducts,
      icon: ShoppingBagIcon,
      link: '/catalog?tab=products',
    },
    {
      name: 'Active Menus',
      value: stats?.totalMenus,
      icon: DocumentTextIcon,
      link: '/menus',
    },
    {
      name: 'QR Codes Studio',
      value: stats?.totalQRCodes,
      icon: QrCodeIcon,
      link: '/qr-codes',
    },
    {
      name: 'Categories',
      value: stats?.totalCategories,
      icon: TagIcon,
      link: '/catalog?tab=categories',
    },
    {
      name: 'Branches Count',
      value: `${stats?.totalBranches ?? 0} / ${stats?.maxBranches ?? 3}`,
      icon: BuildingOffice2Icon,
      link: '/branches',
    },
    {
      name: 'Featured Promo Sections',
      value: stats?.totalFeatured,
      icon: FireIcon,
      link: '/featured',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <Card className="p-7 md:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <Badge variant="primary" size="md" className="gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
            <span>Active Branch: {activeBranch?.name || 'Main Branch'}</span>
          </Badge>
          <h1 className="text-2xl md:text-3xl font-extrabold mt-3 tracking-tight text-ink">
            Welcome to Restaurant Portal
          </h1>
          <p className="text-ink-muted text-sm mt-1.5 max-w-xl leading-relaxed">
            Manage your menus, product prices, featured recommendations, and export permanent QR codes for customer scanning.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            as={Link}
            to="/qr-codes"
            variant="secondary"
            size="md"
          >
            <QrCodeIcon className="w-4 h-4 text-primary" />
            <span>Generate QR</span>
          </Button>
          <Button
            as={Link}
            to="/menus?create=true"
            variant="primary"
            size="md"
          >
            <PlusIcon className="w-4 h-4 stroke-[2.5]" />
            <span>Create Menu</span>
          </Button>
        </div>
      </Card>

      {/* KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {isLoading
          ? Array.from({ length: 6 }).map((_, i) => <CardSkeleton key={i} />)
          : cards.map((card, idx) => (
              <StatCard
                key={idx}
                name={card.name}
                value={card.value ?? 0}
                icon={card.icon}
                link={card.link}
              />
            ))}
      </div>
    </div>
  );
};

export default OwnerDashboardPage;
