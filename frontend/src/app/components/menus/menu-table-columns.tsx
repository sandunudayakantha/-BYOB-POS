import React from 'react';
import { type Column } from '@/atomic/obj.data-table';
import { Badge } from '@/atomic/atm.badge';
import { Button } from '@/atomic/atm.button';
import type { MenuModel } from '@/app/models/menu.model';
import { Link } from 'react-router-dom';
import {
  TrashIcon,
  PencilIcon,
  WrenchIcon,
  CalculatorIcon,
  StarIcon as StarOutlineIcon,
} from '@heroicons/react/24/outline';
import { StarIcon as StarSolidIcon } from '@heroicons/react/24/solid';

export interface MenuTableColumnsProps {
  onToggleBase: (menu: MenuModel) => void;
  onOpenFill: (menu: MenuModel) => void;
  onOpenAdjust: (menu: MenuModel) => void;
  onEdit: (menu: MenuModel) => void;
  onDelete: (menu: MenuModel) => void;
  isSettingBase: boolean;
}

export function buildMenuColumns({
  onToggleBase,
  onOpenFill,
  onOpenAdjust,
  onEdit,
  onDelete,
  isSettingBase,
}: MenuTableColumnsProps): Column<MenuModel>[] {
  return [
    {
      key: 'name',
      header: 'Menu Title',
      render: (row) => (
        <div>
          <div className="font-bold text-ink flex items-center gap-2">
            <span>{row.name}</span>
            {row.isBaseMenu && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-primary-light border border-primary-border text-primary">
                <StarSolidIcon className="w-3 h-3 text-primary" />
                Base Menu
              </span>
            )}
            {row.applyServiceCharge === false && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-surface-subtle border border-theme text-ink-muted">
                No Service Charge
              </span>
            )}
          </div>
          <div className="text-xs text-ink-muted">{row.description || 'No description'}</div>
        </div>
      ),
    },
    {
      key: 'itemCount',
      header: 'Items Count',
      render: (row) => (
        <span className="px-2.5 py-1 rounded-full bg-surface-subtle text-xs font-semibold text-ink-secondary">
          {row.itemCount || 0} Products
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <Badge variant={row.status === 'ACTIVE' ? 'success' : 'default'}>{row.status}</Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onToggleBase(row)}
            disabled={row.isBaseMenu || isSettingBase}
            className={`p-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 ${
              row.isBaseMenu
                ? 'border-primary-border bg-primary-light text-primary cursor-default'
                : 'border-theme text-ink-muted hover:text-primary hover:border-primary-border'
            }`}
            title={row.isBaseMenu ? 'Currently Base Menu' : 'Set as Base Menu'}
          >
            {row.isBaseMenu ? (
              <StarSolidIcon className="w-4 h-4 text-primary" />
            ) : (
              <StarOutlineIcon className="w-4 h-4" />
            )}
          </Button>

          {!row.isBaseMenu && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenFill(row)}
              className="py-1.5 px-2.5 rounded-lg bg-primary-light text-primary font-bold text-xs flex items-center gap-1 hover:bg-primary-border/40 border border-primary-border"
              title="Populate Missing Items from Base Menu"
            >
              + Fill
            </Button>
          )}

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onOpenAdjust(row)}
            className="py-1.5 px-2.5 rounded-lg bg-surface-subtle text-ink-secondary font-bold text-xs flex items-center gap-1 hover:bg-surface-hover border border-theme"
            title="Adjust Prices by Percentage (%)"
          >
            <CalculatorIcon className="w-4 h-4" />
            % Adjust
          </Button>

          <Link
            to={`/menus/${row.id}/builder`}
            className="py-1.5 px-3 rounded-lg bg-surface-subtle text-ink-secondary hover:text-primary font-bold text-xs flex items-center gap-1.5 border border-theme hover:border-primary-border transition"
          >
            <WrenchIcon className="w-4 h-4" />
            Menu Builder
          </Link>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onEdit(row)}
            className="p-1.5 rounded-lg border border-theme text-ink-secondary hover:bg-surface-muted"
          >
            <PencilIcon className="w-4 h-4" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onDelete(row)}
            className="p-1.5 rounded-lg border border-danger-border text-danger hover:bg-danger-bg"
          >
            <TrashIcon className="w-4 h-4" />
          </Button>
        </div>
      ),
    },
  ];
}
