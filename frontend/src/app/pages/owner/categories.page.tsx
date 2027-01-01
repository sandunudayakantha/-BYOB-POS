import React, { useState, useMemo } from 'react';
import { useBranch } from '@/contexts/BranchContext';
import { useCategoriesUseCase } from '@/app/domain/products/use-categories.use-case';
import { useCreateCategoryUseCase } from '@/app/domain/products/use-create-category.use-case';
import { useUpdateCategoryUseCase } from '@/app/domain/products/use-update-category.use-case';
import { useDeleteCategoryUseCase } from '@/app/domain/products/use-delete-category.use-case';
import { buildCategoryColumns } from '@/app/components/categories/category-table-columns';
import { CategoryFormModal } from '@/app/components/categories/category-form-modal.component';
import { DataTable } from '@/atomic/obj.data-table';
import { useConfirmAction } from '@/atomic/obj.confirm-dialog';
import { Button } from '@/atomic/atm.button';
import { Input } from '@/atomic/atm.input';
import toast from 'react-hot-toast';
import type { CategoryModel, CategoryType } from '@/app/models/product.model';
import { PlusIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline';

export interface CategoriesPageProps {
  embedded?: boolean;
}

export const CategoriesPage: React.FC<CategoriesPageProps> = ({ embedded = false }) => {
  const { activeBranch } = useBranch();
  const { confirm, confirmDialog } = useConfirmAction();
  const branchId = String(activeBranch?._id || activeBranch?.id || '');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryModel | null>(null);
  const [formData, setFormData] = useState<{
    name: string;
    sortOrder: number;
    categoryType: CategoryType;
  }>({ name: '', sortOrder: 0, categoryType: 'FOOD' });
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'FOOD' | 'BEVERAGE'>('ALL');

  const { categories, isLoading } = useCategoriesUseCase({ branchId });
  const { createCategory, isSubmitting: isCreating } = useCreateCategoryUseCase();
  const { updateCategory, isSubmitting: isUpdating } = useUpdateCategoryUseCase();
  const { deleteCategory } = useDeleteCategoryUseCase();

  const handleOpen = (cat: CategoryModel | null = null) => {
    if (cat) {
      setEditingCategory(cat);
      setFormData({
        name: cat.name,
        sortOrder: cat.displayOrder ?? 0,
        categoryType: cat.categoryType || 'BOTH',
      });
    } else {
      setEditingCategory(null);
      setFormData({
        name: '',
        sortOrder: 0,
        categoryType: typeFilter === 'BEVERAGE' ? 'BEVERAGE' : 'FOOD',
      });
    }
    setModalOpen(true);
  };

  const handleClose = () => {
    setModalOpen(false);
    setEditingCategory(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingCategory) {
        await updateCategory({
          categoryId: editingCategory.id,
          name: formData.name,
          sortOrder: formData.sortOrder,
          categoryType: formData.categoryType,
        });
        toast.success('Category updated!');
      } else {
        await createCategory({
          branchId,
          name: formData.name,
          sortOrder: formData.sortOrder,
          categoryType: formData.categoryType,
        });
        toast.success('Category created!');
      }
      handleClose();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save category.');
    }
  };

  const handleDelete = (cat: CategoryModel) => {
    confirm({
      title: 'Delete Category',
      message: `Are you sure you want to delete "${cat.name}"?`,
      confirmLabel: 'Delete',
      loadingLabel: 'Deleting...',
      variant: 'danger',
      successMessage: 'Category deleted.',
      errorMessage: 'Failed to delete category.',
      onConfirm: async () => {
        await deleteCategory({ categoryId: cat.id });
      },
    });
  };

  const filteredCategories = useMemo(() => {
    return categories.filter((c) => {
      const matchesSearch =
        !searchTerm.trim() || c.name.toLowerCase().includes(searchTerm.toLowerCase());
      if (!matchesSearch) return false;
      if (typeFilter === 'FOOD') {
        return c.categoryType === 'FOOD' || c.categoryType === 'BOTH';
      }
      if (typeFilter === 'BEVERAGE') {
        return c.categoryType === 'BEVERAGE' || c.categoryType === 'BOTH';
      }
      return true;
    });
  }, [categories, searchTerm, typeFilter]);

  const columns = buildCategoryColumns({
    onEdit: (cat) => handleOpen(cat),
    onDelete: (cat) => handleDelete(cat),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          {!embedded && (
            <>
              <h2 className="text-2xl font-extrabold text-ink">
                Menu Categories ({activeBranch?.name})
              </h2>
              <p className="text-sm text-ink-muted">
                Organize products into groups for customer navigation.
              </p>
            </>
          )}
          {embedded && (
            <p className="text-xs font-semibold text-ink-muted">
              Customer navigation groups (e.g. Appetizers, Mains, Drinks) for {activeBranch?.name}.
            </p>
          )}
        </div>
        <Button
          type="button"
          variant="primary"
          size="md"
          rounded="lg"
          onClick={() => handleOpen()}
        >
          <PlusIcon className="w-4 h-4 stroke-[2.5]" />
          <span>Add Category</span>
        </Button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant={typeFilter === 'ALL' ? 'primary' : 'outline'}
            size="sm"
            rounded="full"
            onClick={() => setTypeFilter('ALL')}
          >
            All ({categories.length})
          </Button>
          <Button
            type="button"
            variant={typeFilter === 'FOOD' ? 'primary' : 'outline'}
            size="sm"
            rounded="full"
            onClick={() => setTypeFilter('FOOD')}
          >
            Food ({categories.filter((c) => c.categoryType === 'FOOD' || c.categoryType === 'BOTH').length})
          </Button>
          <Button
            type="button"
            variant={typeFilter === 'BEVERAGE' ? 'primary' : 'outline'}
            size="sm"
            rounded="full"
            onClick={() => setTypeFilter('BEVERAGE')}
          >
            Beverages ({categories.filter((c) => c.categoryType === 'BEVERAGE' || c.categoryType === 'BOTH').length})
          </Button>
        </div>

        <div className="relative max-w-sm w-full">
          <MagnifyingGlassIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none z-10" />
          <Input
            type="text"
            placeholder="Search categories by name..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 pr-4 py-2 rounded-full text-xs"
          />
        </div>
      </div>

      <DataTable
        columns={columns}
        data={filteredCategories}
        keyExtractor={(item) => String(item.id)}
        isLoading={isLoading}
        emptyMessage="No categories created yet."
      />

      <CategoryFormModal
        isOpen={modalOpen}
        onClose={handleClose}
        editingCategory={editingCategory}
        formData={formData}
        setFormData={setFormData}
        onSubmit={handleSubmit}
        isSubmitting={isCreating || isUpdating}
      />
      {confirmDialog}
    </div>
  );
};

export default CategoriesPage;
