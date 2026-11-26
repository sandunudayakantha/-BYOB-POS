import React, { useState, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/atomic/atm.button';
import { Badge } from '@/atomic/atm.badge';
import { SearchBar } from '@/atomic/mol.search-bar';
import { DataTable, type Column } from '@/atomic/obj.data-table';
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

  // Fetch products
  const { products, isLoading: isProductsLoading } = useProductsUseCase({
    branchId: String(branchId || ''),
    limit: 100,
  });

  // Fetch inventory items for recipe modal & bar rules
  const { items: inventoryItems } = useInventoryItemsUseCase({
    branchId: Number(branchId) || 0,
  });

  // Identify beverage categories (categories named Beverage, Drinks, Cocktails, Mocktails, Bar, Coffee, Tea, Beer, Wine, Brews)
  const beverageCategoryIds = useMemo(() => {
    return new Set(
      categories
        .filter((c) => {
          const name = c.name.toLowerCase();
          return (
            name.includes('beverage') ||
            name.includes('drink') ||
            name.includes('cocktail') ||
            name.includes('mocktail') ||
            name.includes('bar') ||
            name.includes('juice') ||
            name.includes('coffee') ||
            name.includes('tea') ||
            name.includes('spirit') ||
            name.includes('liquor') ||
            name.includes('soda') ||
            name.includes('brew') ||
            name.includes('wine') ||
            name.includes('beer') ||
            name.includes('shake') ||
            name.includes('smoothie')
          );
        })
        .map((c) => String(c.id || (c as any)._id))
    );
  }, [categories]);

  // Filter products that are beverages
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const catId = String(p.categoryId || (p as any).category_id || '');

      // Search match
      const matchesSearch =
        !searchTerm.trim() ||
        p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (p.description && p.description.toLowerCase().includes(searchTerm.toLowerCase()));

      // Category filter:
      // If user selected a specific category tab, match that category directly.
      if (selectedCategory !== 'ALL') {
        return catId === selectedCategory && matchesSearch;
      }

      // If viewing ALL, show items belonging to detected beverage categories,
      // or if no beverage categories exist in system, show all.
      const isBeverageCategory = beverageCategoryIds.size === 0 || beverageCategoryIds.has(catId);
      return isBeverageCategory && matchesSearch;
    });
  }, [products, beverageCategoryIds, searchTerm, selectedCategory]);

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
      });
      setImagePreview(prod.imageUrl || prod.image || '');
    } else {
      setEditingProduct(null);
      // Pre-select category: if a specific category is selected, use it.
      // Else find the first beverage category, or fallback to first category.
      let initialCat: string;
      if (selectedCategory !== 'ALL') {
        initialCat = selectedCategory;
      } else {
        const firstBevCat = categories.find((c) => beverageCategoryIds.has(String(c.id || (c as any)._id)));
        initialCat = String(firstBevCat?.id || (firstBevCat as any)?._id || categories[0]?.id || (categories[0] as any)?._id || '');
      }

      setFormData({
        name: '',
        categoryId: initialCat,
        description: '',
        prepTime: '2-5 mins',
        image: '',
        available: true,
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
          imageFile: imageFile || undefined,
          imageUrl: !imageFile && formData.image ? formData.image : undefined,
        });
        toast.success('Beverage updated!');
      } else {
        await createProduct({
          branchId,
          name: formData.name,
          categoryId: formData.categoryId,
          description: formData.description,
          prepTime: formData.prepTime,
          available: formData.available,
          imageFile: imageFile || undefined,
          imageUrl: !imageFile && formData.image ? formData.image : undefined,
        });
        toast.success('Beverage added to catalog!');
      }
      queryClient.invalidateQueries({ queryKey: ['branchProductsAll', branchId] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['ownerProducts'] });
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

  const handleDeleteProduct = async (prod: ProductModel) => {
    if (!window.confirm(`Delete ${prod.name}?`)) return;
    try {
      await deleteProduct({ productId: prod.id });
      toast.success('Beverage deleted.');
      queryClient.invalidateQueries({ queryKey: ['branchProductsAll', branchId] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['ownerProducts'] });
    } catch (err: any) {
      toast.error(err?.message || 'Failed to delete beverage.');
    }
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
            rounded="full"
            onClick={() => setIsBarRulesModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 font-bold text-xs"
          >
            <AdjustmentsHorizontalIcon className="w-4 h-4 stroke-[2.5]" />
            <span>Global Bottle Opening Rules ({barRules.length})</span>
          </Button>

          <Button
            type="button"
            variant="primary"
            rounded="full"
            onClick={() => handleOpenAddBeverage(null)}
            className="flex items-center gap-2 px-4 py-2.5 font-bold text-xs shadow-none"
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
                : 'bg-white text-slate-600 border border-slate-200 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            All Beverages ({filteredProducts.length})
          </Button>
          {categories
            .filter((c) => beverageCategoryIds.size === 0 || beverageCategoryIds.has(String(c.id || (c as any)._id)))
            .map((cat) => {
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
                product.recipeItemCount && product.recipeItemCount > 0 ? (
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
              align: 'center',
              render: (product) => (
                <div className="flex items-center justify-center gap-1.5">
                  <Button
                    type="button"
                    variant="soft-primary"
                    size="sm"
                    onClick={() => setSelectedProductForRecipe(product)}
                  >
                    <BookOpenIcon className="w-3.5 h-3.5 text-primary" />
                    <span>Mixology Recipe</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleOpenAddBeverage(product)}
                    className="w-7 h-7 p-0 flex items-center justify-center rounded-lg border border-theme text-ink-secondary hover:bg-surface-hover shrink-0"
                    title="Edit Beverage Details"
                  >
                    <PencilIcon className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDeleteProduct(product)}
                    className="w-7 h-7 p-0 flex items-center justify-center rounded-lg border border-danger-border text-danger hover:bg-danger-bg/40 shrink-0"
                    title="Delete Beverage"
                  >
                    <TrashIcon className="w-3.5 h-3.5" />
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
          isOpen={isBeverageModalOpen}
          onClose={handleCloseModal}
          editingProduct={editingProduct}
          formData={formData}
          setFormData={setFormData}
          categories={categories}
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
    </div>
  );
};
