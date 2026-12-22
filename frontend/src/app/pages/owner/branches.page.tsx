import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useBranchesUseCase } from '@/app/domain/branches/use-branches.use-case';
import { useCreateBranchUseCase } from '@/app/domain/branches/use-create-branch.use-case';
import { useUpdateBranchUseCase } from '@/app/domain/branches/use-update-branch.use-case';
import { useDeleteBranchUseCase } from '@/app/domain/branches/use-delete-branch.use-case';
import { useImportCatalogUseCase } from '@/app/domain/branches/use-import-catalog.use-case';
import { buildBranchColumns } from '@/app/components/branches/branch-table-columns';
import { BranchFormModal } from '@/app/components/branches/branch-form-modal.component';
import { BranchImportModal } from '@/app/components/branches/branch-import-modal.component';
import { DataTable } from '@/atomic/obj.data-table';
import { useConfirmAction } from '@/atomic/obj.confirm-dialog';
import { Button } from '@/atomic/atm.button';
import { PageHeader } from '@/atomic/mol.page-header';
import toast from 'react-hot-toast';
import type { BranchModel } from '@/app/models/branch.model';
import { PlusIcon, ArrowPathIcon } from '@heroicons/react/24/outline';
import { extractValidationErrors } from '@/utils/errors';

export const BranchesPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { confirm, confirmDialog } = useConfirmAction();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<BranchModel | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importData, setImportData] = useState({
    sourceBranchId: '',
    targetBranchId: '',
    includeCategoriesAndProducts: true,
    includeMenus: true,
    includeFeatured: true,
  });

  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState('');

  const [formData, setFormData] = useState({
    name: '',
    address: '',
    phone: '',
    logo: '',
    coverImage: '',
    isMain: false,
    serviceChargePercent: '0',
  });

  const { branches, isLoading } = useBranchesUseCase();
  const { createBranch, isSubmitting: isCreating } = useCreateBranchUseCase();
  const { updateBranch, isSubmitting: isUpdating } = useUpdateBranchUseCase();
  const { deleteBranch } = useDeleteBranchUseCase();
  const { importCatalog, isSubmitting: isImporting } = useImportCatalogUseCase();

  const handleOpen = (branch: BranchModel | null = null) => {
    setLogoFile(null);
    setCoverFile(null);
    if (branch) {
      setEditingBranch(branch);
      setFormData({
        name: branch.name,
        address: branch.address || '',
        phone: branch.phone || '',
        logo: branch.logo || '',
        coverImage: branch.coverImage || '',
        isMain: branch.isMain,
        serviceChargePercent: String(branch.serviceChargePercent ?? 0),
      });
      setLogoPreview(branch.logo || '');
      setCoverPreview(branch.coverImage || '');
    } else {
      setEditingBranch(null);
      setFormData({ name: '', address: '', phone: '', logo: '', coverImage: '', isMain: false, serviceChargePercent: '0' });
      setLogoPreview('');
      setCoverPreview('');
    }
    setFieldErrors({});
    setModalOpen(true);
  };

  useEffect(() => {
    if (searchParams.get('create') === 'true') {
      handleOpen(null);
      const newParams = new URLSearchParams(searchParams);
      newParams.delete('create');
      setSearchParams(newParams, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const handleClose = () => {
    setModalOpen(false);
    setEditingBranch(null);
    setFieldErrors({});
    setLogoFile(null);
    setLogoPreview('');
    setCoverFile(null);
    setCoverPreview('');
  };

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        toast.error('Logo file size exceeds 5MB limit.');
        return;
      }
      setLogoFile(file);
      setLogoPreview(URL.createObjectURL(file));
    }
  };

  const handleCoverChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        toast.error('Banner image file size exceeds 5MB limit.');
        return;
      }
      setCoverFile(file);
      setCoverPreview(URL.createObjectURL(file));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    try {
      if (editingBranch) {
        await updateBranch({
          branchId: editingBranch.id,
          name: formData.name,
          address: formData.address,
          phone: formData.phone,
          isMain: formData.isMain,
          serviceChargePercent: Number(formData.serviceChargePercent || 0),
          logoFile: logoFile || undefined,
          logoUrl: !logoFile && formData.logo ? formData.logo : undefined,
          coverFile: coverFile || undefined,
          coverUrl: !coverFile && formData.coverImage ? formData.coverImage : undefined,
        });
        toast.success('Branch logo & banner updated!');
      } else {
        await createBranch({
          name: formData.name,
          address: formData.address,
          phone: formData.phone,
          isMain: formData.isMain,
          serviceChargePercent: Number(formData.serviceChargePercent || 0),
          logoFile: logoFile || undefined,
          logoUrl: !logoFile && formData.logo ? formData.logo : undefined,
          coverFile: coverFile || undefined,
          coverUrl: !coverFile && formData.coverImage ? formData.coverImage : undefined,
        });
        toast.success('Branch created successfully!');
      }
      handleClose();
    } catch (err: any) {
      const valErrors = extractValidationErrors(err);
      if (Object.keys(valErrors).length > 0) {
        setFieldErrors(valErrors);
        toast.error('Please fix the errors shown below.');
      } else {
        toast.error(err?.message || 'Failed to save branch.');
      }
    }
  };

  const handleDelete = (branch: BranchModel) => {
    confirm({
      title: 'Delete Branch',
      message: `Are you sure you want to delete "${branch.name}"?`,
      confirmLabel: 'Delete',
      loadingLabel: 'Deleting...',
      variant: 'danger',
      successMessage: 'Branch deleted successfully.',
      errorMessage: 'Failed to delete branch.',
      onConfirm: async () => {
        await deleteBranch({ branchId: branch.id });
      },
    });
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await importCatalog(importData);
      const stats = res?.stats;
      toast.success(
        `Catalog imported! (${stats?.categories || 0} categories, ${stats?.products || 0} products, ${stats?.menus || 0} menus copied)`
      );
      setImportModalOpen(false);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to import branch catalog.');
    }
  };

  const columns = useMemo(() => {
    return buildBranchColumns({
      onEdit: handleOpen,
      onDelete: handleDelete,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branches]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Restaurant Branches & Branding"
        subtitle="Manage branch details, phone numbers, brand logo, and header banner images for QR menus."
        actions={
          <>
            {branches.length >= 2 && (
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={() => {
                  setImportData({
                    sourceBranchId: branches[0]?.id || '',
                    targetBranchId: branches[1]?.id || '',
                    includeCategoriesAndProducts: true,
                    includeMenus: true,
                    includeFeatured: true,
                  });
                  setImportModalOpen(true);
                }}
              >
                <ArrowPathIcon className="w-4 h-4 text-primary" />
                <span>Import Catalog</span>
              </Button>
            )}

            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={() => handleOpen()}
            >
              <PlusIcon className="w-4 h-4 stroke-[2.5]" />
              <span>Create Branch</span>
            </Button>
          </>
        }
      />

      <DataTable
        columns={columns}
        data={branches}
        keyExtractor={(item) => String(item.id)}
        isLoading={isLoading}
        emptyMessage="No restaurant branches found."
      />

      <BranchFormModal
        isOpen={modalOpen}
        onClose={handleClose}
        editingBranch={editingBranch}
        formData={formData}
        setFormData={setFormData}
        logoFile={logoFile}
        setLogoFile={setLogoFile}
        logoPreview={logoPreview}
        setLogoPreview={setLogoPreview}
        coverFile={coverFile}
        setCoverFile={setCoverFile}
        coverPreview={coverPreview}
        setCoverPreview={setCoverPreview}
        handleLogoChange={handleLogoChange}
        handleCoverChange={handleCoverChange}
        errors={fieldErrors}
        setErrors={setFieldErrors}
        onSubmit={handleSubmit}
        isSubmitting={isCreating || isUpdating}
      />

      <BranchImportModal
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        branches={branches}
        importData={importData}
        setImportData={setImportData}
        onSubmit={handleImportSubmit}
        isSubmitting={isImporting}
      />
      {confirmDialog}
    </div>
  );
};

export default BranchesPage;
