import React from 'react';
import { ArrowTopRightOnSquareIcon } from '@heroicons/react/24/outline';
import type { KitchenPrepBatchModel } from '@/app/models/inventory.model';
import { sanitizeUrl } from '@/utils/url';
import { Modal } from '@/atomic/obj.modal';
import { Badge } from '@/atomic/atm.badge';
import { Button } from '@/atomic/atm.button';

export interface EvidenceLightboxModalProps {
  isOpen: boolean;
  batch: KitchenPrepBatchModel | null;
  type?: 'wastage' | 'prep';
  onClose: () => void;
}

export const EvidenceLightboxModal: React.FC<EvidenceLightboxModalProps> = ({
  isOpen,
  batch,
  type = 'wastage',
  onClose,
}) => {
  if (!isOpen || !batch) return null;

  const imageUrl =
    type === 'wastage'
      ? batch.wastageImageUrl || batch.prepImageUrl
      : batch.prepImageUrl || batch.wastageImageUrl;
  const isWastage = type === 'wastage' || Boolean(batch.wastageImageUrl && !batch.prepImageUrl);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="2xl"
      title={batch.prepDefinitionName || 'Batch Evidence'}
      description={isWastage ? 'Wastage & Trimmings Proof' : 'Preparation Output Proof'}
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Main Photo */}
        <div className="md:col-span-2 bg-surface-subtle rounded-2xl border border-theme flex items-center justify-center min-h-[280px] max-h-[480px] p-4 relative">
          {imageUrl ? (
            <>
              <img
                src={sanitizeUrl(imageUrl)}
                alt="Evidence Proof"
                className="max-h-[440px] w-auto max-w-full rounded-xl object-contain shadow-card"
              />
              <a
                href={sanitizeUrl(imageUrl)}
                target="_blank"
                rel="noopener noreferrer"
                title="Open original resolution in new tab"
                className="absolute top-3 right-3 p-2 rounded-lg bg-surface/90 border border-theme text-ink-secondary hover:text-primary shadow-card transition"
              >
                <ArrowTopRightOnSquareIcon className="w-4 h-4" />
              </a>
            </>
          ) : (
            <div className="text-ink-muted text-sm italic">
              No image file attached for this batch
            </div>
          )}
        </div>

        {/* Metadata Inspector */}
        <div className="flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <Badge variant={isWastage ? 'danger' : 'primary'} size="md">
              {isWastage ? 'Wastage Proof' : 'Output Proof'}
            </Badge>

            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted block mb-1">
                Preparation Recipe
              </span>
              <p className="text-base font-extrabold text-ink">
                {batch.prepDefinitionName || 'Recipe Batch'}
              </p>
              <p className="text-xs text-ink-muted mt-0.5">
                Prepared by{' '}
                <strong className="text-ink">{batch.preparedByName || 'Kitchen Staff'}</strong>
              </p>
            </div>

            <div className="space-y-2.5 pt-3 border-t border-theme-subtle text-xs">
              <div className="flex justify-between items-center py-1">
                <span className="text-ink-muted">Timestamp</span>
                <span className="font-semibold text-ink-secondary">
                  {batch.createdAt
                    ? new Date(batch.createdAt).toLocaleString([], {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })
                    : '—'}
                </span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span className="text-ink-muted">Raw Input Used</span>
                <span className="font-bold text-ink">
                  {Number(batch.rawInputQuantity).toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span className="text-ink-muted">Actual Yield</span>
                <span className="font-bold text-primary">
                  {Number(batch.actualYieldQuantity).toFixed(2)} {batch.outputUomSymbol || ''}
                </span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span className="text-ink-muted">Wastage / Scrap</span>
                <span className="font-bold text-danger">
                  {Number(batch.wastageQuantity).toFixed(2)}
                  {batch.rawInputQuantity > 0 && (
                    <span className="text-[10px] font-normal text-ink-muted ml-1">
                      ({((batch.wastageQuantity / batch.rawInputQuantity) * 100).toFixed(1)}%)
                    </span>
                  )}
                </span>
              </div>
            </div>

            {batch.wastageReason && (
              <div className="p-3.5 rounded-xl bg-danger-bg/60 border border-danger-border text-xs space-y-1">
                <span className="font-bold text-danger-text block uppercase text-[10px] tracking-wider">
                  Reported Reason / Note
                </span>
                <p className="text-danger-text leading-relaxed">{batch.wastageReason}</p>
              </div>
            )}
          </div>

          <Button type="button" variant="secondary" onClick={onClose} className="w-full">
            Close Inspector
          </Button>
        </div>
      </div>
    </Modal>
  );
};
