import React from 'react';
import { usePrintRoutingUseCase } from '@/app/domain/pos/use-pos-admin.use-case';
import { Button } from '@/atomic/atm.button';
import { PrinterIcon } from '@heroicons/react/24/outline';

export interface PrintStationsPickerProps {
  branchId: number | string;
  selectedCodes: string[];
  onChange: (nextCodes: string[]) => void;
  label?: string;
}

export const PrintStationsPicker: React.FC<PrintStationsPickerProps> = ({
  branchId,
  selectedCodes,
  onChange,
  label = 'POS Print Routing (Stations)',
}) => {
  const numericBranchId = Number(branchId) || 0;
  const { stations, isLoading } = usePrintRoutingUseCase(numericBranchId);

  const toggleStation = (code: string) => {
    const normalized = code.trim().toUpperCase();
    const exists = selectedCodes.includes(normalized);
    if (exists) {
      onChange(selectedCodes.filter((c) => c !== normalized));
    } else {
      onChange([...selectedCodes, normalized]);
    }
  };

  return (
    <div className="space-y-2 p-3 rounded-xl border border-theme bg-surface-muted/60">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-ink-secondary uppercase tracking-wider">
          <PrinterIcon className="w-3.5 h-3.5 text-primary" />
          <span>{label}</span>
        </div>
        {selectedCodes.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-[11px] px-2 py-0.5"
            onClick={() => onChange([])}
          >
            Clear
          </Button>
        )}
      </div>

      {isLoading ? (
        <p className="text-[11px] text-ink-muted">Loading print stations...</p>
      ) : stations.length === 0 ? (
        <p className="text-[11px] text-ink-muted">
          No print stations defined for this branch yet. Add them in Print Routing.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {stations.map((st: any) => {
            const code = String(st.code || '').trim().toUpperCase();
            const isSelected = selectedCodes.includes(code);
            return (
              <Button
                key={st.id || code}
                type="button"
                size="sm"
                rounded="lg"
                variant={isSelected ? 'primary' : 'secondary'}
                onClick={() => toggleStation(code)}
                className="text-xs px-3 py-1.5"
              >
                {st.name || code} ({code})
              </Button>
            );
          })}
        </div>
      )}

      <p className="text-[11px] text-ink-muted">
        {selectedCodes.length > 0
          ? `Prints on: ${selectedCodes.join(', ')}`
          : 'No override selected — inherits print routing from its category.'}
      </p>
    </div>
  );
};
