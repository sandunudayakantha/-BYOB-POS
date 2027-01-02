import React, { useMemo, useState } from 'react';
import { Badge } from '@/atomic/atm.badge';
import { Button } from '@/atomic/atm.button';
import { Select } from '@/atomic/atm.select';
import { DataTable, type Column } from '@/atomic/obj.data-table';
import type { HrmRosterEntryModel, HrmShiftModel } from '@/app/models/hrm.model';
import type { RosterRequestModel } from '@/app/data/http/hrm/hrm-planning.api';

export interface RosterMatrixStaffRow {
  userId: number;
  userName: string;
  roleName?: string | null;
}

export interface RosterMatrixTableProps {
  monthYear: string; // YYYY-MM
  staff: RosterMatrixStaffRow[];
  entries: HrmRosterEntryModel[];
  requests?: RosterRequestModel[];
  shifts?: HrmShiftModel[];
  editable?: boolean;
  toolbarExtra?: React.ReactNode;
  onCellClick?: (
    staff: RosterMatrixStaffRow,
    dateStr: string,
    existing: HrmRosterEntryModel | undefined,
    request?: RosterRequestModel,
  ) => void;
  emptyMessage?: string;
}

function getMonthDates(monthYear: string): string[] {
  const [yStr, mStr] = (monthYear || '').split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) return [];
  const daysInMonth = new Date(y, m, 0).getDate();
  const out: string[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    out.push(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  return out;
}

const WEEKDAY_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function shortShiftLabel(name: string): string {
  const cleaned = (name || '').trim();
  if (!cleaned) return 'S';
  const words = cleaned.split(/\s+/);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  return cleaned.slice(0, 3).toUpperCase();
}

export const RosterMatrixTable: React.FC<RosterMatrixTableProps> = ({
  monthYear,
  staff,
  entries,
  requests = [],
  shifts = [],
  editable = false,
  toolbarExtra,
  onCellClick,
  emptyMessage = 'No staff members found for this branch.',
}) => {
  const [roleFilter, setRoleFilter] = useState<string>('ALL');

  const dates = useMemo(() => getMonthDates(monthYear), [monthYear]);

  const entryMap = useMemo(() => {
    const map = new Map<string, HrmRosterEntryModel>();
    entries.forEach((e) => {
      map.set(`${e.userId}_${e.rosterDate}`, e);
    });
    return map;
  }, [entries]);

  const requestMap = useMemo(() => {
    const map = new Map<string, RosterRequestModel>();
    requests.forEach((r) => {
      map.set(`${r.userId}_${r.rosterDate}`, r);
    });
    return map;
  }, [requests]);

  const roleOptions = useMemo(() => {
    const seen = new Set<string>();
    staff.forEach((s) => {
      const r = (s.roleName || '').trim();
      if (r) seen.add(r);
    });
    return Array.from(seen).sort();
  }, [staff]);

  const filteredStaff = useMemo(() => {
    if (roleFilter === 'ALL') return staff;
    return staff.filter((s) => (s.roleName || '') === roleFilter);
  }, [staff, roleFilter]);

  const columns = useMemo<Column<RosterMatrixStaffRow>[]>(() => {
    const staffCol: Column<RosterMatrixStaffRow> = {
      key: 'staff',
      header: 'Staff Member',
      render: (person) => (
        <div className="min-w-[140px]">
          <div className="font-semibold text-ink truncate max-w-[160px]">{person.userName}</div>
          {person.roleName && (
            <div className="text-[10px] text-ink-muted truncate">
              {person.roleName.replace(/_/g, ' ')}
            </div>
          )}
        </div>
      ),
    };

    const dayCols: Column<RosterMatrixStaffRow>[] = dates.map((dateStr) => {
      const dt = new Date(`${dateStr}T00:00:00`);
      const dayNum = dt.getDate();
      const wd = dt.getDay();
      return {
        key: dateStr,
        header: `${WEEKDAY_SHORT[wd]}${dayNum}`,
        align: 'center' as const,
        render: (person) => {
          const entry = entryMap.get(`${person.userId}_${dateStr}`);
          const req = requestMap.get(`${person.userId}_${dateStr}`);
          const isRejected = req?.status === 'REJECTED';
          const cellContent = entry ? (
            entry.entryKind === 'SHIFT' ? (
              <span
                className="inline-flex items-center justify-center rounded px-1.5 py-0.5 text-[10px] font-bold text-white leading-none"
                style={{ backgroundColor: entry.shiftColor || 'var(--color-primary)' }}
                title={`${entry.shiftName || 'Shift'}${entry.shiftTime ? ` (${entry.shiftTime})` : ''}`}
              >
                {shortShiftLabel(entry.shiftName || 'S')}
              </span>
            ) : (
              <span
                className="inline-flex items-center justify-center rounded px-1 py-0.5 text-[10px] font-bold bg-warning-bg text-warning-text border border-warning-border leading-none"
                title={`${entry.holidayTypeName || 'Off'}${entry.dayPortion !== 'FULL_DAY' ? ' (Half)' : ''}`}
              >
                {entry.dayPortion !== 'FULL_DAY' ? '½' : 'OFF'}
              </span>
            )
          ) : req ? (
            req.requestKind === 'OFF' ? (
              <span
                className={`inline-flex items-center justify-center rounded px-1 py-0.5 text-[9px] font-bold leading-none border border-dashed ${
                  isRejected
                    ? 'bg-danger-bg text-danger border-danger-border'
                    : 'bg-warning-bg/60 text-warning-text border-warning-border'
                }`}
                title={`Requested OFF: ${req.holidayTypeName || 'Off'} (${req.status})`}
              >
                {isRejected ? 'REJ' : req.dayPortion !== 'FULL_DAY' ? '½*' : 'REQ'}
              </span>
            ) : (
              <span
                className="inline-flex items-center justify-center rounded px-1 py-0.5 text-[9px] font-bold leading-none border border-dashed border-primary/50 bg-primary/10 text-primary"
                title={`Preferred Shift: ${req.shiftName || 'Shift'} (${req.status})`}
              >
                {req.shiftName ? `${shortShiftLabel(req.shiftName)}*` : 'PREF'}
              </span>
            )
          ) : (
            <span className="text-[10px] text-ink-muted/40">—</span>
          );

          if (editable && onCellClick) {
            return (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onCellClick(person, dateStr, entry, req)}
                className="w-9 h-7 p-0 flex items-center justify-center rounded hover:bg-primary/15 mx-auto"
                title={
                  entry
                    ? `${person.userName} • ${dateStr}: ${
                        entry.entryKind === 'SHIFT'
                          ? `${entry.shiftName || 'Shift'} ${entry.shiftTime || ''}`
                          : entry.holidayTypeName || 'Off'
                      } (click to edit)`
                    : req
                      ? `${person.userName} • ${dateStr}: Requested ${
                          req.requestKind === 'OFF'
                            ? req.holidayTypeName || 'OFF'
                            : req.shiftName || 'Preferred Shift'
                        } (${req.status}) — click to confirm or override`
                      : `Assign ${person.userName} on ${dateStr}`
                }
              >
                {cellContent}
              </Button>
            );
          }
          return <div className="h-7 flex items-center justify-center">{cellContent}</div>;
        },
      };
    });

    const summaryCol: Column<RosterMatrixStaffRow> = {
      key: 'summary',
      header: 'W / Off',
      align: 'center',
      render: (person) => {
        let workCount = 0;
        let offCount = 0;
        dates.forEach((d) => {
          const entry = entryMap.get(`${person.userId}_${d}`);
          if (entry?.entryKind === 'SHIFT') workCount += 1;
          else if (entry?.entryKind === 'OFF') offCount += 1;
        });
        return (
          <Badge variant="neutral" size="sm">
            {workCount} / {offCount}
          </Badge>
        );
      },
    };

    return [staffCol, ...dayCols, summaryCol];
  }, [dates, entryMap, requestMap, editable, onCellClick]);

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="w-full sm:w-52">
            <Select
              label=""
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              options={[
                { value: 'ALL', label: `All Roles (${staff.length})` },
                ...roleOptions.map((r) => ({ value: r, label: r.replace(/_/g, ' ') })),
              ]}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
            {shifts.slice(0, 6).map((sh) => (
              <span
                key={sh.id}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-theme bg-surface-subtle"
                title={sh.displayTime || `${sh.startTime}–${sh.endTime}`}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: sh.color || 'var(--color-primary)' }}
                />
                <strong className="text-ink">{shortShiftLabel(sh.name)}</strong>
                <span>{sh.name}</span>
              </span>
            ))}
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-warning-border bg-warning-bg text-warning-text font-semibold">
              OFF / Leave
            </span>
            {requests.length > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-dashed border-warning-border bg-warning-bg/60 text-warning-text font-semibold">
                REQ (Staff Marked)
              </span>
            )}
          </div>
        </div>
        {toolbarExtra}
      </div>

      <DataTable
        columns={columns}
        data={filteredStaff}
        keyExtractor={(person) => String(person.userId)}
        emptyMessage={emptyMessage}
      />
    </div>
  );
};
