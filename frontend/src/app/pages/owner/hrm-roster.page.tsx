import React, { useMemo, useState } from 'react';
import { useBranch } from '@/contexts/BranchContext';
import { useHrmConfigUseCase, useHrmRosterUseCase } from '@/app/domain/hrm/use-hrm.use-case';
import { PageHeader } from '@/atomic/mol.page-header';
import { Tabs } from '@/atomic/mol.tabs';
import { SearchBar } from '@/atomic/mol.search-bar';
import { DataTable, type Column } from '@/atomic/obj.data-table';
import { Modal } from '@/atomic/obj.modal';
import { Input } from '@/atomic/atm.input';
import { Select } from '@/atomic/atm.select';
import { Checkbox } from '@/atomic/atm.checkbox';
import { Button } from '@/atomic/atm.button';
import { Badge } from '@/atomic/atm.badge';
import toast from 'react-hot-toast';
import {
  CalendarDaysIcon,
  ClockIcon,
  DocumentDuplicateIcon,
  PencilIcon,
  PlusIcon,
  ShieldCheckIcon,
  SunIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import type {
  DayPortion,
  HrmHolidayTypeModel,
  HrmRolePolicyModel,
  HrmRosterEntryModel,
  HrmShiftModel,
  RosterEntryKind,
  UserLeaveBalanceModel,
} from '@/app/models/hrm.model';

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getMonday(d: Date): Date {
  const copy = new Date(d);
  const day = copy.getDay();
  const diff = copy.getDate() - day + (day === 0 ? -6 : 1);
  copy.setDate(diff);
  return copy;
}

function addDays(d: Date, days: number): Date {
  const copy = new Date(d);
  copy.setDate(copy.getDate() + days);
  return copy;
}

export interface HrmRosterPageProps {
  embedded?: boolean;
  initialTab?: 'roster' | 'shifts' | 'policies' | 'holidays';
}

export function HrmRosterPage({
  embedded = false,
  initialTab = 'roster',
}: HrmRosterPageProps = {}) {
  const { activeBranch } = useBranch();
  const branchId = Number(activeBranch?._id || activeBranch?.id || 0) || null;

  const [activeTab, setActiveTab] = useState<'roster' | 'shifts' | 'policies' | 'holidays'>(initialTab);
  const [weekStart, setWeekStart] = useState<Date>(() => getMonday(new Date()));
  const [staffSearch, setStaffSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');

  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart],
  );
  const startDateStr = toIsoDate(weekDates[0]);
  const endDateStr = toIsoDate(weekDates[6]);

  const {
    shifts,
    holidayTypes,
    rolePolicies,
    isLoadingConfig,
    createShift,
    updateShift,
    deleteShift,
    createHolidayType,
    deleteHolidayType,
    upsertRolePolicy,
    isSavingConfig,
  } = useHrmConfigUseCase();

  const {
    roster,
    leaveBalances,
    isLoadingRoster,
    upsertRoster,
    bulkAssignRoster,
    copyWeekRoster,
    deleteRosterEntry,
    isSavingRoster,
  } = useHrmRosterUseCase(startDateStr, endDateStr);

  // Roster map: `${userId}_${date}` -> entry
  const rosterMap = useMemo(() => {
    const m = new Map<string, HrmRosterEntryModel>();
    for (const r of roster) {
      m.set(`${r.userId}_${r.rosterDate}`, r);
    }
    return m;
  }, [roster]);

  const filteredBalances = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return leaveBalances.filter((b) => {
      if (roleFilter && b.roleName !== roleFilter) return false;
      if (!q) return true;
      return b.userName.toLowerCase().includes(q) || b.roleName.toLowerCase().includes(q);
    });
  }, [leaveBalances, staffSearch, roleFilter]);

  // Cell Assign Modal State
  const [cellModal, setCellModal] = useState<{
    user: UserLeaveBalanceModel;
    dateStr: string;
    existing?: HrmRosterEntryModel;
  } | null>(null);
  const [cellKind, setCellKind] = useState<RosterEntryKind>('SHIFT');
  const [cellShiftId, setCellShiftId] = useState('');
  const [cellHolidayId, setCellHolidayId] = useState('');
  const [cellPortion, setCellPortion] = useState<DayPortion>('FULL_DAY');
  const [cellNotes, setCellNotes] = useState('');

  // Bulk Assign Modal State
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkUserIds, setBulkUserIds] = useState<number[]>([]);
  const [bulkDates, setBulkDates] = useState<string[]>([]);
  const [bulkKind, setBulkKind] = useState<RosterEntryKind>('SHIFT');
  const [bulkShiftId, setBulkShiftId] = useState('');
  const [bulkHolidayId, setBulkHolidayId] = useState('');
  const [bulkPortion, setBulkPortion] = useState<DayPortion>('FULL_DAY');

  // Shift Modal State
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [editingShift, setEditingShift] = useState<HrmShiftModel | null>(null);
  const [shiftForm, setShiftForm] = useState({
    name: '',
    startTime: '08:00',
    endTime: '16:00',
    breakMinutes: '30',
    timeSegments: [{ startTime: '08:00', endTime: '16:00' }],
  });

  // Policy Modal State
  const [editingPolicy, setEditingPolicy] = useState<HrmRolePolicyModel | null>(null);
  const [policyForm, setPolicyForm] = useState({
    monthlyOffDays: '4',
    annualLeaveDays: '14',
    defaultShiftId: '',
    graceMinutes: '10',
    maxWeeklyHours: '48',
    overtimeEligible: true,
    leaveQuotas: [] as Array<{
      holidayTypeId: number;
      holidayTypeName: string;
      isPaid: boolean;
      monthlyAllowance: string;
      annualAllowance: string;
      maxConsecutiveDays: string;
    }>,
  });

  // Holiday Type Modal State
  const [holidayModalOpen, setHolidayModalOpen] = useState(false);
  const [holidayForm, setHolidayForm] = useState({
    name: '',
    isPaid: true,
    allowHalfDay: true,
    countsTowardQuota: true,
  });

  const openCellModal = (user: UserLeaveBalanceModel, dateStr: string) => {
    const existing = rosterMap.get(`${user.userId}_${dateStr}`);
    setCellModal({ user, dateStr, existing });
    if (existing) {
      setCellKind(existing.entryKind);
      setCellShiftId(existing.shiftId ? String(existing.shiftId) : String(shifts[0]?.id || ''));
      setCellHolidayId(
        existing.holidayTypeId ? String(existing.holidayTypeId) : String(holidayTypes[0]?.id || ''),
      );
      setCellPortion(existing.dayPortion);
      setCellNotes(existing.notes || '');
    } else {
      setCellKind('SHIFT');
      setCellShiftId(String(shifts[0]?.id || ''));
      setCellHolidayId(String(holidayTypes[0]?.id || ''));
      setCellPortion('FULL_DAY');
      setCellNotes('');
    }
  };

  const handleSaveCell = async () => {
    if (!cellModal) return;
    try {
      await upsertRoster({
        userId: cellModal.user.userId,
        rosterDate: cellModal.dateStr,
        branchId,
        entryKind: cellKind,
        shiftId: cellShiftId ? Number(cellShiftId) : null,
        holidayTypeId: cellKind === 'OFF' && cellHolidayId ? Number(cellHolidayId) : null,
        dayPortion: cellKind === 'OFF' ? cellPortion : 'FULL_DAY',
        notes: cellNotes,
      });
      toast.success('Roster slot saved');
      setCellModal(null);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save roster');
    }
  };

  const handleClearCell = async () => {
    if (!cellModal?.existing) return;
    try {
      await deleteRosterEntry(cellModal.existing.id);
      toast.success('Roster slot cleared');
      setCellModal(null);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to clear slot');
    }
  };

  const handleBulkSubmit = async () => {
    if (bulkUserIds.length === 0 || bulkDates.length === 0) {
      toast.error('Select at least one staff member and one date');
      return;
    }
    try {
      const res = await bulkAssignRoster({
        userIds: bulkUserIds,
        dates: bulkDates,
        branchId,
        entryKind: bulkKind,
        shiftId: bulkShiftId ? Number(bulkShiftId) : null,
        holidayTypeId: bulkKind === 'OFF' && bulkHolidayId ? Number(bulkHolidayId) : null,
        dayPortion: bulkKind === 'OFF' ? bulkPortion : 'FULL_DAY',
      });
      toast.success(`Updated ${res.updatedCount} roster slot(s)`);
      setBulkOpen(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Bulk assign failed');
    }
  };

  const handleCopyPrevWeek = async () => {
    const prevWeek = toIsoDate(addDays(weekStart, -7));
    try {
      const res = await copyWeekRoster({
        sourceWeekStart: prevWeek,
        targetWeekStart: startDateStr,
      });
      toast.success(`Copied ${res.copiedCount} slot(s) from previous week`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Copy failed');
    }
  };

  const calcSegmentMins = (st: string, et: string): { mins: number; nextDay: boolean } => {
    const [sh = 0, sm = 0] = (st || '00:00').split(':').map(Number);
    const [eh = 0, em = 0] = (et || '00:00').split(':').map(Number);
    const startM = sh * 60 + sm;
    let endM = eh * 60 + em;
    const nextDay = endM <= startM;
    if (nextDay) endM += 24 * 60;
    return { mins: Math.max(0, endM - startM), nextDay };
  };

  const openShiftModal = (s: HrmShiftModel | null = null) => {
    setEditingShift(s);
    if (s) {
      const segs =
        s.timeSegments && s.timeSegments.length > 0
          ? s.timeSegments.map((seg) => ({ startTime: seg.startTime, endTime: seg.endTime }))
          : [{ startTime: s.startTime, endTime: s.endTime }];
      setShiftForm({
        name: s.name,
        startTime: segs[0].startTime,
        endTime: segs[segs.length - 1].endTime,
        breakMinutes: String(s.breakMinutes),
        timeSegments: segs,
      });
    } else {
      setShiftForm({
        name: '',
        startTime: '08:00',
        endTime: '16:00',
        breakMinutes: '30',
        timeSegments: [{ startTime: '08:00', endTime: '16:00' }],
      });
    }
    setShiftModalOpen(true);
  };

  const handleSaveShift = async () => {
    if (!shiftForm.name.trim()) {
      toast.error('Shift name is required');
      return;
    }
    const validSegs = shiftForm.timeSegments.filter((seg) => seg.startTime && seg.endTime);
    if (validSegs.length === 0) {
      toast.error('Add at least one time range');
      return;
    }
    const firstStart = validSegs[0].startTime;
    const lastEnd = validSegs[validSegs.length - 1].endTime;
    try {
      if (editingShift) {
        await updateShift({
          id: editingShift.id,
          payload: {
            name: shiftForm.name.trim(),
            startTime: firstStart,
            endTime: lastEnd,
            timeSegments: validSegs,
            breakMinutes: Number(shiftForm.breakMinutes || 0),
          },
        });
        toast.success('Shift updated');
      } else {
        await createShift({
          branchId,
          name: shiftForm.name.trim(),
          startTime: firstStart,
          endTime: lastEnd,
          timeSegments: validSegs,
          breakMinutes: Number(shiftForm.breakMinutes || 0),
        });
        toast.success('Shift created');
      }
      setShiftModalOpen(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save shift');
    }
  };

  const handleSavePolicy = async () => {
    if (!editingPolicy) return;
    try {
      await upsertRolePolicy({
        roleId: editingPolicy.roleId,
        monthlyOffDays: Number(policyForm.monthlyOffDays || 0),
        annualLeaveDays: Number(policyForm.annualLeaveDays || 0),
        defaultShiftId: policyForm.defaultShiftId ? Number(policyForm.defaultShiftId) : null,
        graceMinutes: Number(policyForm.graceMinutes || 0),
        maxWeeklyHours: Number(policyForm.maxWeeklyHours || 0),
        overtimeEligible: policyForm.overtimeEligible,
        leaveQuotas: policyForm.leaveQuotas.map((q) => ({
          holidayTypeId: q.holidayTypeId,
          monthlyAllowance: Number(q.monthlyAllowance || 0),
          annualAllowance: Number(q.annualAllowance || 0),
          maxConsecutiveDays: q.maxConsecutiveDays ? Number(q.maxConsecutiveDays) : null,
        })),
      });
      toast.success(`HRM rules saved for ${editingPolicy.roleName.replace(/_/g, ' ')}`);
      setEditingPolicy(null);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save policy');
    }
  };

  const handleSaveHoliday = async () => {
    if (!holidayForm.name.trim()) {
      toast.error('Holiday type name is required');
      return;
    }
    try {
      await createHolidayType({
        name: holidayForm.name.trim(),
        isPaid: holidayForm.isPaid,
        allowHalfDay: holidayForm.allowHalfDay,
        countsTowardQuota: holidayForm.countsTowardQuota,
      });
      toast.success('Holiday type created');
      setHolidayModalOpen(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save holiday type');
    }
  };

  const rosterColumns: Column<UserLeaveBalanceModel>[] = (() => {
    const baseCol: Column<UserLeaveBalanceModel> = {
      key: 'staff',
      header: 'Staff & Monthly Off Quota',
      render: (b) => (
        <div className="min-w-[160px]">
          <div className="font-bold text-ink">{b.userName}</div>
          <div className="text-xs text-ink-muted">{b.roleName.replace(/_/g, ' ')}</div>
          <div className="mt-1 flex items-center gap-1.5">
            <Badge
              variant={b.monthlyOffRemaining <= 0 ? 'danger' : 'success'}
              size="sm"
            >
              {b.monthlyOffRemaining} / {b.monthlyOffAllowed} off left
            </Badge>
          </div>
        </div>
      ),
    };

    const dayCols: Column<UserLeaveBalanceModel>[] = weekDates.map((dt) => {
      const iso = toIsoDate(dt);
      const label = dt.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' });
      return {
        key: iso,
        header: label,
        render: (b) => {
          const entry = rosterMap.get(`${b.userId}_${iso}`);
          if (!entry) {
            return (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => openCellModal(b, iso)}
              >
                + Assign
              </Button>
            );
          }
          if (entry.entryKind === 'OFF') {
            const halfTag =
              entry.dayPortion === 'HALF_DAY_AM'
                ? '½ AM'
                : entry.dayPortion === 'HALF_DAY_PM'
                  ? '½ PM'
                  : 'Full';
            return (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => openCellModal(b, iso)}
              >
                <div className="text-left">
                  <div className="text-[11px] font-bold text-warning-text">
                    {entry.holidayTypeName || 'Off'} ({halfTag})
                  </div>
                  {entry.shiftName && (
                    <div className="text-[10px] text-ink-muted">{entry.shiftName}</div>
                  )}
                </div>
              </Button>
            );
          }
          return (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => openCellModal(b, iso)}
            >
              <div className="text-left">
                <div className="text-[11px] font-bold text-info-text">{entry.shiftName}</div>
                <div className="text-[10px] text-ink-muted">{entry.shiftTime}</div>
              </div>
            </Button>
          );
        },
      };
    });

    return [baseCol, ...dayCols];
  })();

  const shiftColumns: Column<HrmShiftModel>[] = [
    {
      key: 'name',
      header: 'Shift Name',
      render: (s) => <span className="font-bold text-ink">{s.name}</span>,
    },
    {
      key: 'time',
      header: 'Time Period',
      render: (s) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="info" size="sm">
            {s.displayTime || `${s.startTime} – ${s.endTime}`}
          </Badge>
          {s.timeSegments && s.timeSegments.length > 1 && (
            <Badge variant="warning" size="sm">
              Split ({s.timeSegments.length})
            </Badge>
          )}
          {s.totalMinutes > 0 && (
            <span className="text-[11px] text-ink-muted">
              {(s.totalMinutes / 60).toFixed(1)}h net
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'break',
      header: 'Break',
      render: (s) => <span className="text-xs text-ink-secondary">{s.breakMinutes} mins</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (s) => (
        <div className="flex justify-end gap-2">
          <Button size="icon" variant="ghost" onClick={() => openShiftModal(s)}>
            <PencilIcon className="w-4 h-4" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            onClick={() => deleteShift(s.id).then(() => toast.success('Shift deleted'))}
          >
            <TrashIcon className="w-4 h-4 text-danger" />
          </Button>
        </div>
      ),
    },
  ];

  const policyColumns: Column<HrmRolePolicyModel>[] = [
    {
      key: 'role',
      header: 'Role',
      render: (p) => (
        <div>
          <div className="font-bold text-ink">{p.roleName.replace(/_/g, ' ')}</div>
          <div className="mt-0.5 text-[11px] text-ink-muted">
            {p.defaultShiftName ? `Default: ${p.defaultShiftName}` : 'Flexible shift'}
          </div>
        </div>
      ),
    },
    {
      key: 'quotasByType',
      header: 'Off-Days by Holiday Type',
      render: (p) => {
        const activeQuotas = (p.leaveQuotas || []).filter(
          (q) => q.monthlyAllowance > 0 || q.annualAllowance > 0,
        );
        if (activeQuotas.length === 0) {
          return <span className="text-xs text-ink-muted">No type quotas set</span>;
        }
        return (
          <div className="flex flex-wrap gap-1.5">
            {activeQuotas.map((q) => (
              <Badge key={q.holidayTypeId} variant={q.isPaid ? 'info' : 'default'} size="sm">
                {q.holidayTypeName}: {q.monthlyAllowance}/mo · {q.annualAllowance}/yr
              </Badge>
            ))}
          </div>
        );
      },
    },
    {
      key: 'monthlyOff',
      header: 'General Quotas',
      render: (p) => (
        <div className="space-y-0.5 text-xs">
          <div className="font-semibold text-ink">{p.monthlyOffDays} off / mo</div>
          <div className="text-ink-muted">{p.annualLeaveDays} annual / yr</div>
        </div>
      ),
    },
    {
      key: 'hrmRules',
      header: 'HRM Rules',
      render: (p) => (
        <div className="flex flex-wrap gap-1.5 text-[11px]">
          <Badge variant="default" size="sm">Grace: {p.graceMinutes ?? 10}m</Badge>
          <Badge variant="default" size="sm">{p.maxWeeklyHours ?? 48}h / wk</Badge>
          <Badge variant={p.overtimeEligible ? 'success' : 'default'} size="sm">
            {p.overtimeEligible ? 'OT Eligible' : 'No OT'}
          </Badge>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (p) => (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setEditingPolicy(p);
            const existingMap = new Map(
              (p.leaveQuotas || []).map((q) => [q.holidayTypeId, q]),
            );
            setPolicyForm({
              monthlyOffDays: String(p.monthlyOffDays),
              annualLeaveDays: String(p.annualLeaveDays),
              defaultShiftId: p.defaultShiftId ? String(p.defaultShiftId) : '',
              graceMinutes: String(p.graceMinutes ?? 10),
              maxWeeklyHours: String(p.maxWeeklyHours ?? 48),
              overtimeEligible: p.overtimeEligible ?? true,
              leaveQuotas: holidayTypes.map((ht) => {
                const match = existingMap.get(ht.id);
                return {
                  holidayTypeId: ht.id,
                  holidayTypeName: ht.name,
                  isPaid: ht.isPaid,
                  monthlyAllowance: String(match?.monthlyAllowance ?? 0),
                  annualAllowance: String(match?.annualAllowance ?? 0),
                  maxConsecutiveDays:
                    match?.maxConsecutiveDays != null ? String(match.maxConsecutiveDays) : '',
                };
              }),
            });
          }}
        >
          Configure Rules
        </Button>
      ),
    },
  ];

  const holidayColumns: Column<HrmHolidayTypeModel>[] = [
    {
      key: 'name',
      header: 'Holiday / Leave Type',
      render: (h) => <span className="font-bold text-ink">{h.name}</span>,
    },
    {
      key: 'paid',
      header: 'Pay Rule',
      render: (h) => (
        <Badge variant={h.isPaid ? 'success' : 'default'} size="sm">
          {h.isPaid ? 'Paid' : 'Unpaid'}
        </Badge>
      ),
    },
    {
      key: 'halfDay',
      header: 'Half-Day',
      render: (h) => (
        <Badge variant={h.allowHalfDay ? 'info' : 'default'} size="sm">
          {h.allowHalfDay ? 'Full & Half Day' : 'Full Day Only'}
        </Badge>
      ),
    },
    {
      key: 'quota',
      header: 'Off Quota',
      render: (h) => (
        <span className="text-xs text-ink-secondary">
          {h.countsTowardQuota ? 'Deducts from Role Quota' : 'Excluded from Quota'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (h) => (
        <Button
          size="icon"
          variant="ghost"
          onClick={() => deleteHolidayType(h.id).then(() => toast.success('Holiday type removed'))}
        >
          <TrashIcon className="w-4 h-4 text-danger" />
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {embedded ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-ink-muted">
            Configure shifts (including split & overnight shifts), role off-day quotas, and holiday types.
          </p>
          <Tabs
            activeKey={activeTab}
            onChange={(k) => setActiveTab(k as any)}
            items={[
              { key: 'shifts', label: `Shifts (${shifts.length})`, icon: ClockIcon },
              { key: 'policies', label: 'Role Rules & Quotas', icon: ShieldCheckIcon },
              { key: 'holidays', label: `Holiday Types (${holidayTypes.length})`, icon: SunIcon },
            ]}
          />
        </div>
      ) : (
        <PageHeader
          title="HRM & Roster Management"
          badge={activeBranch?.name}
          subtitle="Define shifts, role off-day quotas, holiday types (full & half day), and manage weekly staff rosters."
          actions={
            <Tabs
              activeKey={activeTab}
              onChange={(k) => setActiveTab(k as any)}
              items={[
                { key: 'roster', label: 'Weekly Roster', icon: CalendarDaysIcon },
                { key: 'shifts', label: `Shifts (${shifts.length})`, icon: ClockIcon },
                { key: 'policies', label: 'Role Rules & Quotas', icon: ShieldCheckIcon },
                { key: 'holidays', label: `Holiday Types (${holidayTypes.length})`, icon: SunIcon },
              ]}
            />
          }
        />
      )}

      {activeTab === 'roster' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-theme bg-surface p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="secondary" onClick={() => setWeekStart(addDays(weekStart, -7))}>
                Prev Week
              </Button>
              <Badge variant="primary" size="sm">
                {startDateStr} → {endDateStr}
              </Badge>
              <Button size="sm" variant="secondary" onClick={() => setWeekStart(addDays(weekStart, 7))}>
                Next Week
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setWeekStart(getMonday(new Date()))}>
                This Week
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <SearchBar
                value={staffSearch}
                onChange={setStaffSearch}
                onClear={() => setStaffSearch('')}
                placeholder="Search staff..."
                className="w-48"
              />
              <div className="w-44">
                <Select
                  label=""
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  options={[
                    { value: '', label: 'All Roles' },
                    ...rolePolicies.map((p) => ({
                      value: p.roleName,
                      label: p.roleName.replace(/_/g, ' '),
                    })),
                  ]}
                />
              </div>
              <Button size="sm" variant="secondary" onClick={handleCopyPrevWeek} isLoading={isSavingRoster}>
                <DocumentDuplicateIcon className="w-4 h-4 mr-1" />
                Copy Prev Week
              </Button>
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  setBulkUserIds(filteredBalances.map((b) => b.userId));
                  setBulkDates(weekDates.slice(0, 5).map(toIsoDate));
                  setBulkShiftId(String(shifts[0]?.id || ''));
                  setBulkHolidayId(String(holidayTypes[0]?.id || ''));
                  setBulkOpen(true);
                }}
              >
                <PlusIcon className="w-4 h-4 mr-1" />
                Bulk Assign
              </Button>
            </div>
          </div>

          <DataTable
            columns={rosterColumns}
            data={filteredBalances}
            keyExtractor={(b) => String(b.userId)}
            isLoading={isLoadingRoster}
            emptyMessage="No staff found."
          />
        </div>
      )}

      {activeTab === 'shifts' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button variant="primary" onClick={() => openShiftModal(null)}>
              <PlusIcon className="w-4 h-4 mr-1" />
              Create Shift
            </Button>
          </div>
          <DataTable
            columns={shiftColumns}
            data={shifts}
            keyExtractor={(s) => String(s.id)}
            isLoading={isLoadingConfig}
            emptyMessage="No shifts created yet."
          />
        </div>
      )}

      {activeTab === 'policies' && (
        <DataTable
          columns={policyColumns}
          data={rolePolicies}
          keyExtractor={(p) => String(p.roleId)}
          isLoading={isLoadingConfig}
          emptyMessage="No roles available."
        />
      )}

      {activeTab === 'holidays' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button variant="primary" onClick={() => setHolidayModalOpen(true)}>
              <PlusIcon className="w-4 h-4 mr-1" />
              Add Holiday Type
            </Button>
          </div>
          <DataTable
            columns={holidayColumns}
            data={holidayTypes}
            keyExtractor={(h) => String(h.id)}
            isLoading={isLoadingConfig}
            emptyMessage="No holiday types found."
          />
        </div>
      )}

      {/* Single Cell Assign Modal */}
      <Modal
        isOpen={Boolean(cellModal)}
        onClose={() => setCellModal(null)}
        title={`Roster: ${cellModal?.user.userName || ''} (${cellModal?.dateStr || ''})`}
      >
        <div className="space-y-4">
          <Select
            label="Assignment Type"
            value={cellKind}
            onChange={(e) => setCellKind(e.target.value as RosterEntryKind)}
            options={[
              { value: 'SHIFT', label: 'Working Shift' },
              { value: 'OFF', label: 'Off / Holiday / Leave' },
            ]}
          />
          {cellKind === 'OFF' && (
            <>
              <Select
                label="Holiday / Leave Type"
                value={cellHolidayId}
                onChange={(e) => setCellHolidayId(e.target.value)}
                options={holidayTypes.map((h) => ({
                  value: String(h.id),
                  label: `${h.name}${h.isPaid ? ' (Paid)' : ' (Unpaid)'}`,
                }))}
              />
              <Select
                label="Day Portion"
                value={cellPortion}
                onChange={(e) => setCellPortion(e.target.value as DayPortion)}
                options={[
                  { value: 'FULL_DAY', label: 'Full Day (1.0 day)' },
                  { value: 'HALF_DAY_AM', label: 'Half Day — Morning Off (0.5 day)' },
                  { value: 'HALF_DAY_PM', label: 'Half Day — Afternoon/Evening Off (0.5 day)' },
                ]}
              />
            </>
          )}
          {(cellKind === 'SHIFT' || cellPortion !== 'FULL_DAY') && (
            <Select
              label={cellKind === 'OFF' ? 'Working Half Shift (Optional)' : 'Shift'}
              value={cellShiftId}
              onChange={(e) => setCellShiftId(e.target.value)}
              options={shifts.map((s) => ({
                value: String(s.id),
                label: `${s.name} (${s.startTime}–${s.endTime})`,
              }))}
            />
          )}
          <Input
            label="Notes"
            placeholder="Optional notes..."
            value={cellNotes}
            onChange={(e) => setCellNotes(e.target.value)}
          />
          <div className="flex justify-between pt-2">
            {cellModal?.existing ? (
              <Button variant="danger" onClick={handleClearCell}>
                Clear Slot
              </Button>
            ) : (
              <div />
            )}
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setCellModal(null)}>
                Cancel
              </Button>
              <Button variant="primary" isLoading={isSavingRoster} onClick={handleSaveCell}>
                Save
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      {/* Bulk Roster Assign Modal */}
      <Modal
        isOpen={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title="Bulk Assign Shifts or Holidays"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Assignment Type"
              value={bulkKind}
              onChange={(e) => setBulkKind(e.target.value as RosterEntryKind)}
              options={[
                { value: 'SHIFT', label: 'Working Shift' },
                { value: 'OFF', label: 'Off / Holiday' },
              ]}
            />
            {bulkKind === 'SHIFT' ? (
              <Select
                label="Shift"
                value={bulkShiftId}
                onChange={(e) => setBulkShiftId(e.target.value)}
                options={shifts.map((s) => ({
                  value: String(s.id),
                  label: `${s.name} (${s.startTime}–${s.endTime})`,
                }))}
              />
            ) : (
              <Select
                label="Holiday Type"
                value={bulkHolidayId}
                onChange={(e) => setBulkHolidayId(e.target.value)}
                options={holidayTypes.map((h) => ({ value: String(h.id), label: h.name }))}
              />
            )}
          </div>

          {bulkKind === 'OFF' && (
            <Select
              label="Day Portion"
              value={bulkPortion}
              onChange={(e) => setBulkPortion(e.target.value as DayPortion)}
              options={[
                { value: 'FULL_DAY', label: 'Full Day (1.0)' },
                { value: 'HALF_DAY_AM', label: 'Half Day AM (0.5)' },
                { value: 'HALF_DAY_PM', label: 'Half Day PM (0.5)' },
              ]}
            />
          )}

          <div>
            <div className="text-xs font-bold text-ink-secondary mb-1.5">Dates in Week</div>
            <div className="flex flex-wrap gap-2">
              {weekDates.map((dt) => {
                const iso = toIsoDate(dt);
                const selected = bulkDates.includes(iso);
                return (
                  <Button
                    key={iso}
                    size="sm"
                    variant={selected ? 'primary' : 'secondary'}
                    onClick={() =>
                      setBulkDates((prev) =>
                        prev.includes(iso) ? prev.filter((d) => d !== iso) : [...prev, iso],
                      )
                    }
                  >
                    {dt.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })}
                  </Button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-xs font-bold text-ink-secondary mb-1.5">
              Staff ({bulkUserIds.length} selected)
            </div>
            <div className="max-h-40 overflow-y-auto space-y-1.5 rounded-xl border border-theme p-2.5">
              {filteredBalances.map((b) => (
                <Checkbox
                  key={b.userId}
                  id={`bulk-u-${b.userId}`}
                  checked={bulkUserIds.includes(b.userId)}
                  onChange={() =>
                    setBulkUserIds((prev) =>
                      prev.includes(b.userId)
                        ? prev.filter((id) => id !== b.userId)
                        : [...prev, b.userId],
                    )
                  }
                  label={`${b.userName} (${b.roleName.replace(/_/g, ' ')})`}
                />
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setBulkOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" isLoading={isSavingRoster} onClick={handleBulkSubmit}>
              Apply to Selected
            </Button>
          </div>
        </div>
      </Modal>

      {/* Shift Modal */}
      <Modal
        isOpen={shiftModalOpen}
        onClose={() => setShiftModalOpen(false)}
        title={editingShift ? 'Edit Shift' : 'Create Shift'}
      >
        <div className="space-y-4">
          <Input
            label="Shift Name"
            placeholder="e.g. Morning Shift, Dinner Service"
            value={shiftForm.name}
            onChange={(e) => setShiftForm((p) => ({ ...p, name: e.target.value }))}
          />
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                Time Ranges ({shiftForm.timeSegments.length})
              </span>
              <Button
                type="button"
                variant="soft-primary"
                size="sm"
                onClick={() =>
                  setShiftForm((p) => ({
                    ...p,
                    timeSegments: [...p.timeSegments, { startTime: '15:00', endTime: '23:00' }],
                  }))
                }
              >
                <PlusIcon className="w-3.5 h-3.5 mr-1" />
                Add Time Range
              </Button>
            </div>

            {shiftForm.timeSegments.map((seg, idx) => {
              const { mins, nextDay } = calcSegmentMins(seg.startTime, seg.endTime);
              return (
                <div
                  key={idx}
                  className="p-2.5 rounded-xl border border-theme bg-surface-subtle space-y-1.5"
                >
                  <div className="flex items-end gap-2">
                    <div className="flex-1">
                      <Input
                        label={shiftForm.timeSegments.length > 1 ? `Session ${idx + 1} Start` : 'Start Time'}
                        type="time"
                        value={seg.startTime}
                        onChange={(e) =>
                          setShiftForm((p) => ({
                            ...p,
                            timeSegments: p.timeSegments.map((s, i) =>
                              i === idx ? { ...s, startTime: e.target.value } : s
                            ),
                          }))
                        }
                      />
                    </div>
                    <div className="flex-1">
                      <Input
                        label={shiftForm.timeSegments.length > 1 ? `Session ${idx + 1} End` : 'End Time'}
                        type="time"
                        value={seg.endTime}
                        onChange={(e) =>
                          setShiftForm((p) => ({
                            ...p,
                            timeSegments: p.timeSegments.map((s, i) =>
                              i === idx ? { ...s, endTime: e.target.value } : s
                            ),
                          }))
                        }
                      />
                    </div>
                    {shiftForm.timeSegments.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="border border-danger-border text-danger hover:bg-danger-bg mb-0.5"
                        onClick={() =>
                          setShiftForm((p) => ({
                            ...p,
                            timeSegments: p.timeSegments.filter((_, i) => i !== idx),
                          }))
                        }
                        title="Remove time range"
                      >
                        <TrashIcon className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-ink-muted">
                    <span>Duration: {(mins / 60).toFixed(1)}h</span>
                    {nextDay && (
                      <Badge variant="warning" size="sm">
                        Ends Next Day (+1d)
                      </Badge>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-end justify-between gap-3">
            <div className="w-40">
              <Input
                label="Break (mins)"
                type="number"
                min={0}
                value={shiftForm.breakMinutes}
                onChange={(e) => setShiftForm((p) => ({ ...p, breakMinutes: e.target.value }))}
              />
            </div>
            <div className="text-right text-xs text-ink-muted pb-2">
              {(() => {
                const gross = shiftForm.timeSegments.reduce(
                  (acc, seg) => acc + calcSegmentMins(seg.startTime, seg.endTime).mins,
                  0
                );
                const net = Math.max(0, gross - Number(shiftForm.breakMinutes || 0));
                return (
                  <span>
                    Net Working Hours:{' '}
                    <strong className="text-ink">{(net / 60).toFixed(1)}h</strong>
                    {shiftForm.timeSegments.length > 1 && (
                      <span className="block text-[10px]">Gaps between sessions excluded</span>
                    )}
                  </span>
                );
              })()}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setShiftModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" isLoading={isSavingConfig} onClick={handleSaveShift}>
              Save Shift
            </Button>
          </div>
        </div>
      </Modal>

      {/* Role HRM Rules & Per-Type Leave Quotas Modal */}
      <Modal
        isOpen={Boolean(editingPolicy)}
        onClose={() => setEditingPolicy(null)}
        title={`Role HRM Rules: ${editingPolicy?.roleName.replace(/_/g, ' ') || ''}`}
      >
        <div className="max-h-[75vh] space-y-5 overflow-y-auto pr-1">
          {/* General Schedule & HRM Rules */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
              General Schedule & HRM Rules
            </h4>
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Monthly Off-Days Quota"
                type="number"
                step="0.5"
                min={0}
                value={policyForm.monthlyOffDays}
                onChange={(e) => setPolicyForm((p) => ({ ...p, monthlyOffDays: e.target.value }))}
              />
              <Input
                label="Annual Leave Quota"
                type="number"
                step="0.5"
                min={0}
                value={policyForm.annualLeaveDays}
                onChange={(e) => setPolicyForm((p) => ({ ...p, annualLeaveDays: e.target.value }))}
              />
              <Input
                label="Late Grace Period (mins)"
                type="number"
                min={0}
                max={180}
                value={policyForm.graceMinutes}
                onChange={(e) => setPolicyForm((p) => ({ ...p, graceMinutes: e.target.value }))}
              />
              <Input
                label="Max Weekly Hours"
                type="number"
                step="0.5"
                min={0}
                max={168}
                value={policyForm.maxWeeklyHours}
                onChange={(e) => setPolicyForm((p) => ({ ...p, maxWeeklyHours: e.target.value }))}
              />
            </div>
            <Select
              label="Default Shift for Role (Optional)"
              value={policyForm.defaultShiftId}
              onChange={(e) => setPolicyForm((p) => ({ ...p, defaultShiftId: e.target.value }))}
              options={[
                { value: '', label: 'None (Flexible)' },
                ...shifts.map((s) => ({
                  value: String(s.id),
                  label: `${s.name} (${s.startTime}–${s.endTime})`,
                })),
              ]}
            />
            <Checkbox
              id="role-ot-eligible"
              checked={policyForm.overtimeEligible}
              onChange={(e) =>
                setPolicyForm((p) => ({ ...p, overtimeEligible: e.target.checked }))
              }
              label="Overtime (OT) Eligible"
            />
          </div>

          {/* Per-Holiday-Type Off-Day Quotas */}
          <div className="space-y-3 border-t border-theme pt-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
              Off-Day & Leave Quotas by Holiday Type
            </h4>
            {policyForm.leaveQuotas.length === 0 ? (
              <p className="text-xs text-ink-muted">
                No holiday types defined yet. Add holiday types in the Holiday Types tab first.
              </p>
            ) : (
              <div className="space-y-2.5">
                {policyForm.leaveQuotas.map((q, idx) => (
                  <div
                    key={q.holidayTypeId}
                    className="rounded-lg border border-theme bg-surface-subtle p-3"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-sm font-semibold text-ink">{q.holidayTypeName}</span>
                      <Badge variant={q.isPaid ? 'success' : 'default'} size="sm">
                        {q.isPaid ? 'Paid' : 'Unpaid'}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <Input
                        label="Per Month"
                        type="number"
                        step="0.5"
                        min={0}
                        value={q.monthlyAllowance}
                        onChange={(e) =>
                          setPolicyForm((prev) => ({
                            ...prev,
                            leaveQuotas: prev.leaveQuotas.map((row, i) =>
                              i === idx ? { ...row, monthlyAllowance: e.target.value } : row,
                            ),
                          }))
                        }
                      />
                      <Input
                        label="Per Year"
                        type="number"
                        step="0.5"
                        min={0}
                        value={q.annualAllowance}
                        onChange={(e) =>
                          setPolicyForm((prev) => ({
                            ...prev,
                            leaveQuotas: prev.leaveQuotas.map((row, i) =>
                              i === idx ? { ...row, annualAllowance: e.target.value } : row,
                            ),
                          }))
                        }
                      />
                      <Input
                        label="Max Consec."
                        type="number"
                        min={1}
                        placeholder="Any"
                        value={q.maxConsecutiveDays}
                        onChange={(e) =>
                          setPolicyForm((prev) => ({
                            ...prev,
                            leaveQuotas: prev.leaveQuotas.map((row, i) =>
                              i === idx ? { ...row, maxConsecutiveDays: e.target.value } : row,
                            ),
                          }))
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-theme pt-3">
            <Button variant="secondary" onClick={() => setEditingPolicy(null)}>
              Cancel
            </Button>
            <Button variant="primary" isLoading={isSavingConfig} onClick={handleSavePolicy}>
              Save Role Rules
            </Button>
          </div>
        </div>
      </Modal>

      {/* Holiday Type Modal */}
      <Modal
        isOpen={holidayModalOpen}
        onClose={() => setHolidayModalOpen(false)}
        title="Add Holiday / Leave Type"
      >
        <div className="space-y-4">
          <Input
            label="Holiday / Leave Name"
            placeholder="e.g. Poya Day, Maternity Leave, Emergency Off"
            value={holidayForm.name}
            onChange={(e) => setHolidayForm((p) => ({ ...p, name: e.target.value }))}
          />
          <Checkbox
            id="ht-paid"
            checked={holidayForm.isPaid}
            onChange={(e) => setHolidayForm((p) => ({ ...p, isPaid: e.target.checked }))}
            label="Paid Leave / Holiday"
          />
          <Checkbox
            id="ht-half"
            checked={holidayForm.allowHalfDay}
            onChange={(e) => setHolidayForm((p) => ({ ...p, allowHalfDay: e.target.checked }))}
            label="Allow Half-Day (0.5 day)"
          />
          <Checkbox
            id="ht-quota"
            checked={holidayForm.countsTowardQuota}
            onChange={(e) =>
              setHolidayForm((p) => ({ ...p, countsTowardQuota: e.target.checked }))
            }
            label="Deduct from Role Monthly Off-Day Quota"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setHolidayModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" isLoading={isSavingConfig} onClick={handleSaveHoliday}>
              Create Holiday Type
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
