import React, { useMemo, useState } from 'react';
import { useBranch } from '@/contexts/BranchContext';
import { usePrintRoutingUseCase } from '@/app/domain/pos/use-pos-admin.use-case';
import { PageHeader } from '@/atomic/mol.page-header';
import { Tabs } from '@/atomic/mol.tabs';
import { SearchBar } from '@/atomic/mol.search-bar';
import { DataTable, type Column } from '@/atomic/obj.data-table';
import { Modal } from '@/atomic/obj.modal';
import { useConfirmAction } from '@/atomic/obj.confirm-dialog';
import { Input } from '@/atomic/atm.input';
import { Button } from '@/atomic/atm.button';
import { Badge } from '@/atomic/atm.badge';
import toast from 'react-hot-toast';
import {
  PrinterIcon,
  PlusIcon,
  TrashIcon,
  TagIcon,
  ShoppingBagIcon,
  CheckIcon,
} from '@heroicons/react/24/outline';
import type {
  PrintRoutingCategoryModel,
  PrintRoutingProductModel,
} from '@/app/models/pos.model';

export const PrintRoutingPage: React.FC = () => {
  const { activeBranch } = useBranch();
  const { confirm, confirmDialog } = useConfirmAction();
  const branchId = Number(activeBranch?._id || activeBranch?.id || 0);

  const {
    stations,
    categories,
    products,
    isLoading,
    createStation,
    deleteStation,
    assignCategoryStation,
    assignProductStation,
    isCreatingStation,
  } = usePrintRoutingUseCase(branchId);

  const [activeTab, setActiveTab] = useState<'products' | 'categories'>('products');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'FOOD' | 'BEVERAGE'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  // New Station Modal
  const [isStationModalOpen, setIsStationModalOpen] = useState(false);
  const [stationCode, setStationCode] = useState('');
  const [stationName, setStationName] = useState('');
  const [stationDesc, setStationDesc] = useState('');

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesType = typeFilter === 'ALL' || p.productType === typeFilter;
      const matchesSearch =
        !searchTerm.trim() ||
        p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.categoryName.toLowerCase().includes(searchTerm.toLowerCase());
      return matchesType && matchesSearch;
    });
  }, [products, typeFilter, searchTerm]);

  const handleCreateStation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stationCode.trim() || !stationName.trim()) {
      toast.error('Please enter both station code and name.');
      return;
    }
    try {
      await createStation({
        branchId,
        code: stationCode.trim(),
        name: stationName.trim(),
        description: stationDesc.trim(),
      });
      toast.success('Print station created!');
      setIsStationModalOpen(false);
      setStationCode('');
      setStationName('');
      setStationDesc('');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create print station.');
    }
  };

  const handleDeleteStation = (id: number, name: string) => {
    confirm({
      title: 'Delete Print Station',
      message: `Delete print station "${name}"?`,
      confirmLabel: 'Delete',
      loadingLabel: 'Deleting...',
      variant: 'danger',
      successMessage: 'Print station removed.',
      errorMessage: 'Cannot delete station.',
      onConfirm: async () => {
        await deleteStation(id);
      },
    });
  };

  const handleToggleProductStation = async (
    row: PrintRoutingProductModel,
    stationCodeToToggle: string
  ) => {
    const current = row.printStations || [];
    const exists = current.includes(stationCodeToToggle);
    const next = exists
      ? current.filter((c) => c !== stationCodeToToggle)
      : [...current, stationCodeToToggle];
    try {
      await assignProductStation({ productId: row.id, printStations: next });
      toast.success(`Updated printers for ${row.name}`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update product printers');
    }
  };

  const handleToggleCategoryStation = async (
    row: PrintRoutingCategoryModel,
    stationCodeToToggle: string
  ) => {
    const current = row.printStations || [];
    const exists = current.includes(stationCodeToToggle);
    const next = exists
      ? current.filter((c) => c !== stationCodeToToggle)
      : [...current, stationCodeToToggle];
    try {
      await assignCategoryStation({ categoryId: row.id, printStations: next });
      toast.success(`Updated printers for ${row.name}`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update category printers');
    }
  };

  const productColumns: Column<PrintRoutingProductModel>[] = [
    {
      key: 'name',
      header: 'Product',
      render: (row) => (
        <div>
          <div className="font-bold text-ink">{row.name}</div>
          <div className="text-xs text-ink-muted">{row.categoryName}</div>
        </div>
      ),
    },
    {
      key: 'productType',
      header: 'Type',
      render: (row) => (
        <Badge variant={row.productType === 'BEVERAGE' ? 'info' : 'warning'} size="sm">
          {row.productType === 'BEVERAGE' ? 'Beverage' : 'Food'}
        </Badge>
      ),
    },
    {
      key: 'resolvedPrintStations',
      header: 'Active Tickets',
      render: (row) =>
        row.resolvedPrintStations.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {row.resolvedPrintStations.map((code) => (
              <Badge key={code} variant="primary" size="sm">
                {code}
              </Badge>
            ))}
          </div>
        ) : (
          <span className="text-xs text-ink-muted">None</span>
        ),
    },
    {
      key: 'assign',
      header: 'Attach Printers / Stations (Multi-Select)',
      align: 'right',
      render: (row) =>
        stations.length === 0 ? (
          <span className="text-xs text-ink-muted">Add a print station first</span>
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {stations.map((st) => {
              const isSelected = (row.printStations || []).includes(st.code);
              return (
                <Button
                  key={st.id}
                  type="button"
                  variant={isSelected ? 'primary' : 'outline'}
                  size="xs"
                  rounded="full"
                  className="min-w-[68px] justify-center"
                  onClick={() => handleToggleProductStation(row, st.code)}
                >
                  {isSelected && <CheckIcon className="w-3 h-3 stroke-[2.5]" />}
                  <span>{st.code}</span>
                </Button>
              );
            })}
            <Button
              type="button"
              variant="ghost"
              size="xs"
              rounded="full"
              disabled={(row.printStations || []).length === 0}
              onClick={() => assignProductStation({ productId: row.id, printStations: [] })}
              className={`w-14 justify-center text-ink-muted hover:text-ink ${
                (row.printStations || []).length === 0 ? 'invisible pointer-events-none' : ''
              }`}
              title="Clear override & inherit category"
            >
              Reset
            </Button>
          </div>
        ),
    },
  ];

  const categoryColumns: Column<PrintRoutingCategoryModel>[] = [
    {
      key: 'name',
      header: 'Category',
      render: (row) => <span className="font-bold text-ink">{row.name}</span>,
    },
    {
      key: 'categoryType',
      header: 'Section',
      render: (row) => (
        <Badge
          variant={
            row.categoryType === 'BEVERAGE'
              ? 'info'
              : row.categoryType === 'FOOD'
              ? 'warning'
              : 'default'
          }
          size="sm"
        >
          {row.categoryType}
        </Badge>
      ),
    },
    {
      key: 'printStations',
      header: 'Attach Default Printers (Multi-Select)',
      align: 'right',
      render: (row) =>
        stations.length === 0 ? (
          <span className="text-xs text-ink-muted">Add a print station first</span>
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {stations.map((st) => {
              const isSelected = (row.printStations || []).includes(st.code);
              return (
                <Button
                  key={st.id}
                  type="button"
                  variant={isSelected ? 'primary' : 'outline'}
                  size="xs"
                  rounded="full"
                  className="min-w-[68px] justify-center"
                  onClick={() => handleToggleCategoryStation(row, st.code)}
                >
                  {isSelected && <CheckIcon className="w-3 h-3 stroke-[2.5]" />}
                  <span>{st.code}</span>
                </Button>
              );
            })}
          </div>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="POS Print Stations & Routing"
        badge={activeBranch?.name}
        subtitle="Create custom print stations (e.g. KOT, BOT, Grill, Bar, Cashier) and attach multiple stations to any product or category."
        actions={
          <Button
            type="button"
            variant="primary"
            size="md"
            rounded="lg"
            onClick={() => setIsStationModalOpen(true)}
          >
            <PlusIcon className="w-4 h-4 stroke-[2.5]" />
            <span>Add Print Station</span>
          </Button>
        }
      />

      {/* Custom Print Stations */}
      {stations.length === 0 ? (
        <div className="p-6 rounded-2xl bg-surface border border-dashed border-theme text-center space-y-2">
          <p className="text-sm font-bold text-ink">No custom print stations added yet</p>
          <p className="text-xs text-ink-muted">
            Click <strong>+ Add Print Station</strong> to create your own stations (e.g. Kitchen KOT, Bar BOT, Grill, Pastry) and attach them to products.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {stations.map((st) => (
            <div
              key={st.id}
              className="p-4 rounded-2xl bg-surface border border-theme shadow-card flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary-light text-primary border border-primary-border flex items-center justify-center shrink-0">
                  <PrinterIcon className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-ink">{st.name}</span>
                    <Badge variant="primary" size="sm">
                      {st.code}
                    </Badge>
                  </div>
                  <p className="text-xs text-ink-muted mt-1">
                    {st.description || 'Custom POS print station'}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                rounded="lg"
                onClick={() => handleDeleteStation(st.id, st.name)}
                className="text-danger hover:bg-danger-bg shrink-0"
                title="Delete Station"
              >
                <TrashIcon className="w-4 h-4" />
              </Button>
            </div>
          ))}
        </div>
      )}

      {/* Routing Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Tabs
          activeKey={activeTab}
          onChange={(k) => setActiveTab(k as 'products' | 'categories')}
          items={[
            { key: 'products', label: 'Product Routing', count: products.length, icon: ShoppingBagIcon },
            { key: 'categories', label: 'Category Defaults', count: categories.length, icon: TagIcon },
          ]}
        />

        {activeTab === 'products' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              {(['ALL', 'FOOD', 'BEVERAGE'] as const).map((t) => (
                <Button
                  key={t}
                  type="button"
                  variant={typeFilter === t ? 'primary' : 'outline'}
                  size="sm"
                  rounded="full"
                  onClick={() => setTypeFilter(t)}
                >
                  {t === 'ALL' ? 'All' : t === 'FOOD' ? 'Food' : 'Beverages'}
                </Button>
              ))}
            </div>
            <SearchBar
              value={searchTerm}
              onChange={setSearchTerm}
              onClear={() => setSearchTerm('')}
              placeholder="Search products..."
              className="w-60"
            />
          </div>
        )}
      </div>

      {activeTab === 'products' ? (
        <DataTable
          columns={productColumns}
          data={filteredProducts}
          keyExtractor={(r) => String(r.id)}
          isLoading={isLoading}
          emptyMessage="No products found for this branch."
        />
      ) : (
        <DataTable
          columns={categoryColumns}
          data={categories}
          keyExtractor={(r) => String(r.id)}
          isLoading={isLoading}
          emptyMessage="No categories found for this branch."
        />
      )}

      {/* Create Print Station Modal */}
      <Modal
        isOpen={isStationModalOpen}
        onClose={() => setIsStationModalOpen(false)}
        title="Add Custom Print Station"
      >
        <form onSubmit={handleCreateStation} className="space-y-4">
          <Input
            label="Station Code"
            placeholder="e.g. KOT, BOT, GRILL, PASTRY"
            value={stationCode}
            onChange={(e) => setStationCode(e.target.value)}
            required
          />
          <Input
            label="Station Name"
            placeholder="e.g. Main Kitchen KOT, Bar Printer"
            value={stationName}
            onChange={(e) => setStationName(e.target.value)}
            required
          />
          <Input
            label="Description (Optional)"
            placeholder="e.g. Prints grilled meats & BBQ items"
            value={stationDesc}
            onChange={(e) => setStationDesc(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              rounded="full"
              onClick={() => setIsStationModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              rounded="full"
              disabled={isCreatingStation}
              isLoading={isCreatingStation}
            >
              Create Station
            </Button>
          </div>
        </form>
      </Modal>
      {confirmDialog}
    </div>
  );
};
