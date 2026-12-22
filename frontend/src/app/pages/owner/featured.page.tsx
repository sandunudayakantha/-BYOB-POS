import React, { useState, useMemo } from 'react';
import { useBranch } from '@/contexts/BranchContext';
import { useFeaturedSectionsUseCase } from '@/app/domain/featured/use-featured-sections.use-case';
import { useCreateFeaturedSectionUseCase } from '@/app/domain/featured/use-create-featured-section.use-case';
import { useUpdateFeaturedSectionUseCase } from '@/app/domain/featured/use-update-featured-section.use-case';
import { useDeleteFeaturedSectionUseCase } from '@/app/domain/featured/use-delete-featured-section.use-case';
import { useProductsUseCase } from '@/app/domain/products/use-products.use-case';
import { buildFeaturedColumns } from '@/app/components/featured/featured-table-columns';
import { FeaturedFormModal } from '@/app/components/featured/featured-form-modal.component';
import { FeaturedProductsManagerModal } from '@/app/components/featured/featured-products-manager-modal.component';
import { DataTable } from '@/atomic/obj.data-table';
import { useConfirmAction } from '@/atomic/obj.confirm-dialog';
import { Button } from '@/atomic/atm.button';
import toast from 'react-hot-toast';
import type { FeaturedSectionModel } from '@/app/models/featured.model';
import { PlusIcon } from '@heroicons/react/24/outline';

export const FeaturedPage: React.FC = () => {
  const { activeBranch } = useBranch();
  const { confirm, confirmDialog } = useConfirmAction();
  const branchId = String(activeBranch?._id || activeBranch?.id || '');

  const [modalOpen, setModalOpen] = useState(false);
  const [productsModalOpen, setProductsModalOpen] = useState(false);
  const [editingSection, setEditingSection] = useState<FeaturedSectionModel | null>(null);

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    products: [] as (number | string)[],
    startDate: '',
    endDate: '',
    isActive: true,
  });

  const { sections, isLoading } = useFeaturedSectionsUseCase({ branchId });
  const { products: allProducts } = useProductsUseCase({ branchId, limit: 1000 });

  const { createSection, isSubmitting: isCreating } = useCreateFeaturedSectionUseCase();
  const { updateSection, isSubmitting: isUpdating } = useUpdateFeaturedSectionUseCase();
  const { deleteSection } = useDeleteFeaturedSectionUseCase();

  const handleOpenEdit = (sec: FeaturedSectionModel | null = null) => {
    if (sec) {
      setEditingSection(sec);
      setFormData({
        title: sec.title,
        description: sec.description || '',
        products: sec.products || [],
        startDate: sec.startDate ? sec.startDate.slice(0, 10) : '',
        endDate: sec.endDate ? sec.endDate.slice(0, 10) : '',
        isActive: sec.isActive,
      });
    } else {
      setEditingSection(null);
      setFormData({
        title: "Chef's Recommendation",
        description: 'Special dishes recommended by our head chef.',
        products: [],
        startDate: '',
        endDate: '',
        isActive: true,
      });
    }
    setModalOpen(true);
  };

  const handleOpenProducts = (sec: FeaturedSectionModel) => {
    setEditingSection(sec);
    setFormData({
      title: sec.title,
      description: sec.description || '',
      products: sec.products || [],
      startDate: sec.startDate ? sec.startDate.slice(0, 10) : '',
      endDate: sec.endDate ? sec.endDate.slice(0, 10) : '',
      isActive: sec.isActive,
    });
    setProductsModalOpen(true);
  };

  const handleClose = () => {
    setModalOpen(false);
    setProductsModalOpen(false);
    setEditingSection(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingSection) {
        await updateSection({
          sectionId: editingSection.id,
          title: formData.title,
          description: formData.description,
          products: formData.products,
          startDate: formData.startDate,
          endDate: formData.endDate,
          isActive: formData.isActive,
        });
        toast.success('Featured banner updated!');
      } else {
        await createSection({
          branchId,
          title: formData.title,
          description: formData.description,
          products: formData.products,
          startDate: formData.startDate,
          endDate: formData.endDate,
          isActive: formData.isActive,
        });
        toast.success('Featured banner created!');
      }
      handleClose();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save section.');
    }
  };

  const handleDelete = (sec: FeaturedSectionModel) => {
    confirm({
      title: 'Delete Featured Banner',
      message: `Are you sure you want to delete "${sec.title}"?`,
      confirmLabel: 'Delete',
      loadingLabel: 'Deleting...',
      variant: 'danger',
      successMessage: 'Featured banner deleted.',
      errorMessage: 'Failed to delete section.',
      onConfirm: async () => {
        await deleteSection({ sectionId: sec.id });
      },
    });
  };

  const handleToggleStatus = (sec: FeaturedSectionModel) => {
    const deactivating = sec.isActive;
    confirm({
      title: deactivating ? 'Deactivate Banner' : 'Activate Banner',
      message: deactivating
        ? `Deactivate "${sec.title}"? It will be hidden from the customer QR menu.`
        : `Activate "${sec.title}" on the customer QR menu?`,
      confirmLabel: deactivating ? 'Deactivate' : 'Activate',
      loadingLabel: deactivating ? 'Deactivating...' : 'Activating...',
      variant: 'warning',
      successMessage: deactivating ? 'Featured banner deactivated.' : 'Featured banner activated!',
      errorMessage: 'Failed to toggle status.',
      onConfirm: async () => {
        await updateSection({
          sectionId: sec.id,
          isActive: !sec.isActive,
        });
      },
    });
  };

  const handleToggleProduct = (pId: number | string, pName: string) => {
    if (!editingSection) return;
    const isSelected = formData.products.map(String).includes(String(pId));
    const nextProducts = isSelected
      ? formData.products.filter((id) => String(id) !== String(pId))
      : [...formData.products, pId];

    confirm({
      title: isSelected ? 'Remove Product from Banner' : 'Add Product to Banner',
      message: isSelected
        ? `Remove "${pName}" from "${editingSection.title}"?`
        : `Add "${pName}" to "${editingSection.title}"?`,
      confirmLabel: isSelected ? 'Remove' : 'Add',
      loadingLabel: 'Updating...',
      variant: isSelected ? 'danger' : 'warning',
      successMessage: 'Banner products updated!',
      errorMessage: 'Failed to update banner products.',
      onConfirm: async () => {
        await updateSection({
          sectionId: editingSection.id,
          products: nextProducts,
        });
        setFormData((prev) => ({ ...prev, products: nextProducts }));
      },
    });
  };

  const columns = useMemo(() => {
    return buildFeaturedColumns({
      onOpenProducts: handleOpenProducts,
      onEdit: handleOpenEdit,
      onDelete: handleDelete,
      onToggleStatus: handleToggleStatus,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sections]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-ink tracking-tight">
            Promotional & Featured Banners
          </h1>
          <p className="text-sm text-ink-muted mt-1">
            Create promotional banners highlighted at the top of customer QR digital menus.
          </p>
        </div>
        <Button
          type="button"
          variant="primary"
          onClick={() => handleOpenEdit(null)}
        >
          <PlusIcon className="w-4 h-4 stroke-[2.5]" />
          <span>Create Banner</span>
        </Button>
      </div>

      <DataTable
        columns={columns}
        data={sections}
        keyExtractor={(item) => String(item.id)}
        isLoading={isLoading}
        emptyMessage="No promotional banners created yet."
      />

      <FeaturedFormModal
        isOpen={modalOpen}
        onClose={handleClose}
        editingSection={editingSection}
        formData={formData}
        setFormData={setFormData}
        onSubmit={handleSubmit}
        isSubmitting={isCreating || isUpdating}
      />

      <FeaturedProductsManagerModal
        isOpen={productsModalOpen}
        onClose={handleClose}
        section={editingSection}
        allProducts={allProducts}
        onToggleProduct={handleToggleProduct}
        selectedProductIds={formData.products}
      />
      {confirmDialog}
    </div>
  );
};

export default FeaturedPage;
