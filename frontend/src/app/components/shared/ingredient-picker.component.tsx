import React, { useMemo, useState } from 'react';
import type { InventoryItemModel, KitchenPrepDefinitionModel } from '@/app/models/inventory.model';
import { Input } from '@/atomic/atm.input';
import { Button } from '@/atomic/atm.button';
import { Badge } from '@/atomic/atm.badge';
import { MagnifyingGlassIcon, CheckIcon, PlusIcon } from '@heroicons/react/24/outline';

export type IngredientFilterMode = 'PREPPED' | 'RAW' | 'ALL';

export interface IngredientPickerProps {
  items: InventoryItemModel[];
  preps?: KitchenPrepDefinitionModel[];
  selectedIds?: number[];
  defaultFilter?: IngredientFilterMode;
  onSelect: (item: InventoryItemModel, prep?: KitchenPrepDefinitionModel) => void;
  actionLabel?: string;
}

interface EnrichedItem {
  item: InventoryItemModel;
  prep?: KitchenPrepDefinitionModel;
  isPrep: boolean;
  groupName: string;
  parentRawName?: string;
}

export const IngredientPicker: React.FC<IngredientPickerProps> = ({
  items,
  preps = [],
  selectedIds = [],
  defaultFilter = 'PREPPED',
  onSelect,
  actionLabel = 'Add',
}) => {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<IngredientFilterMode>(defaultFilter);

  const prepByOutputId = useMemo(() => {
    const byId = new Map<number, KitchenPrepDefinitionModel>();
    const byName = new Map<string, KitchenPrepDefinitionModel>();
    for (const p of preps) {
      if (p.outputItemId) byId.set(Number(p.outputItemId), p);
      if (p.name) byName.set(p.name.trim().toLowerCase(), p);
    }
    return { byId, byName };
  }, [preps]);

  const enrichedItems = useMemo<EnrichedItem[]>(() => {
    return items.map((item) => {
      const isPrep = item.itemType === 'PREPARED_ITEM';
      const prep = isPrep
        ? prepByOutputId.byId.get(Number(item.id)) ??
          prepByOutputId.byName.get(item.name.trim().toLowerCase())
        : undefined;
      const parentRawName = prep?.baseRawItemName || undefined;
      const groupName = isPrep
        ? parentRawName
          ? `From ${parentRawName}`
          : 'Kitchen Preps'
        : 'Raw Materials';
      return { item, prep, isPrep, groupName, parentRawName };
    });
  }, [items, prepByOutputId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedItems.filter(({ item, isPrep, parentRawName }) => {
      if (filterMode === 'PREPPED' && !isPrep) return false;
      if (filterMode === 'RAW' && isPrep) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (parentRawName && parentRawName.toLowerCase().includes(q)) ||
        (item.sku && item.sku.toLowerCase().includes(q))
      );
    });
  }, [enrichedItems, filterMode, search]);

  const grouped = useMemo(() => {
    const map = new Map<string, EnrichedItem[]>();
    for (const entry of filtered) {
      const list = map.get(entry.groupName) ?? [];
      list.push(entry);
      map.set(entry.groupName, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [filtered]);

  return (
    <div className="space-y-3 p-3 rounded-2xl bg-surface-subtle border border-theme">
      {/* Search + Simple Filter Pills */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <MagnifyingGlassIcon className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
          <Input
            type="text"
            value={search}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearch(e.target.value)}
            placeholder="Search prep, raw material, or SKU..."
            className="pl-9 py-2 text-xs"
          />
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {([
            { key: 'PREPPED', label: 'Prepped' },
            { key: 'RAW', label: 'Raw' },
            { key: 'ALL', label: 'All' },
          ] as { key: IngredientFilterMode; label: string }[]).map((opt) => (
            <Button
              key={opt.key}
              type="button"
              size="sm"
              rounded="full"
              variant={filterMode === opt.key ? 'primary' : 'ghost'}
              onClick={() => setFilterMode(opt.key)}
              className="text-xs px-3 h-8"
            >
              {opt.label}
            </Button>
          ))}
        </div>
      </div>

      {/* Grouped Scrollable Results */}
      <div className="max-h-60 overflow-y-auto space-y-3 pr-1">
        {grouped.length === 0 ? (
          <div className="text-xs text-ink-muted text-center py-6">
            No matching {filterMode === 'PREPPED' ? 'preps' : filterMode === 'RAW' ? 'raw materials' : 'items'} found.
          </div>
        ) : (
          grouped.map(([groupName, entries]) => (
            <div key={groupName} className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-ink-muted px-1">
                {groupName} ({entries.length})
              </div>
              <div className="space-y-1">
                {entries.map(({ item, prep, isPrep, parentRawName }) => {
                  const alreadyAdded = selectedIds.includes(Number(item.id));
                  const stock = Number(item.currentStock || 0);
                  const isNegative = stock < 0;
                  const unitSymbol = prep?.uomSymbol || item.uomSymbol || '';

                  return (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border transition ${
                        alreadyAdded
                          ? 'bg-primary/5 border-primary/40'
                          : 'bg-surface border-theme hover:border-primary/40'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-ink truncate">{item.name}</span>
                          {isPrep && parentRawName && (
                            <span className="text-[11px] text-ink-muted">
                              from {parentRawName}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-ink-muted mt-0.5 flex-wrap">
                          <span className={isNegative ? 'text-danger font-bold' : ''}>
                            Stock: {stock % 1 === 0 ? stock.toFixed(0) : stock.toFixed(2)} {unitSymbol}
                          </span>
                          <span>•</span>
                          <span>Rs. {Number(item.unitCost || 0).toFixed(2)}</span>
                          {prep?.portionSizeValue && (
                            <>
                              <span>•</span>
                              <span>
                                {Number(prep.portionSizeValue)} {prep.portionSizeUomSymbol || 'g'}/portion
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {alreadyAdded ? (
                        <Badge variant="success" size="sm" className="inline-flex items-center gap-1 shrink-0">
                          <CheckIcon className="w-3 h-3" />
                          <span>Added</span>
                        </Badge>
                      ) : (
                        <Button
                          type="button"
                          variant="soft-primary"
                          size="sm"
                          rounded="lg"
                          onClick={() => onSelect(item, prep)}
                          className="h-7 px-2.5 text-xs font-bold inline-flex items-center gap-1 shrink-0"
                        >
                          <PlusIcon className="w-3 h-3 stroke-[2.5]" />
                          <span>{actionLabel}</span>
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
