import React, { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useBranch } from '@/contexts/BranchContext';
import { useProductsUseCase } from '@/app/domain/products/use-products.use-case';
import { useCategoriesUseCase } from '@/app/domain/products/use-categories.use-case';
import { useCreateProductUseCase } from '@/app/domain/products/use-create-product.use-case';
import { useUpdateProductUseCase } from '@/app/domain/products/use-update-product.use-case';
import { useDeleteProductUseCase } from '@/app/domain/products/use-delete-product.use-case';
import { useFeaturedSectionsUseCase } from '@/app/domain/featured/use-featured-sections.use-case';
import { useUpdateFeaturedSectionUseCase } from '@/app/domain/featured/use-update-featured-section.use-case';
import { ProductViewModal } from '@/app/components/products/product-view-modal.component';
import { ProductFeatureModal } from '@/app/components/products/product-feature-modal.component';
import { ProductFormModal } from '@/app/components/products/product-form-modal.component';
import { ProductRecipeModal } from '@/app/components/products/product-recipe-modal.component';
import { ProductModifiersModal } from '@/app/components/products/product-modifiers-modal.component';
import { buildProductColumns } from '@/app/components/products/product-table-columns';
import { DataTable } from '@/atomic/obj.data-table';
import { useConfirmAction } from '@/atomic/obj.confirm-dialog';
import { Button } from '@/atomic/atm.button';
import { Input } from '@/atomic/atm.input';
import toast from 'react-hot-toast';
import type { ProductModel } from '@/app/models/product.model';
import { PlusIcon, ChevronLeftIcon, ChevronRightIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { extractValidationErrors } from '@/utils/errors';

export interface ProductsPageProps {
  embedded?: boolean;
}

export const ProductsPage: React.FC<ProductsPageProps> = ({ embedded = false }) => {
  const queryClient = useQueryClient();
  const { activeBranch } = useBranch();
  const { confirm, confirmDialog } = useConfirmAction();
  const branchId = String(activeBranch?._id || activeBranch?.id || '');

  // Modals state
  const [modalOpen, setModalOpen] = useState(false);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [featureModalOpen, setFeatureModalOpen] = useState(false);
  const [recipeModalOpen, setRecipeModalOpen] = useState(false);
  const [modifiersModalOpen, setModifiersModalOpen] = useState(false);

  // Selected item states
  const [editingProduct, setEditingProduct] = useState<ProductModel | null>(null);
  const [viewingProduct, setViewingProduct] = useState<ProductModel | null>(null);
  const [featuringProduct, setFeaturingProduct] = useState<ProductModel | null>(null);
  const [recipeProduct, setRecipeProduct] = useState<ProductModel | null>(null);
  const [modifiersProduct, setModifiersProduct] = useState<ProductModel | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Pagination & Filter state
  const [currentPage, setCurrentPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const pageSize = 10;

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>('');

  const [formData, setFormData] = useState({
    name: '',
    categoryId: '',
    description: '',
    prepTime: '15-20 mins',
    image: '',
    available: true,
    printStations: [] as string[],
  });

  const { categories } = useCategoriesUseCase({ branchId });
  const foodCategories = useMemo(
    () => categories.filter((c) => c.categoryType !== 'BEVERAGE'),
    [categories]
  );
  const { sections: featuredSections } = useFeaturedSectionsUseCase({ branchId });

  const { products, meta, isLoading } = useProductsUseCase({
    branchId,
    page: currentPage,
    limit: pageSize,
    search: searchTerm,
    productType: 'FOOD',
  });

  const { createProduct, isSubmitting: isCreating } = useCreateProductUseCase(branchId);
  const { updateProduct, isSubmitting: isUpdating } = useUpdateProductUseCase(branchId);
  const { deleteProduct } = useDeleteProductUseCase(branchId);
  const { updateSection } = useUpdateFeaturedSectionUseCase();

  const handleOpenEdit = (prod: ProductModel | null = null) => {
    setImageFile(null);
    setFieldErrors({});
    if (prod) {
      setEditingProduct(prod);
      setFormData({
        name: prod.name,
        categoryId: prod.categoryId || (prod as any).category?._id || '',
        description: prod.description || '',
        prepTime: prod.prepTime || '15-20 mins',
        image: prod.imageUrl || prod.image || '',
        available: prod.available,
        printStations: prod.printStations || [],
      });
      setImagePreview(prod.imageUrl || prod.image || '');
    } else {
      setEditingProduct(null);
      setFormData({
        name: '',
        categoryId: foodCategories[0]?.id || foodCategories[0]?._id || '',
        description: '',
        prepTime: '15-20 mins',
        image: '',
        available: true,
        printStations: [],
      });
      setImagePreview('');
    }
    setModalOpen(true);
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

  const handleClose = () => {
    setModalOpen(false);
    setViewModalOpen(false);
    setFeatureModalOpen(false);
    setEditingProduct(null);
    setViewingProduct(null);
    setFeaturingProduct(null);
    setFieldErrors({});
    setImageFile(null);
    setImagePreview('');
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
          printStations: formData.printStations,
          productType: editingProduct.productType || 'FOOD',
          imageFile: imageFile || undefined,
          imageUrl: !imageFile && formData.image ? formData.image : undefined,
        });
        toast.success('Product updated!');
      } else {
        await createProduct({
          branchId,
          name: formData.name,
          categoryId: formData.categoryId,
          description: formData.description,
          prepTime: formData.prepTime,
          available: formData.available,
          printStations: formData.printStations,
          productType: 'FOOD',
          imageFile: imageFile || undefined,
          imageUrl: !imageFile && formData.image ? formData.image : undefined,
        });
        toast.success('Product added to catalog!');
      }
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['ownerProducts'] });
      handleClose();
    } catch (err: any) {
      const valErrors = extractValidationErrors(err);
      if (Object.keys(valErrors).length > 0) {
        setFieldErrors(valErrors);
        toast.error('Please fix the errors shown below.');
      } else {
        toast.error(err?.message || 'Failed to save product.');
      }
    }
  };

  const handleDelete = (prod: ProductModel) => {
    confirm({
      title: 'Delete Product',
      message: `Are you sure you want to delete "${prod.name}"?`,
      confirmLabel: 'Delete',
      loadingLabel: 'Deleting...',
      variant: 'danger',
      successMessage: 'Product deleted.',
      errorMessage: 'Failed to delete product.',
      onConfirm: async () => {
        await deleteProduct({ productId: prod.id });
        queryClient.invalidateQueries({ queryKey: ['products'] });
        queryClient.invalidateQueries({ queryKey: ['ownerProducts'] });
      },
    });
  };

  const columns = buildProductColumns({
      featuredSections,
      onView: (p) => {
        setViewingProduct(p);
        setViewModalOpen(true);
      },
      onRecipe: (p) => {
        setRecipeProduct(p);
        setRecipeModalOpen(true);
      },
      onModifiers: (p) => {
        setModifiersProduct(p);
        setModifiersModalOpen(true);
      },
      onFeature: (p) => {
        setFeaturingProduct(p);
        setFeatureModalOpen(true);
      },
      onEdit: (p) => handleOpenEdit(p),
      onDelete: (p) => handleDelete(p),
    });

  return (
    <div className="space-y-6">
      {!embedded && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-2xl font-extrabold text-ink">
              Menu Products ({activeBranch?.name})
            </h2>
            <p className="text-sm text-ink-muted">Manage dishes, pricing, preparation standards, and recipes.</p>
          </div>
          <Button
            type="button"
            variant="primary"
            size="md"
            rounded="lg"
            onClick={() => handleOpenEdit(null)}
          >
            <PlusIcon className="w-4 h-4 stroke-[2.5]" />
            <span>Add Product</span>
          </Button>
        </div>
      )}

      {embedded && (
        <div className="flex justify-between items-center gap-4">
          <p className="text-xs font-semibold text-ink-muted">Catalog inventory items for {activeBranch?.name}.</p>
          <Button
            type="button"
            variant="primary"
            size="md"
            rounded="lg"
            onClick={() => handleOpenEdit(null)}
          >
            <PlusIcon className="w-4 h-4 stroke-[2.5]" />
            <span>Add Product</span>
          </Button>
        </div>
      )}

      <div className="relative max-w-sm w-full">
        <MagnifyingGlassIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none z-10" />
        <Input
          type="text"
          placeholder="Search products by name..."
          value={searchTerm}
          onChange={(e) => {
            setSearchTerm(e.target.value);
            setCurrentPage(1);
          }}
          className="pl-9 pr-4 py-2 rounded-full text-xs"
        />
      </div>

      <DataTable
        columns={columns}
        data={products}
        keyExtractor={(item) => String(item.id)}
        isLoading={isLoading}
        emptyMessage="No products found in catalog."
        onRowClick={(p) => {
          setViewingProduct(p);
          setViewModalOpen(true);
        }}
      />

      {meta.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-ink-muted pt-2">
          <span>
            Showing {(currentPage - 1) * pageSize + 1} - {Math.min(currentPage * pageSize, meta.total)} of {meta.total} products
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg border border-theme disabled:opacity-30 disabled:pointer-events-none"
            >
              <ChevronLeftIcon className="w-4 h-4" />
            </Button>
            <span className="font-bold text-ink-secondary">
              {currentPage} / {meta.totalPages}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={currentPage >= meta.totalPages}
              onClick={() => setCurrentPage((p) => Math.min(meta.totalPages, p + 1))}
              className="p-1.5 rounded-lg border border-theme disabled:opacity-30 disabled:pointer-events-none"
            >
              <ChevronRightIcon className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Modals */}
      <ProductFormModal
        branchId={branchId}
        isOpen={modalOpen}
        onClose={handleClose}
        editingProduct={editingProduct}
        formData={formData}
        setFormData={setFormData}
        categories={foodCategories}
        imageFile={imageFile}
        setImageFile={setImageFile}
        imagePreview={imagePreview}
        setImagePreview={setImagePreview}
        handleFileChange={handleFileChange}
        errors={fieldErrors}
        setErrors={setFieldErrors}
        onSubmit={handleSubmit}
        isSubmitting={isCreating || isUpdating}
      />
      <ProductViewModal
        isOpen={viewModalOpen}
        onClose={handleClose}
        product={viewingProduct}
        featuredSections={featuredSections}
        categories={categories}
        onOpenFeature={(p) => {
          setFeaturingProduct(p);
          setFeatureModalOpen(true);
        }}
        onOpenEdit={(p) => handleOpenEdit(p)}
      />
      <ProductFeatureModal
        isOpen={featureModalOpen}
        onClose={handleClose}
        product={featuringProduct}
        featuredSections={featuredSections}
        onToggleFeature={async (secId, ids) => {
          try {
            await updateSection({ sectionId: secId, products: ids });
            toast.success('Featured status updated!');
          } catch (err: any) {
            toast.error(err?.message || 'Failed to update featured banner.');
          }
        }}
      />
      {recipeModalOpen && recipeProduct && (
        <ProductRecipeModal
          isOpen={recipeModalOpen}
          onClose={() => {
            setRecipeModalOpen(false);
            setRecipeProduct(null);
          }}
          product={recipeProduct}
          branchId={branchId}
        />
      )}
      {modifiersModalOpen && modifiersProduct && (
        <ProductModifiersModal
          isOpen={modifiersModalOpen}
          onClose={() => {
            setModifiersModalOpen(false);
            setModifiersProduct(null);
          }}
          product={modifiersProduct}
          branchId={branchId}
        />
      )}
      {confirmDialog}
    </div>
  );
};

export default ProductsPage;
