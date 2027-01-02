import React, { useCallback, useState } from 'react';
import {
  CheckCircleIcon,
  ExclamationTriangleIcon,
  TrashIcon,
  XCircleIcon,
} from '@heroicons/react/24/outline';
import { Modal } from '@/atomic/obj.modal';
import { Button } from '@/atomic/atm.button';

export type ConfirmDialogVariant = 'danger' | 'warning' | 'primary';
export type ConfirmDialogPhase = 'confirm' | 'loading' | 'success' | 'error';

export interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  loadingLabel?: string;
  successMessage?: string;
  errorMessage?: string;
  variant?: ConfirmDialogVariant;
  phase?: ConfirmDialogPhase;
  isLoading?: boolean;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title = 'Confirm Action',
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  loadingLabel = 'Processing...',
  successMessage = 'Action completed successfully.',
  errorMessage = 'Action failed. Please try again.',
  variant = 'danger',
  phase,
  isLoading = false,
}) => {
  const isDanger = variant === 'danger';
  const activePhase: ConfirmDialogPhase = phase || (isLoading ? 'loading' : 'confirm');
  const isBusy = activePhase === 'loading';

  const modalTitle =
    activePhase === 'success'
      ? 'Success'
      : activePhase === 'error'
        ? 'Action Failed'
        : title;

  return (
    <Modal
      isOpen={isOpen}
      onClose={isBusy ? () => undefined : onClose}
      title={modalTitle}
      maxWidth="sm"
    >
      <div className="space-y-4">
        {activePhase === 'success' ? (
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-success-border bg-success-bg text-success">
              <CheckCircleIcon className="h-5 w-5" />
            </div>
            <div className="space-y-1 text-sm text-ink">
              <p className="font-medium">{successMessage}</p>
            </div>
          </div>
        ) : activePhase === 'error' ? (
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-danger-border bg-danger-bg text-danger">
              <XCircleIcon className="h-5 w-5" />
            </div>
            <div className="space-y-1 text-sm text-danger">
              <p className="font-medium">{errorMessage}</p>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${
                isDanger
                  ? 'border-danger-border bg-danger-bg text-danger'
                  : 'border-warning-border bg-warning-bg text-warning'
              }`}
            >
              {isDanger ? (
                <TrashIcon className="h-5 w-5" />
              ) : (
                <ExclamationTriangleIcon className="h-5 w-5" />
              )}
            </div>
            <div className="space-y-1 text-sm text-ink-muted">
              <p>{message}</p>
              {isBusy && (
                <p className="text-xs font-medium text-ink">
                  {loadingLabel} Please wait...
                </p>
              )}
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          {activePhase === 'success' ? (
            <Button variant="primary" size="sm" onClick={onClose}>
              Done
            </Button>
          ) : activePhase === 'error' ? (
            <>
              <Button variant="outline" size="sm" onClick={onClose}>
                Close
              </Button>
              <Button variant="primary" size="sm" onClick={onConfirm}>
                Retry
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" size="sm" onClick={onClose} disabled={isBusy}>
                {cancelLabel}
              </Button>
              <Button
                variant={isDanger ? 'danger' : 'primary'}
                size="sm"
                isLoading={isBusy}
                onClick={onConfirm}
              >
                {isBusy ? loadingLabel : confirmLabel}
              </Button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
};

export interface ConfirmActionOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  loadingLabel?: string;
  variant?: ConfirmDialogVariant;
  successMessage?: string;
  errorMessage?: string;
  onConfirm: () => Promise<void> | void;
}

export function useConfirmAction() {
  const [options, setOptions] = useState<ConfirmActionOptions | null>(null);
  const [phase, setPhase] = useState<ConfirmDialogPhase>('confirm');
  const [resultError, setResultError] = useState<string>('');

  const confirm = useCallback((next: ConfirmActionOptions) => {
    setResultError('');
    setPhase('confirm');
    setOptions(next);
  }, []);

  const close = useCallback(() => {
    if (phase !== 'loading') {
      setOptions(null);
      setPhase('confirm');
      setResultError('');
    }
  }, [phase]);

  const handleConfirm = useCallback(async () => {
    if (!options) return;
    setPhase('loading');
    setResultError('');
    try {
      await options.onConfirm();
      setPhase('success');
    } catch (err: any) {
      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.message ||
        err?.message ||
        options.errorMessage ||
        'Action failed. Please try again.';
      setResultError(msg);
      setPhase('error');
    }
  }, [options]);

  const confirmDialog = (
    <ConfirmDialog
      isOpen={Boolean(options)}
      onClose={close}
      onConfirm={handleConfirm}
      title={options?.title}
      message={options?.message || ''}
      confirmLabel={options?.confirmLabel}
      cancelLabel={options?.cancelLabel}
      loadingLabel={options?.loadingLabel}
      successMessage={options?.successMessage || 'Action completed successfully.'}
      errorMessage={resultError || options?.errorMessage}
      variant={options?.variant}
      phase={phase}
      isLoading={phase === 'loading'}
    />
  );

  return { confirm, confirmDialog, isConfirmLoading: phase === 'loading' };
}
