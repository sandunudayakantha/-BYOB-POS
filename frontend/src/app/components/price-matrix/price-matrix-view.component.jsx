import React, { useState } from 'react';
import {
  usePriceMatrixQuery,
  usePriceMatrixMutations,
} from '@/app/domain/menus/use-price-matrix.use-case';
import toast from 'react-hot-toast';
import {
  MagnifyingGlassIcon,
  ArrowDownTrayIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CalculatorIcon,
} from '@heroicons/react/24/outline';
import { Input } from '@/atomic/atm.input';
import { Button } from '@/atomic/atm.button';
import { useConfirmAction } from '@/atomic/obj.confirm-dialog';
import { StarIcon as StarSolidIcon } from '@heroicons/react/24/solid';

import { PriceAdjustModal } from '@/app/components/price-matrix/price-adjust-modal.component';
import { PriceFillModal } from '@/app/components/price-matrix/price-fill-modal.component';
import { PriceEditCellModal } from '@/app/components/price-matrix/price-edit-cell-modal.component';
import { PriceCreateMenuModal } from '@/app/components/price-matrix/price-create-menu-modal.component';
import { PriceMatrixTable } from '@/app/components/price-matrix/price-matrix-table.component';

const PriceMatrixView = ({ branchId }) => {
  const { confirm, confirmDialog } = useConfirmAction();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  const [matrixViewMode, setMatrixViewMode] = useState('COMBINED'); // 'COMBINED' | 'VARIANCE' | 'LKR'
  const [editingCell, setEditingCell] = useState(null);
  const [editPriceInput, setEditPriceInput] = useState('');

  const [adjustModalMenu, setAdjustModalMenu] = useState(null);
  const [adjustPercentage, setAdjustPercentage] = useState('15');
  const [adjustSourceMode, setAdjustSourceMode] = useState('BASE_MENU');

  const [fillModalMenu, setFillModalMenu] = useState(null);
  const [fillPercentage, setFillPercentage] = useState('15');
  const [fillOverwrite, setFillOverwrite] = useState(false);

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createFormData, setCreateFormData] = useState({
    name: '',
    description: '',
    status: 'ACTIVE',
    isBaseMenu: false,
  });

  const { data: responseData, isLoading } = usePriceMatrixQuery({
    branchId,
    page: currentPage,
    limit: pageSize,
    search: searchTerm,
    categoryId: selectedCategory,
  });

  const matrixPayload = responseData?.data || responseData || {};
  const meta = responseData?.meta || { total: 0, page: 1, limit: pageSize, totalPages: 1 };
  const rawMenus = matrixPayload.menus || [];
  const menus = rawMenus.map((m) => ({
    ...m,
    id: m.id || m._id,
    _id: m._id || m.id,
  }));
  const rawProducts = matrixPayload.products || [];
  const products = rawProducts.map((p) => ({
    ...p,
    id: p.id || p._id,
    _id: p._id || p.id,
  }));
  const { categories = [], matrix = {} } = matrixPayload;

  const {
    createMenuMutation: baseCreateMenu,
    updatePriceMutation: baseUpdatePrice,
    adjustPriceMutation: baseAdjustPrice,
    fillMissingMutation: baseFillMissing,
    removeProductMutation: baseRemoveProduct,
  } = usePriceMatrixMutations(branchId);

  const createMenuMutation = {
    ...baseCreateMenu,
    mutate: (data) =>
      baseCreateMenu.mutate(data, {
        onSuccess: () => {
          toast.success('New menu created!');
          setCreateModalOpen(false);
          setCreateFormData({ name: '', description: '', status: 'ACTIVE', isBaseMenu: false });
        },
        onError: (err) => toast.error(err.message || 'Failed to create menu.'),
      }),
  };

  const updatePriceMutation = {
    ...baseUpdatePrice,
    mutate: ({ menuItemId, menuId, productId, price }) =>
      baseUpdatePrice.mutate(
        { menuItemId, menuId, productId, price: Number(price) },
        {
          onSuccess: () => {
            toast.success('Price updated in matrix!');
            setEditingCell(null);
          },
          onError: (err) => toast.error(err.message || 'Failed to update price.'),
        }
      ),
  };

  const adjustPriceMutation = {
    ...baseAdjustPrice,
    mutate: (params) =>
      baseAdjustPrice.mutate(params, {
        onSuccess: (res) => {
          toast.success(res.data?.message || 'Menu prices adjusted!');
          setAdjustModalMenu(null);
        },
        onError: (err) => toast.error(err.message || 'Failed to adjust menu prices.'),
      }),
  };

  const fillMissingMutation = {
    ...baseFillMissing,
    mutate: (params) =>
      baseFillMissing.mutate(params, {
        onSuccess: (res) => {
          toast.success(res.data?.message || 'Populated menu items successfully!');
          setFillModalMenu(null);
        },
        onError: (err) => toast.error(err.message || 'Failed to populate menu items.'),
      }),
  };

  const removeProductMutation = {
    ...baseRemoveProduct,
    mutate: (menuItemId) =>
      baseRemoveProduct.mutate(menuItemId, {
        onSuccess: () => {
          toast.success('Removed product from menu!');
          setEditingCell(null);
        },
        onError: (err) => toast.error(err.message || 'Failed to remove item.'),
      }),
  };

  const downloadCSVReport = () => {
    if (products.length === 0 || menus.length === 0) return;
    let csvContent = 'data:text/csv;charset=utf-8,';
    const headerRow = ['Product Name', 'Category', 'Prep Time', ...menus.map((m) => `"${m.name}"`)].join(',');
    csvContent += headerRow + '\r\n';

    products.forEach((p) => {
      const row = [
        `"${p.name.replace(/"/g, '""')}"`,
        `"${p.category?.name || 'General'}"`,
        `"${p.prepTime || '15 mins'}"`,
        ...menus.map((m) => {
          const item = matrix[p._id]?.[m._id];
          return item ? item.price : 'N/A';
        }),
      ];
      csvContent += row.join(',') + '\r\n';
    });

    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `Price_Matrix_Report_Page${currentPage}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('CSV Price Matrix report downloaded!');
  };

  const baseMenu = menus.find((m) => m.isBaseMenu);
  const basePriceForCell = editingCell && baseMenu ? matrix[editingCell.productId]?.[baseMenu._id]?.price : undefined;

  React.useEffect(() => {
    if (editingCell) {
      setEditPriceInput(
        editingCell.currentPrice !== undefined && editingCell.currentPrice !== ''
          ? String(editingCell.currentPrice)
          : ''
      );
    }
  }, [editingCell]);

  return (
    <div className="space-y-6">
      {/* Top Banner & Quick Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-surface border border-theme shadow-card flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-primary-light border border-primary-border text-primary flex items-center justify-center font-extrabold text-lg">
            {meta.total ?? products.length}
          </div>
          <div>
            <p className="text-xs font-semibold text-ink-muted uppercase tracking-wider">Total Products</p>
            <p className="text-sm font-bold text-ink">Catalog Dishes Compared</p>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-surface border border-theme shadow-card flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-surface-subtle border border-theme text-ink-secondary flex items-center justify-center font-extrabold text-lg">
            {menus.length}
          </div>
          <div>
            <p className="text-xs font-semibold text-ink-muted uppercase tracking-wider">Active Menus</p>
            <p className="text-sm font-bold text-ink">Channel Price Variants</p>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-surface border border-theme shadow-card flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-primary-light border border-primary-border text-primary flex items-center justify-center font-extrabold text-base">
            ★
          </div>
          <div>
            <p className="text-xs font-semibold text-ink-muted uppercase tracking-wider">Base Benchmark</p>
            <p className="text-sm font-bold text-ink">{baseMenu?.name || 'Standard Reference'}</p>
          </div>
        </div>
      </div>

      {/* Average Menu % Markup Summary Banner */}
      {baseMenu && menus.length > 1 && (
        <div className="p-3.5 rounded-2xl bg-surface-muted border border-theme flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 font-extrabold text-ink-secondary">
            <StarSolidIcon className="w-4 h-4 text-primary" />
            <span>Average Menu Markups vs Base ({baseMenu.name}):</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {menus.map((m) => {
              if (m.isBaseMenu) return null;
              let totalPct = 0;
              let count = 0;
              products.forEach((p) => {
                const baseP = matrix[p._id]?.[baseMenu._id]?.price;
                const targetP = matrix[p._id]?.[m._id]?.price;
                if (baseP !== undefined && targetP !== undefined && baseP > 0) {
                  totalPct += ((targetP - baseP) / baseP) * 100;
                  count++;
                }
              });
              const avg = count > 0 ? totalPct / count : 0;

              return (
                <span
                  key={m._id}
                  className="px-3 py-1 rounded-full bg-surface border border-theme text-[11px] font-bold flex items-center gap-1.5 shadow-card text-ink-secondary"
                >
                  <span className="text-ink-muted">{m.name}:</span>
                  <span className={`font-black ${avg > 0 ? 'text-primary font-extrabold' : avg < 0 ? 'text-danger' : 'text-ink-muted'}`}>
                    {avg > 0 ? `+${avg.toFixed(1)}%` : `${avg.toFixed(1)}%`}
                  </span>
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter & Toolbar Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 p-4 rounded-2xl bg-surface border border-theme shadow-card">
        <div className="relative w-full md:w-72">
          <MagnifyingGlassIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted z-10" />
          <Input
            type="text"
            value={searchTerm}
            onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
            placeholder="Search catalog products..."
            className="w-full pl-9 pr-4 py-2 text-xs bg-surface-muted border border-theme rounded-full"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto scrollbar-none py-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            rounded="full"
            onClick={() => { setSelectedCategory('ALL'); setCurrentPage(1); }}
            className={`px-3.5 py-1.5 text-xs font-bold whitespace-nowrap ${
              selectedCategory === 'ALL'
                ? 'bg-primary text-primary-contrast shadow-card hover:bg-primary-hover'
                : 'bg-surface text-ink-secondary hover:text-ink hover:bg-surface-muted border border-theme'
            }`}
          >
            All Categories
          </Button>
          {categories.map((cat) => (
            <Button
              key={cat._id || cat.id}
              type="button"
              variant="ghost"
              size="sm"
              rounded="full"
              onClick={() => { setSelectedCategory(cat._id); setCurrentPage(1); }}
              className={`px-3.5 py-1.5 text-xs font-bold whitespace-nowrap ${
                selectedCategory === cat._id
                  ? 'bg-primary text-primary-contrast shadow-card hover:bg-primary-hover'
                  : 'bg-surface text-ink-secondary hover:text-ink hover:bg-surface-muted border border-theme'
              }`}
            >
              {cat.name}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="p-1 bg-surface-subtle rounded-full border border-theme flex items-center gap-1 text-[11px] font-bold">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              rounded="full"
              onClick={() => setMatrixViewMode('COMBINED')}
              className={`px-3 py-1 text-[11px] ${
                matrixViewMode === 'COMBINED' ? 'bg-surface text-ink shadow-card' : 'text-ink-muted hover:text-ink'
              }`}
            >
              LKR + %
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              rounded="full"
              onClick={() => setMatrixViewMode('VARIANCE')}
              className={`px-3 py-1 text-[11px] ${
                matrixViewMode === 'VARIANCE' ? 'bg-primary text-primary-contrast shadow-card hover:bg-primary-hover' : 'text-ink-muted hover:text-ink'
              }`}
            >
              % Table
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              rounded="full"
              onClick={() => setMatrixViewMode('LKR')}
              className={`px-3 py-1 text-[11px] ${
                matrixViewMode === 'LKR' ? 'bg-surface text-ink shadow-card' : 'text-ink-muted hover:text-ink'
              }`}
            >
              LKR Only
            </Button>
          </div>

          {menus.length > 0 && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              rounded="full"
              onClick={() => {
                const firstNonBase = menus.find((m) => !m.isBaseMenu) || menus[0];
                setAdjustModalMenu(firstNonBase);
                setAdjustPercentage('15');
                setAdjustSourceMode('BASE_MENU');
              }}
              className="py-2 px-3.5 font-bold text-xs flex items-center justify-center gap-1.5 shadow-card"
            >
              <CalculatorIcon className="w-4 h-4 text-primary" />
              <span>% Bulk Adjust</span>
            </Button>
          )}

          <Button
            type="button"
            variant="secondary"
            size="sm"
            rounded="full"
            onClick={downloadCSVReport}
            className="font-bold flex items-center justify-center gap-2 shadow-card"
          >
            <ArrowDownTrayIcon className="w-4 h-4 text-ink-muted" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* Main Matrix Table */}
      <div className="bg-surface rounded-2xl border border-theme shadow-card overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center space-y-4">
            <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-sm font-semibold text-ink-muted">Fetching Paginated Price Matrix...</p>
          </div>
        ) : menus.length === 0 ? (
          <div className="p-12 text-center text-ink-muted">
            No menus created yet for this branch. Please create a menu first!
          </div>
        ) : products.length === 0 ? (
          <div className="p-12 text-center text-ink-muted">
            No catalog products matched your query.
          </div>
        ) : (
          <>
            <PriceMatrixTable
              menus={menus}
              products={products}
              matrix={matrix}
              baseMenu={baseMenu}
              matrixViewMode={matrixViewMode}
              onCellClick={setEditingCell}
              onAdjustMenu={(m) => {
                setAdjustModalMenu(m);
                setAdjustPercentage('15');
                setAdjustSourceMode('BASE_MENU');
              }}
              onFillMenu={(m) => {
                setFillModalMenu(m);
                setFillPercentage('15');
                setFillOverwrite(false);
              }}
            />

            <div className="px-6 py-4 border-t border-theme flex items-center justify-between text-xs text-ink-muted">
              <span>
                Showing {(currentPage - 1) * pageSize + 1} to{' '}
                {Math.min(currentPage * pageSize, meta.total || products.length)} of {meta.total || products.length} products
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                  disabled={currentPage === 1}
                  className="p-1.5 rounded-lg border border-theme disabled:opacity-40 hover:bg-surface-muted text-ink-secondary"
                >
                  <ChevronLeftIcon className="w-4 h-4" />
                </Button>
                <span className="font-semibold text-ink-secondary">
                  Page {currentPage} of {meta.totalPages || 1}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setCurrentPage((p) => Math.min(p + 1, meta.totalPages || 1))}
                  disabled={currentPage >= (meta.totalPages || 1)}
                  className="p-1.5 rounded-lg border border-theme disabled:opacity-40 hover:bg-surface-muted text-ink-secondary"
                >
                  <ChevronRightIcon className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </>
        )}
      </div>

      <PriceAdjustModal
        adjustModalMenu={adjustModalMenu}
        onClose={() => setAdjustModalMenu(null)}
        menus={menus}
        adjustPercentage={adjustPercentage}
        setAdjustPercentage={setAdjustPercentage}
        adjustSourceMode={adjustSourceMode}
        setAdjustSourceMode={setAdjustSourceMode}
        onAdjustSubmit={(e) => {
          e.preventDefault();
          const targetMenuId = adjustModalMenu?.id || adjustModalMenu?._id;
          if (!targetMenuId) return;
          adjustPriceMutation.mutate({
            menuId: parseInt(targetMenuId, 10),
            percentage: Number(adjustPercentage),
            sourceMode: adjustSourceMode,
          });
        }}
        isPending={adjustPriceMutation.isPending}
        onSelectMenu={setAdjustModalMenu}
      />

      <PriceFillModal
        fillModalMenu={fillModalMenu}
        onClose={() => setFillModalMenu(null)}
        menus={menus}
        fillPercentage={fillPercentage}
        setFillPercentage={setFillPercentage}
        fillOverwrite={fillOverwrite}
        setFillOverwrite={setFillOverwrite}
        onFillSubmit={(e) => {
          e.preventDefault();
          const targetMenuId = fillModalMenu?.id || fillModalMenu?._id;
          if (!targetMenuId) return;
          const pVal = Number(fillPercentage);
          confirm({
            title: fillOverwrite ? 'Overwrite Menu Prices' : 'Populate Missing Items',
            message: fillOverwrite
              ? `Populate "${fillModalMenu.name}" with a +${pVal}% markup and OVERWRITE existing prices?`
              : `Populate missing items into "${fillModalMenu.name}" with a +${pVal}% markup?`,
            confirmLabel: fillOverwrite ? 'Overwrite' : 'Populate',
            loadingLabel: 'Updating prices...',
            variant: fillOverwrite ? 'danger' : 'warning',
            onConfirm: async () => {
              await fillMissingMutation.mutateAsync({
                menuId: parseInt(targetMenuId, 10),
                percentage: pVal,
                overwriteExisting: fillOverwrite,
              });
            },
          });
        }}
        isPending={fillMissingMutation.isPending}
        onSelectMenu={setFillModalMenu}
      />

      <PriceEditCellModal
        editingCell={editingCell}
        onClose={() => setEditingCell(null)}
        editPriceInput={editPriceInput}
        setEditPriceInput={setEditPriceInput}
        basePriceForCell={basePriceForCell}
        baseMenu={baseMenu}
        onSavePrice={(e) => {
          e.preventDefault();
          const numPrice = Number(editPriceInput);
          if (isNaN(numPrice) || numPrice < 0) {
            toast.error('Please enter a valid price');
            return;
          }
          updatePriceMutation.mutate({
            menuItemId: editingCell.menuItemId,
            menuId: editingCell.menuId,
            productId: editingCell.productId,
            price: numPrice,
          });
        }}
        onRemoveItem={(menuItemId) => {
          confirm({
            title: 'Remove Product from Menu',
            message: `Remove "${editingCell.productName}" from "${editingCell.menuName}"?`,
            confirmLabel: 'Remove',
            loadingLabel: 'Removing...',
            variant: 'danger',
            onConfirm: async () => {
              await removeProductMutation.mutateAsync(menuItemId);
            },
          });
        }}
        isSaving={updatePriceMutation.isPending}
        isRemoving={removeProductMutation.isPending}
      />

      <PriceCreateMenuModal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        createFormData={createFormData}
        setCreateFormData={setCreateFormData}
        onSubmit={(e) => {
          e.preventDefault();
          createMenuMutation.mutate(createFormData);
        }}
        isSubmitting={createMenuMutation.isPending}
        menusCount={menus.length}
      />
      {confirmDialog}
    </div>
  );
};

export default PriceMatrixView;
