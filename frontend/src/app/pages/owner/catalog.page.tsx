import React, { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useBranch } from '@/contexts/BranchContext';
import { useCategoriesUseCase } from '@/app/domain/products/use-categories.use-case';
import { useProductsUseCase } from '@/app/domain/products/use-products.use-case';
import { ProductsPage } from '@/app/pages/owner/products.page';
import { CategoriesPage } from '@/app/pages/owner/categories.page';
import { BarBeveragesTab } from '@/app/components/products/bar-beverages-tab.component';
import { ModifiersTab } from '@/app/components/products/modifiers-tab.component';
import { ShoppingBagIcon, TagIcon, BeakerIcon, SquaresPlusIcon } from '@heroicons/react/24/outline';
import { PageHeader } from '@/atomic/mol.page-header';
import { Tabs } from '@/atomic/mol.tabs';

export const CatalogPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeBranch } = useBranch();
  const branchId = String(activeBranch?._id || activeBranch?.id || '');

  const rawTab = searchParams.get('tab');
  const currentTab =
    rawTab === 'categories'
      ? 'categories'
      : rawTab === 'beverages'
        ? 'beverages'
        : rawTab === 'modifiers'
          ? 'modifiers'
          : 'products';

  const handleTabChange = (tabKey: string) => {
    setSearchParams((prev) => {
      const nextParams = new URLSearchParams(prev);
      if (tabKey === 'products') {
        nextParams.delete('tab');
      } else {
        nextParams.set('tab', tabKey);
      }
      return nextParams;
    });
  };

  const { categories } = useCategoriesUseCase({ branchId });
  const { meta: foodMeta } = useProductsUseCase({ branchId, page: 1, limit: 1, productType: 'FOOD' });
  const { meta: beveragesMeta } = useProductsUseCase({ branchId, page: 1, limit: 1, productType: 'BEVERAGE' });

  const productsTotal = useMemo(() => foodMeta?.total ?? undefined, [foodMeta]);
  const beveragesTotal = useMemo(() => beveragesMeta?.total ?? undefined, [beveragesMeta]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Catalog & Menu Management"
        badge={activeBranch?.name}
        subtitle="Manage your food dishes, bar drinks & mixology recipes, prices, and categories."
        actions={
          <Tabs
            activeKey={currentTab}
            onChange={handleTabChange}
            items={[
              { key: 'products', label: 'Food Dishes', count: productsTotal, icon: ShoppingBagIcon },
              { key: 'beverages', label: 'Bar & Beverages', count: beveragesTotal, icon: BeakerIcon },
              { key: 'modifiers', label: 'Add-ons', icon: SquaresPlusIcon },
              { key: 'categories', label: 'Categories', count: categories.length || undefined, icon: TagIcon },
            ]}
          />
        }
      />

      <div className="pt-1">
        {currentTab === 'products' ? (
          <ProductsPage embedded={true} />
        ) : currentTab === 'beverages' ? (
          <BarBeveragesTab branchId={branchId} />
        ) : currentTab === 'modifiers' ? (
          <ModifiersTab branchId={branchId} />
        ) : (
          <CategoriesPage embedded={true} />
        )}
      </div>
    </div>
  );
};

export default CatalogPage;
