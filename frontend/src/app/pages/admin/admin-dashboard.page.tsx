import React from "react";
import { usePlatformStats } from "@/app/domain/restaurants/use-platform-stats.use-case";
import { CardSkeleton } from '@/atomic/atm.skeleton';
import { PageHeader } from "@/atomic/mol.page-header";
import { StatCard } from "@/atomic/mol.stat-card";
import {
  BuildingStorefrontIcon,
  BuildingOffice2Icon,
  ShoppingBagIcon,
  DocumentTextIcon,
  QrCodeIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
} from "@heroicons/react/24/outline";

export const AdminDashboardPage: React.FC = () => {
  const { data: stats, isLoading } = usePlatformStats();

  const cards = [
    { name: "Total Restaurants", value: stats?.totalRestaurants, icon: BuildingStorefrontIcon },
    { name: "Total Branches", value: stats?.totalBranches, icon: BuildingOffice2Icon },
    { name: "Total Products", value: stats?.totalProducts, icon: ShoppingBagIcon },
    { name: "Total Menus", value: stats?.totalMenus, icon: DocumentTextIcon },
    { name: "Total QR Codes", value: stats?.totalQRCodes, icon: QrCodeIcon },
    { name: "Active Accounts", value: stats?.activeRestaurants, icon: CheckCircleIcon },
    { name: "Suspended Accounts", value: stats?.suspendedRestaurants, icon: ExclamationCircleIcon },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Super Admin Platform Analytics"
        subtitle="Global SaaS system metrics across all registered restaurant tenants"
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {isLoading
          ? Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)
          : cards.map((card, idx) => (
              <StatCard
                key={idx}
                name={card.name}
                value={card.value ?? 0}
                icon={card.icon}
              />
            ))}
      </div>
    </div>
  );
};

export default AdminDashboardPage;
