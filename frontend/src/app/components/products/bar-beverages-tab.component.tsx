import React, { useState, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/atomic/atm.button';
import { Badge } from '@/atomic/atm.badge';
import { SearchBar } from '@/atomic/mol.search-bar';
import { DataTable, type Column } from '@/atomic/obj.data-table';
import { useConfirmAction } from '@/atomic/obj.confirm-dialog';
import { BeverageRecipeModal } from './beverage-recipe-modal.component';
import { BarDispenseRulesModal } from '@/app/components/inventory/bar-dispense-rules-modal.component';
import { ProductFormModal } from '@/app/components/products/product-form-modal.component';
import { useBarDispenseRulesUseCase } from '@/app/domain/inventory/use-bar-rules.use-case';
import { useInventoryItemsUseCase } from '@/app/domain/inventory/use-inventory-items.use-case';
import { useCategoriesUseCase } from '@/app/domain/products/use-categories.use-case';
import { useProductsUseCase } from '@/app/domain/products/use-products.use-case';
import { useCreateProductUseCase } from '@/app/domain/products/use-create-product.use-case';
import { useUpdateProductUseCase } from '@/app/domain/products/use-update-product.use-case';
import { useDeleteProductUseCase } from '@/app/domain/products/use-delete-product.use-case';
import { extractValidationErrors } from '@/utils/errors';
import toast from 'react-hot-toast';
import type { ProductModel } from '@/app/models/product.model';
import {
  BeakerIcon,
  AdjustmentsHorizontalIcon,
  BookOpenIcon,
  CheckCircleIcon,
  PlusIcon,
  PencilIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';

export interface BarBeveragesTabProps {
  branchId: string;
}

export const BarBeveragesTab: React.FC<BarBeveragesTabProps> = ({ branchId }) => {
  const queryClient = useQueryClient();
  const { confirm, confirmDialog } = useConfirmAction();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedProductForRecipe, setSelectedProductForRecipe] = useState<ProductModel | null>(null);
  const [isBarRulesModalOpen, setIsBarRulesModalOpen] = useState(false);

  // Add / Edit Beverage Modal State
  const [isBeverageModalOpen, setIsBeverageModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductModel | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>('');
  const [formData, setFormData] = useState({
    name: '',
    categoryId: '',
    description: '',
    prepTime: '2-5 mins',
    image: '',
    available: true,
    requiresRecipe: true,
    printStations: [] as string[],
  });

  // Queries
  const { categories } = useCategoriesUseCase({ branchId });
  const {
    rules: barRules,
    createRule,
    updateRule,
    deleteRule,
    isCreating,
    isUpdating,
  } = useBarDispenseRulesUseCase(branchId);

  // Mutations
  const { createProduct, isSubmitting: isCreatingProduct } = useCreateProductUseCase(branchId);
  const { updateProduct, isSubmitting: isUpdatingProduct } = useUpdateProductUseCase(branchId);
  const { deleteProduct } = useDeleteProductUseCase(branchId);

  // Fetch products (explicitly filtered to BEVERAGE)
  const { products, isLoading: isProductsLoading } = useProductsUseCase({
    branchId: String(branchId || ''),
    limit: 100,
    productType: 'BEVERAGE',
  });

  // Fetch inventory items for recipe modal & bar rules
  const { items: inventoryItems } = useInventoryItemsUseCase({
    branchId: Number(branchId) || 0,
  });

  // Categories eligible for beverages (explicitly BEVERAGE or BOTH)
  const beverageCategories = useMemo(() => {
    return categories.filter((c) => c.categoryType === 'BEVERAGE' || c.categoryType === 'BOTH');
  }, [categories]);

  // Category filter pills: show dedicated BEVERAGE categories or categories that currently contain beverage items
  const beverageFilterPills = useMemo(() => {
    const productCatIds = new Set(
      products.map((p) => String(p.categoryId || (p as any).category_id || ''))
    );
    return categories.filter(
      (c) => c.categoryType === 'BEVERAGE' || productCatIds.has(String(c.id || (c as any)._id))
    );
  }, [categories, products]);

  // Filter beverage products by selected category pill and search term
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const catId = String(p.categoryId || (p as any).category_id || '');
      const matchesSearch =
        !searchTerm.trim() ||
        p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (p.description && p.description.toLowerCase().includes(searchTerm.toLowerCase()));

      if (selectedCategory !== 'ALL') {
        return catId === selectedCategory && matchesSearch;
      }

      return matchesSearch;
    });
  }, [products, searchTerm, selectedCategory]);

  const handleOpenAddBeverage = (prod: ProductModel | null = null) => {
    setImageFile(null);
    setFieldErrors({});
    if (prod) {
      setEditingProduct(prod);
      setFormData({
        name: prod.name,
        categoryId: prod.categoryId || (prod as any).category_id || '',
        description: prod.description || '',
        prepTime: prod.prepTime || '2-5 mins',
        image: prod.imageUrl || prod.image || '',
        available: prod.available,
        requiresRecipe: prod.requiresRecipe ?? true,
        printStations: prod.printStations || [],
      });
      setImagePreview(prod.imageUrl || prod.image || '');
    } else {
      setEditingProduct(null);
      // Pre-select category: if a specific category pill is selected, use it.
      // Else find the first dedicated BEVERAGE category, or leave empty ('') so backend auto-creates "Beverages".
      let initialCat: string;
      if (selectedCategory !== 'ALL') {
        initialCat = selectedCategory;
      } else {
        const firstBevCat = categories.find((c) => c.categoryType === 'BEVERAGE');
        initialCat = firstBevCat ? String(firstBevCat.id || (firstBevCat as any)._id) : '';
      }

      setFormData({
        name: '',
        categoryId: initialCat,
        description: '',
        prepTime: '2-5 mins',
        image: '',
        available: true,
        requiresRecipe: true,
        printStations: [],
      });
      setImagePreview('');
    }
    setIsBeverageModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsBeverageModalOpen(false);
    setEditingProduct(null);
    setFieldErrors({});
    setImageFile(null);
    setImagePreview('');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        toast.error('File size exceeds 5MB limit.');
        return;
      }
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    try {
      if (editingProduct) {
        await updateProduct({
          productId: editingProduct.id,
          name: formData.name,
          categoryId: formData.categoryId,
          description: formData.description,
          prepTime: formData.prepTime,
          available: formData.available,
          requiresRecipe: formData.requiresRecipe,
          printStations: formData.printStations,
          productType: 'BEVERAGE',
          imageFile: imageFile || undefined,
          imageUrl: !imageFile && formData.image ? formData.image : undefined,
        });
        toast.success('Beverage updated!');
      } else {
        await createProduct({
          branchId,
          name: formData.name,
          categoryId: formData.categoryId || undefined,
          description: formData.description,
          prepTime: formData.prepTime,
          available: formData.available,
          requiresRecipe: formData.requiresRecipe,
          printStations: formData.printStations,
          productType: 'BEVERAGE',
          imageFile: imageFile || undefined,
          imageUrl: !imageFile && formData.image ? formData.image : undefined,
        });
        toast.success('Beverage added to catalog!');
      }
      queryClient.invalidateQueries({ queryKey: ['branchProductsAll', branchId] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['ownerProducts'] });
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      handleCloseModal();
    } catch (err: any) {
      const valErrors = extractValidationErrors(err);
      if (Object.keys(valErrors).length > 0) {
        setFieldErrors(valErrors);
        toast.error('Please fix the errors shown below.');
      } else {
        toast.error(err?.message || 'Failed to save beverage.');
      }
    }
  };

  const handleDeleteProduct = (prod: ProductModel) => {
    confirm({
      title: 'Delete Beverage',
      message: `Are you sure you want to delete "${prod.name}"?`,
      confirmLabel: 'Delete',
      loadingLabel: 'Deleting...',
      variant: 'danger',
      successMessage: 'Beverage deleted.',
      errorMessage: 'Failed to delete beverage.',
      onConfirm: async () => {
        await deleteProduct({ productId: prod.id });
        queryClient.invalidateQueries({ queryKey: ['branchProductsAll', branchId] });
        queryClient.invalidateQueries({ queryKey: ['products'] });
        queryClient.invalidateQueries({ queryKey: ['ownerProducts'] });
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Bar Rules Callout */}
      <div className="p-6 rounded-2xl bg-primary-light/70 border border-primary-border flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-xl bg-primary/10 text-primary">
              <BeakerIcon className="w-5 h-5" />
            </span>
            <h3 className="text-xl font-extrabold text-ink">
              Bar & Mixology Recipe Studio
            </h3>
          </div>
          <p className="text-xs text-ink-secondary max-w-2xl">
            Separate recipe workspace for cocktails, mocktails, single/double shots, and mixers. Global Bar Dispense Rules automatically determine which bottle capacity (e.g. 1L vs 500ml) opens during POS billing.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start md:self-auto shrink-0 flex-wrap">
          <Button
            type="button"
            variant="secondary"
            size="md"
            rounded="lg"
            onClick={() => setIsBarRulesModalOpen(true)}
          >
            <AdjustmentsHorizontalIcon className="w-4 h-4 stroke-[2.5]" />
            <span>Global Bottle Opening Rules ({barRules.length})</span>
          </Button>

          <Button
            type="button"
            variant="primary"
            size="md"
            rounded="lg"
            onClick={() => handleOpenAddBeverage(null)}
          >
            <PlusIcon className="w-4 h-4 stroke-[2.5]" />
            <span>Add Beverage / Drink</span>
          </Button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            rounded="full"
            onClick={() => setSelectedCategory('ALL')}
            className={`px-3.5 py-1.5 text-xs font-bold whitespace-nowrap ${
              selectedCategory === 'ALL'
                ? 'bg-slate-900 text-white shadow-sm hover:bg-slate-800'
                : 'bg-surface text-ink-secondary border border-theme hover:text-ink hover:bg-surface-muted'
            }`}
          >
            All Beverages ({filteredProducts.length})
          </Button>
          {beverageFilterPills.map((cat) => {
              const catId = String(cat.id || (cat as any)._id);
              const isSelected = selectedCategory === catId;
              return (
                <Button
                  key={catId}
                  type="button"
                  variant="ghost"
                  size="sm"
                  rounded="full"
                  onClick={() => setSelectedCategory(catId)}
                  className={`px-3.5 py-1.5 text-xs font-bold whitespace-nowrap ${
                    isSelected
                      ? 'bg-primary text-primary-contrast shadow-card hover:bg-primary-hover'
                      : 'bg-surface text-ink-secondary border border-theme hover:text-ink hover:bg-surface-muted'
                  }`}
                >
                  {cat.name}
                </Button>
              );
            })}
        </div>

        {/* Search */}
        <SearchBar
          value={searchTerm}
          onChange={setSearchTerm}
          onClear={() => setSearchTerm('')}
          placeholder="Search cocktails, mocktails, shots..."
          className="max-w-xs w-full"
        />
      </div>

      {/* Unified Atomic DataTable */}
      <DataTable
        columns={
          [
            {
              key: 'name',
              header: 'Beverage / Drink',
              render: (product) => (
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-primary-light text-primary flex items-center justify-center shrink-0 border border-primary-border font-bold overflow-hidden">
                    {product.imageUrl || product.image ? (
                      <img
                        src={product.imageUrl || product.image}
                        alt={product.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      '🍹'
                    )}
                  </div>
                  <div>
                    <span className="font-bold text-ink block">{product.name}</span>
                    <span className="text-[11px] text-ink-muted line-clamp-1">
                      {product.description || 'Bar signature drink'}
                    </span>
                  </div>
                </div>
              ),
            },
            {
              key: 'category',
              header: 'Category',
              render: (product) => {
                const cat = categories.find(
                  (c) =>
                    String(c.id || (c as any)._id) ===
                    String(product.categoryId || (product as any).category_id)
                );
                return (
                  <Badge variant="default" size="sm">
                    {cat?.name || 'Beverage'}
                  </Badge>
                );
              },
            },
            {
              key: 'price',
              header: 'Selling Price',
              align: 'right',
              render: (product) => {
                const price = Number(product.price || (product as any).selling_price || 0);
                return <span className="font-extrabold text-ink">Rs. {price.toFixed(2)}</span>;
              },
            },
            {
              key: 'recipe',
              header: 'Mixology Recipe',
              align: 'center',
              render: (product) =>
                product.requiresRecipe === false ? (
                  <Badge variant="neutral" size="sm">
                    Direct Sale
                  </Badge>
                ) : product.recipeItemCount && product.recipeItemCount > 0 ? (
                  <Badge variant="success" size="sm" className="gap-1">
                    <CheckCircleIcon className="w-3.5 h-3.5 text-success" />
                    {product.recipeItemCount} Pour Ingredients
                  </Badge>
                ) : (
                  <span className="text-xs text-ink-muted">No recipe defined</span>
                ),
            },
            {
              key: 'actions',
              header: 'Action',
              align: 'right',
              render: (product) => (
                <div className="flex items-center justify-end gap-1.5">
                  {product.requiresRecipe !== false && (
                    <Button
                      type="button"
                      variant="soft-primary"
                      size="sm"
                      onClick={() => setSelectedProductForRecipe(product)}
                    >
                      <BookOpenIcon className="w-3.5 h-3.5 text-primary" />
                      <span>Mixology Recipe</span>
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    rounded="lg"
                    onClick={() => handleOpenAddBeverage(product)}
                    className="w-8 h-8 p-0 flex items-center justify-center border border-theme text-ink-secondary hover:bg-surface-hover hover:text-ink shrink-0"
                    title="Edit Beverage Details"
                  >
                    <PencilIcon className="w-4 h-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    rounded="lg"
                    onClick={() => handleDeleteProduct(product)}
                    className="w-8 h-8 p-0 flex items-center justify-center border border-danger-border text-danger hover:bg-danger-bg shrink-0"
                    title="Delete Beverage"
                  >
                    <TrashIcon className="w-4 h-4" />
                  </Button>
                </div>
              ),
            },
          ] as Column<ProductModel>[]
        }
        data={filteredProducts}
        keyExtractor={(product) => String(product.id || (product as any)._id)}
        isLoading={isProductsLoading}
        emptyMessage="No beverage items found. Add drinks in categories like Mocktails, Cocktails, or Bar Drinks."
      />

      {/* Global Bar Dispense Rules Modal */}
      {isBarRulesModalOpen && (
        <BarDispenseRulesModal
          isOpen={isBarRulesModalOpen}
          branchId={branchId}
          rules={barRules}
          inventoryItems={inventoryItems}
          onClose={() => setIsBarRulesModalOpen(false)}
          onCreateRule={createRule}
          onUpdateRule={updateRule}
          onDeleteRule={deleteRule}
          isCreating={isCreating}
          isUpdating={isUpdating}
        />
      )}

      {/* Dedicated Beverage Recipe Modal */}
      {selectedProductForRecipe && (
        <BeverageRecipeModal
          isOpen={Boolean(selectedProductForRecipe)}
          onClose={() => setSelectedProductForRecipe(null)}
          product={selectedProductForRecipe}
          branchId={branchId}
          inventoryItems={inventoryItems}
          barRules={barRules}
        />
      )}

      {/* Product Form Modal (Add / Edit Beverage) */}
      {isBeverageModalOpen && (
        <ProductFormModal
          title={editingProduct ? 'Edit Beverage' : 'Add New Beverage / Drink'}
          namePlaceholder="e.g. Classic Mojito, Old Fashioned, Iced Americano"
          branchId={branchId}
          showMixologyToggle
          allowAutoCategory={!editingProduct}
          autoCategoryLabel='Auto-create "Beverages" Category'
          isOpen={isBeverageModalOpen}
          onClose={handleCloseModal}
          editingProduct={editingProduct}
          formData={formData}
          setFormData={setFormData}
          categories={beverageCategories}
          imageFile={imageFile}
          setImageFile={setImageFile}
          imagePreview={imagePreview}
          setImagePreview={setImagePreview}
          handleFileChange={handleFileChange}
          errors={fieldErrors}
          setErrors={setFieldErrors}
          onSubmit={handleSubmit}
          isSubmitting={isCreatingProduct || isUpdatingProduct}
        />
      )}
      {confirmDialog}
    </div>
  );
};
