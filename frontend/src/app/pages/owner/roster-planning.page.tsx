import React, { useCallback, useEffect, useState } from 'react';
import { useBranch } from '@/contexts/BranchContext';
import { HrmRosterPage } from '@/app/pages/owner/hrm-roster.page';
import { useHrmConfigUseCase } from '@/app/domain/hrm/use-hrm.use-case';
import {
  autoFillMonthApi,
  createStaffingRequirementApi,
  deleteMonthlyRosterApi,
  deleteStaffingRequirementApi,
  getMonthGapsApi,
  listAllSwapsApi,
  listMonthlyRostersApi,
  listMonthRequestsApi,
  listStaffingRequirementsApi,
  reviewSwapApi,
  upsertMonthlyRosterApi,
  type AutoFillResultModel,
  type GapItemModel,
  type MonthlyRosterModel,
  type MonthlyRosterStatus,
  type OffSwapModel,
  type RosterRequestModel,
  type StaffingRequirementModel,
} from '@/app/data/http/hrm/hrm-planning.api';
import {
  bulkAssignRosterApi,
  deleteRosterEntryApi,
  getLeaveBalancesApi,
  listRosterApi,
  upsertRosterEntryApi,
} from '@/app/data/http/hrm/hrm.api';
import {
  RosterMatrixTable,
  type RosterMatrixStaffRow,
} from '@/app/components/hrm/roster-matrix-table.component';
import type {
  DayPortion,
  HrmRosterEntryModel,
  RosterEntryKind,
} from '@/app/models/hrm.model';
import { Modal } from '@/atomic/obj.modal';
import { PageHeader } from '@/atomic/mol.page-header';
import { Tabs } from '@/atomic/mol.tabs';
import { DataTable, type Column } from '@/atomic/obj.data-table';
import { useConfirmAction } from '@/atomic/obj.confirm-dialog';
import { Badge } from '@/atomic/atm.badge';
import { Button } from '@/atomic/atm.button';
import { Input } from '@/atomic/atm.input';
import { Select } from '@/atomic/atm.select';
import toast from 'react-hot-toast';
import {
  ArrowsRightLeftIcon,
  CalendarDaysIcon,
  CheckIcon,
  PlayIcon,
  PlusIcon,
  SparklesIcon,
  TrashIcon,
  UsersIcon,
} from '@heroicons/react/24/outline';

const WEEKDAYS = [
  { value: '0', label: 'Monday' },
  { value: '1', label: 'Tuesday' },
  { value: '2', label: 'Wednesday' },
  { value: '3', label: 'Thursday' },
  { value: '4', label: 'Friday' },
  { value: '5', label: 'Saturday' },
  { value: '6', label: 'Sunday' },
];

function currentMonthStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function shiftMonthStr(monthYear: string, delta: number): string {
  const [y, m] = monthYear.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function statusVariant(s: string): 'success' | 'info' | 'warning' | 'danger' | 'default' {
  if (s === 'OPEN') return 'info';
  if (s === 'PUBLISHED' || s === 'APPROVED') return 'success';
  if (s === 'LOCKED' || s === 'PENDING_ADMIN' || s === 'PENDING_PEER') return 'warning';
  if (s === 'REJECTED' || s === 'CANCELLED') return 'danger';
  return 'default';
}

export function RosterPlanningPage() {
  const { activeBranch } = useBranch();
  const branchId = Number(activeBranch?._id || activeBranch?.id || 0) || null;
  const { shifts, rolePolicies, holidayTypes } = useHrmConfigUseCase();
  const { confirm, confirmDialog } = useConfirmAction();

  const [activeTab, setActiveTab] = useState<
    'months' | 'builder' | 'staffing' | 'requests' | 'swaps' | 'setup'
  >('months');
  const [builderStaff, setBuilderStaff] = useState<RosterMatrixStaffRow[]>([]);
  const [builderEntries, setBuilderEntries] = useState<HrmRosterEntryModel[]>([]);
  const [isLoadingBuilder, setIsLoadingBuilder] = useState(false);
  const [editCell, setEditCell] = useState<{
    staff: RosterMatrixStaffRow;
    dateStr: string;
    existing?: HrmRosterEntryModel;
  } | null>(null);
  const [cellKind, setCellKind] = useState<RosterEntryKind>('SHIFT');
  const [cellShiftId, setCellShiftId] = useState('');
  const [cellHolidayId, setCellHolidayId] = useState('');
  const [cellPortion, setCellPortion] = useState<DayPortion>('FULL_DAY');
  const [cellNotes, setCellNotes] = useState('');
  const [isSavingCell, setIsSavingCell] = useState(false);

  // Fast Bulk & Paint Mode state
  const [paintBrush, setPaintBrush] = useState<string>('MODAL'); // MODAL | OFF | CLEAR | SHIFT:<id>
  const [isBulkRunning, setIsBulkRunning] = useState(false);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkRoleFilter, setBulkRoleFilter] = useState('ALL');
  const [bulkKind, setBulkKind] = useState<RosterEntryKind>('SHIFT');
  const [bulkShiftId, setBulkShiftId] = useState('');
  const [bulkHolidayId, setBulkHolidayId] = useState('');
  const [bulkDateFrom, setBulkDateFrom] = useState('');
  const [bulkDateTo, setBulkDateTo] = useState('');
  const [bulkWeekdays, setBulkWeekdays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [bulkOnlyEmpty, setBulkOnlyEmpty] = useState(true);
  const [months, setMonths] = useState<MonthlyRosterModel[]>([]);
  const [selectedMonth, setSelectedMonth] = useState<MonthlyRosterModel | null>(null);
  const [requirements, setRequirements] = useState<StaffingRequirementModel[]>([]);
  const [requests, setRequests] = useState<RosterRequestModel[]>([]);
  const [gaps, setGaps] = useState<GapItemModel[]>([]);
  const [showGaps, setShowGaps] = useState(false);
  const [lastAutoFill, setLastAutoFill] = useState<AutoFillResultModel | null>(null);
  const [swaps, setSwaps] = useState<OffSwapModel[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isAutoFilling, setIsAutoFilling] = useState(false);

  // Month form
  const [monthYear, setMonthYear] = useState(currentMonthStr);
  const [deadline, setDeadline] = useState('');
  const [monthNotes, setMonthNotes] = useState('');

  // Staffing rule form
  const [reqRoleId, setReqRoleId] = useState('');
  const [reqShiftId, setReqShiftId] = useState('');
  const [reqMode, setReqMode] = useState<'WEEKDAY' | 'DATE'>('WEEKDAY');
  const [reqDayOfWeek, setReqDayOfWeek] = useState('0');
  const [reqSpecificDate, setReqSpecificDate] = useState('');
  const [reqCount, setReqCount] = useState('2');

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    try {
      const [mList, reqList, swapList] = await Promise.all([
        listMonthlyRostersApi(branchId),
        listStaffingRequirementsApi(branchId),
        listAllSwapsApi(),
      ]);
      setMonths(mList);
      setRequirements(reqList);
      setSwaps(swapList);
      setSelectedMonth((prev) => {
        if (prev) return mList.find((m) => m.id === prev.id) || mList[0] || null;
        return mList[0] || null;
      });
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to load planning data');
    } finally {
      setIsLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const loadBuilderData = useCallback(
    async (month: MonthlyRosterModel | null) => {
      if (!month) {
        setBuilderStaff([]);
        setBuilderEntries([]);
        return;
      }
      setIsLoadingBuilder(true);
      try {
        const [yStr, mStr] = month.monthYear.split('-');
        const y = Number(yStr);
        const m = Number(mStr);
        const lastDay = new Date(y, m, 0).getDate();
        const dateFrom = `${month.monthYear}-01`;
        const dateTo = `${month.monthYear}-${String(lastDay).padStart(2, '0')}`;
        const [entries, balances] = await Promise.all([
          listRosterApi({ startDate: dateFrom, endDate: dateTo }),
          getLeaveBalancesApi(dateFrom),
        ]);
        setBuilderEntries(entries);
        setBuilderStaff(
          balances.map((b) => ({
            userId: b.userId,
            userName: b.userName,
            roleName: b.roleName || '',
          })),
        );
      } catch {
        toast.error('Failed to load monthly roster grid');
      } finally {
        setIsLoadingBuilder(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!selectedMonth) {
      setRequests([]);
      setGaps([]);
      setBuilderEntries([]);
      setBuilderStaff([]);
      return;
    }
    loadBuilderData(selectedMonth);
    Promise.all([
      listMonthRequestsApi(selectedMonth.id),
      getMonthGapsApi(selectedMonth.id),
    ])
      .then(([r, g]) => {
        setRequests(r);
        setGaps(g);
      })
      .catch(() => {});
  }, [selectedMonth, loadBuilderData]);

  useEffect(() => {
    if (!reqRoleId && rolePolicies.length > 0) setReqRoleId(String(rolePolicies[0].roleId));
    if (!reqShiftId && shifts.length > 0) setReqShiftId(String(shifts[0].id));
  }, [rolePolicies, shifts, reqRoleId, reqShiftId]);

  const getMonthDateList = (my: string): string[] => {
    const [yStr, mStr] = (my || '').split('-');
    const y = Number(yStr);
    const m = Number(mStr);
    if (!y || !m) return [];
    const last = new Date(y, m, 0).getDate();
    return Array.from({ length: last }, (_, i) => `${my}-${String(i + 1).padStart(2, '0')}`);
  };

  const handleApproveAllRequests = async () => {
    if (!selectedMonth) return;
    const entryKeys = new Set(builderEntries.map((e) => `${e.userId}_${e.rosterDate}`));
    const pendingReqs = requests.filter(
      (r) => r.status !== 'REJECTED' && !entryKeys.has(`${r.userId}_${r.rosterDate}`),
    );
    if (pendingReqs.length === 0) {
      toast.success('All staff requests are already applied to the grid.');
      return;
    }
    setIsBulkRunning(true);
    try {
      await Promise.all(
        pendingReqs.map((r) =>
          upsertRosterEntryApi({
            userId: r.userId,
            rosterDate: r.rosterDate,
            branchId,
            entryKind: r.requestKind === 'OFF' ? 'OFF' : 'SHIFT',
            shiftId: r.requestKind === 'PREFERRED_SHIFT' ? r.shiftId || shifts[0]?.id || null : null,
            holidayTypeId: r.requestKind === 'OFF' ? r.holidayTypeId || holidayTypes[0]?.id || null : null,
            dayPortion: r.dayPortion || 'FULL_DAY',
            notes: r.notes || 'Approved staff request',
          }),
        ),
      );
      toast.success(`Approved & applied ${pendingReqs.length} staff request(s)`);
      await loadBuilderData(selectedMonth);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to apply some requests');
    } finally {
      setIsBulkRunning(false);
    }
  };

  const handleFillEmptyWithDefault = async () => {
    if (!selectedMonth) return;
    const dates = getMonthDateList(selectedMonth.monthYear);
    const occupiedKeys = new Set<string>([
      ...builderEntries.map((e) => `${e.userId}_${e.rosterDate}`),
      ...requests.filter((r) => r.status !== 'REJECTED').map((r) => `${r.userId}_${r.rosterDate}`),
    ]);
    const policyShiftByRole = new Map<string, number>();
    rolePolicies.forEach((p) => {
      if (p.defaultShiftId) policyShiftByRole.set(p.roleName, p.defaultShiftId);
    });
    const fallbackShiftId = shifts[0]?.id || null;
    if (!fallbackShiftId) {
      toast.error('Create at least one shift first');
      return;
    }

    // Group empty dates by shiftId for fast bulk API calls
    const groups = new Map<string, { shiftId: number; userId: number; dates: string[] }>();
    let totalCells = 0;
    builderStaff.forEach((person) => {
      const targetShiftId = policyShiftByRole.get(person.roleName || '') || fallbackShiftId;
      const emptyDates = dates.filter((d) => !occupiedKeys.has(`${person.userId}_${d}`));
      if (emptyDates.length > 0) {
        groups.set(`${person.userId}_${targetShiftId}`, {
          shiftId: targetShiftId,
          userId: person.userId,
          dates: emptyDates,
        });
        totalCells += emptyDates.length;
      }
    });

    if (totalCells === 0) {
      toast.success('No empty cells left to fill.');
      return;
    }

    setIsBulkRunning(true);
    try {
      await Promise.all(
        Array.from(groups.values()).map((g) =>
          bulkAssignRosterApi({
            userIds: [g.userId],
            dates: g.dates,
            branchId,
            entryKind: 'SHIFT',
            shiftId: g.shiftId,
            holidayTypeId: null,
            dayPortion: 'FULL_DAY',
            notes: 'Bulk fill default shift',
          }),
        ),
      );
      toast.success(`Filled ${totalCells} empty cell(s) with default shifts`);
      await loadBuilderData(selectedMonth);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to fill empty cells');
    } finally {
      setIsBulkRunning(false);
    }
  };

  const openBulkAssignModal = () => {
    if (!selectedMonth) return;
    const allDates = getMonthDateList(selectedMonth.monthYear);
    setBulkRoleFilter('ALL');
    setBulkKind('SHIFT');
    setBulkShiftId(String(shifts[0]?.id || ''));
    setBulkHolidayId(String(holidayTypes[0]?.id || ''));
    setBulkDateFrom(allDates[0] || '');
    setBulkDateTo(allDates[allDates.length - 1] || '');
    setBulkWeekdays([0, 1, 2, 3, 4, 5, 6]);
    setBulkOnlyEmpty(true);
    setBulkModalOpen(true);
  };

  const handleBulkAssignSubmit = async () => {
    if (!selectedMonth) return;
    const targetStaff =
      bulkRoleFilter === 'ALL'
        ? builderStaff
        : builderStaff.filter((s) => (s.roleName || '') === bulkRoleFilter);
    if (targetStaff.length === 0) {
      toast.error('No staff match the selected role');
      return;
    }
    const allDates = getMonthDateList(selectedMonth.monthYear).filter((d) => {
      if (bulkDateFrom && d < bulkDateFrom) return false;
      if (bulkDateTo && d > bulkDateTo) return false;
      const jsDay = new Date(`${d}T00:00:00`).getDay(); // 0=Sun..6=Sat
      const mondayIdx = (jsDay + 6) % 7; // 0=Mon..6=Sun
      return bulkWeekdays.includes(mondayIdx);
    });
    if (allDates.length === 0) {
      toast.error('No dates match the selected range & weekdays');
      return;
    }

    setIsBulkRunning(true);
    try {
      if (bulkOnlyEmpty) {
        const occupied = new Set(builderEntries.map((e) => `${e.userId}_${e.rosterDate}`));
        await Promise.all(
          targetStaff.map((person) => {
            const emptyDates = allDates.filter((d) => !occupied.has(`${person.userId}_${d}`));
            if (emptyDates.length === 0) return Promise.resolve(null);
            return bulkAssignRosterApi({
              userIds: [person.userId],
              dates: emptyDates,
              branchId,
              entryKind: bulkKind,
              shiftId: bulkKind === 'SHIFT' ? Number(bulkShiftId) || null : null,
              holidayTypeId: bulkKind === 'OFF' ? Number(bulkHolidayId) || null : null,
              dayPortion: 'FULL_DAY',
              notes: 'Bulk assign',
            });
          }),
        );
      } else {
        await bulkAssignRosterApi({
          userIds: targetStaff.map((s) => s.userId),
          dates: allDates,
          branchId,
          entryKind: bulkKind,
          shiftId: bulkKind === 'SHIFT' ? Number(bulkShiftId) || null : null,
          holidayTypeId: bulkKind === 'OFF' ? Number(bulkHolidayId) || null : null,
          dayPortion: 'FULL_DAY',
          notes: 'Bulk assign',
        });
      }
      toast.success(`Applied bulk schedule to ${targetStaff.length} staff member(s)`);
      setBulkModalOpen(false);
      await loadBuilderData(selectedMonth);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Bulk assign failed');
    } finally {
      setIsBulkRunning(false);
    }
  };

  const handleSetMonthStatus = (targetMonthYear: string, status: MonthlyRosterStatus) => {
    if (status === 'OPEN' && targetMonthYear < currentMonthStr()) {
      toast.error('Cannot open a past month for self-service marking');
      return;
    }
    if (deadline && deadline < todayStr()) {
      toast.error('Submission deadline cannot be in the past');
      return;
    }
    const copy =
      status === 'OPEN'
        ? {
            title: `Open ${targetMonthYear} for Staff?`,
            message: `Staff will be able to mark their off days and preferred shifts for ${targetMonthYear} within their role's HRM rules.`,
            confirmLabel: 'Open Roster',
            loadingLabel: 'Opening...',
            variant: 'primary' as const,
            successMessage: `Roster ${targetMonthYear} is now OPEN for staff marking.`,
          }
        : status === 'LOCKED'
        ? {
            title: `Lock ${targetMonthYear} Roster?`,
            message: `Staff will no longer be able to add or remove markings for ${targetMonthYear} while you finalize the schedule.`,
            confirmLabel: 'Lock Roster',
            loadingLabel: 'Locking...',
            variant: 'warning' as const,
            successMessage: `Roster ${targetMonthYear} is now LOCKED.`,
          }
        : {
            title: `Publish ${targetMonthYear} Roster?`,
            message: `All staff will immediately see the final schedule for ${targetMonthYear} on their My Roster page.`,
            confirmLabel: 'Publish Roster',
            loadingLabel: 'Publishing...',
            variant: 'primary' as const,
            successMessage: `Roster ${targetMonthYear} has been PUBLISHED.`,
          };

    confirm({
      title: copy.title,
      message: copy.message,
      confirmLabel: copy.confirmLabel,
      loadingLabel: copy.loadingLabel,
      variant: copy.variant,
      successMessage: copy.successMessage,
      errorMessage: 'Failed to update monthly roster status.',
      onConfirm: async () => {
        const updated = await upsertMonthlyRosterApi({
          monthYear: targetMonthYear,
          branchId,
          status,
          submissionDeadline: deadline || null,
          notes: monthNotes,
        });
        setSelectedMonth(updated);
        await loadAll();
      },
    });
  };

  const handleDeleteMonth = (mr: MonthlyRosterModel) => {
    confirm({
      title: `Remove ${mr.monthYear} Roster?`,
      message: `This will remove the monthly roster for ${mr.monthYear} and any pending staff requests inside it.`,
      confirmLabel: 'Remove',
      loadingLabel: 'Removing...',
      variant: 'danger',
      successMessage: `Monthly roster ${mr.monthYear} removed.`,
      errorMessage: 'Failed to remove monthly roster.',
      onConfirm: async () => {
        await deleteMonthlyRosterApi(mr.id);
        if (selectedMonth?.id === mr.id) setSelectedMonth(null);
        await loadAll();
      },
    });
  };

  const handleAutoFill = async () => {
    if (!selectedMonth) return;
    setIsAutoFilling(true);
    try {
      const res = await autoFillMonthApi(selectedMonth.id);
      setLastAutoFill(res);
      setGaps(res.gaps);
      toast.success(
        `Auto-filled ${res.assignedCount} shift(s) and approved ${res.approvedOffCount} off request(s)`,
      );
      const r = await listMonthRequestsApi(selectedMonth.id);
      setRequests(r);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Auto-fill failed');
    } finally {
      setIsAutoFilling(false);
    }
  };

  const handleAddStaffing = async () => {
    if (!reqRoleId || !reqShiftId) {
      toast.error('Select a role and a shift');
      return;
    }
    try {
      await createStaffingRequirementApi({
        branchId,
        roleId: Number(reqRoleId),
        shiftId: Number(reqShiftId),
        dayOfWeek: reqMode === 'WEEKDAY' ? Number(reqDayOfWeek) : null,
        specificDate: reqMode === 'DATE' ? reqSpecificDate : null,
        requiredCount: Number(reqCount || 1),
      });
      toast.success('Staffing requirement saved');
      await loadAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save rule');
    }
  };

  const handleDeleteStaffing = async (id: number) => {
    try {
      await deleteStaffingRequirementApi(id);
      toast.success('Requirement removed');
      await loadAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to remove rule');
    }
  };

  const handleReviewSwap = async (swapId: number, action: 'APPROVE' | 'REJECT') => {
    try {
      await reviewSwapApi(swapId, action);
      toast.success(action === 'APPROVE' ? 'Swap approved & roster updated' : 'Swap rejected');
      await loadAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to review swap');
    }
  };

  const staffingColumns: Column<StaffingRequirementModel>[] = [
    {
      key: 'when',
      header: 'Day / Date',
      render: (r) =>
        r.specificDate ? (
          <Badge variant="warning" size="sm">Override: {r.specificDate}</Badge>
        ) : (
          <span className="font-medium text-ink">
            {WEEKDAYS.find((w) => w.value === String(r.dayOfWeek))?.label || '—'}
          </span>
        ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (r) => <span className="font-semibold text-ink">{r.roleName.replace(/_/g, ' ')}</span>,
    },
    {
      key: 'shift',
      header: 'Shift',
      render: (r) => (
        <span className="text-xs text-ink-secondary">
          {r.shiftName} ({r.shiftTime})
        </span>
      ),
    },
    {
      key: 'count',
      header: 'Workers Needed',
      render: (r) => <Badge variant="primary" size="sm">{r.requiredCount} staff</Badge>,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <Button size="icon" variant="ghost" onClick={() => handleDeleteStaffing(r.id)}>
          <TrashIcon className="h-4 w-4 text-danger" />
        </Button>
      ),
    },
  ];

  const requestColumns: Column<RosterRequestModel>[] = [
    {
      key: 'date',
      header: 'Date',
      render: (r) => <span className="font-semibold text-ink">{r.rosterDate}</span>,
    },
    {
      key: 'user',
      header: 'Staff & Role',
      render: (r) => (
        <div>
          <div className="font-semibold text-ink">{r.userName}</div>
          <div className="text-[11px] text-ink-muted">{r.roleName.replace(/_/g, ' ')}</div>
        </div>
      ),
    },
    {
      key: 'marking',
      header: 'Marking',
      render: (r) => (
        <Badge variant={r.requestKind === 'OFF' ? 'warning' : 'info'} size="sm">
          {r.requestKind === 'OFF'
            ? `${r.holidayTypeName || 'OFF'} (${r.dayPortion === 'FULL_DAY' ? 'Full' : 'Half'})`
            : `Prefer ${r.shiftName || 'Shift'}`}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <Badge variant={statusVariant(r.status)} size="sm">{r.status}</Badge>,
    },
  ];

  const pendingAdminSwaps = swaps.filter(
    (s) => s.status === 'PENDING_ADMIN' || s.status === 'PENDING_PEER',
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Roster & HRM"
        badge={activeBranch?.name}
        subtitle="Manage monthly schedules, staff off requests, swaps, and staffing rules in one place."
        actions={
          <Tabs
            activeKey={activeTab}
            onChange={(k) => setActiveTab(k as any)}
            items={[
              { key: 'months', label: 'Monthly Control', icon: CalendarDaysIcon },
              { key: 'builder', label: 'Schedule Grid', icon: SparklesIcon },
              { key: 'staffing', label: `Staffing Needs (${requirements.length})`, icon: UsersIcon },
              { key: 'requests', label: `Requests (${requests.length})`, icon: PlayIcon },
              { key: 'swaps', label: `Swaps (${pendingAdminSwaps})`, icon: ArrowsRightLeftIcon },
              { key: 'setup', label: 'Shifts & Rules', icon: PlusIcon },
            ]}
          />
        }
      />

      {activeTab === 'setup' && <HrmRosterPage embedded initialTab="shifts" />}

      {activeTab === 'months' && (
        <div className="space-y-5">
          {/* Open / Create Month Card */}
          <div className="rounded-xl border border-theme bg-surface p-4">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-ink-muted">
              Open or Update a Monthly Roster
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="space-y-1.5">
                <Input
                  label="Month"
                  type="month"
                  min={currentMonthStr()}
                  value={monthYear}
                  onChange={(e) => setMonthYear(e.target.value)}
                />
                <div className="flex gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={monthYear <= currentMonthStr()}
                    onClick={() => setMonthYear(shiftMonthStr(monthYear, -1))}
                  >
                    Prev
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setMonthYear(shiftMonthStr(monthYear, 1))}
                  >
                    Next Month
                  </Button>
                </div>
              </div>
              <Input
                label="Submission Deadline"
                type="date"
                min={todayStr()}
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
              />
              <Input
                label="Notes (optional)"
                placeholder="e.g. Peak season"
                value={monthNotes}
                onChange={(e) => setMonthNotes(e.target.value)}
              />
              <div className="flex items-end">
                <Button
                  className="w-full"
                  variant="primary"
                  onClick={() => handleSetMonthStatus(monthYear, 'OPEN')}
                >
                  <PlusIcon className="mr-1.5 h-4 w-4" />
                  Open for Staff
                </Button>
              </div>
            </div>
          </div>

          {/* Existing Months List */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {months.map((mr) => {
              const isSelected = selectedMonth?.id === mr.id;
              return (
                <div
                  key={mr.id}
                  onClick={() => setSelectedMonth(mr)}
                  className={`cursor-pointer rounded-xl border p-4 transition ${
                    isSelected
                      ? 'border-primary bg-surface shadow-sm'
                      : 'border-theme bg-surface hover:border-primary/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-bold text-ink">{mr.monthYear}</span>
                    <Badge variant={statusVariant(mr.status)} size="sm">{mr.status}</Badge>
                  </div>
                  <div className="mt-2 space-y-1 text-xs text-ink-muted">
                    <div>Requests: <strong className="text-ink">{mr.requestCount}</strong></div>
                    {mr.submissionDeadline && <div>Deadline: {mr.submissionDeadline}</div>}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {mr.status !== 'OPEN' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSetMonthStatus(mr.monthYear, 'OPEN');
                        }}
                      >
                        Open
                      </Button>
                    )}
                    {mr.status === 'OPEN' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSetMonthStatus(mr.monthYear, 'LOCKED');
                        }}
                      >
                        Lock
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedMonth(mr);
                        setActiveTab('builder');
                      }}
                    >
                      Edit Grid
                    </Button>
                    {mr.status !== 'PUBLISHED' && (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSetMonthStatus(mr.monthYear, 'PUBLISHED');
                        }}
                      >
                        <CheckIcon className="mr-1 h-3.5 w-3.5" />
                        Publish
                      </Button>
                    )}
                    <Button
                      size="icon"
                      variant="danger"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteMonth(mr);
                      }}
                      aria-label={`Remove ${mr.monthYear}`}
                    >
                      <TrashIcon className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Auto-Fill & Gap Panel */}
          {selectedMonth && (
            <div className="space-y-4 rounded-xl border border-theme bg-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-ink">
                    Auto-Fill & Staffing Gaps — {selectedMonth.monthYear}
                  </h3>
                  <p className="text-xs text-ink-muted">
                    Honors non-conflicting staff OFF requests, flags conflicts for your review, and fills shifts fairly by lowest monthly hours.
                  </p>
                </div>
                <Button
                  variant="primary"
                  isLoading={isAutoFilling}
                  onClick={handleAutoFill}
                >
                  <SparklesIcon className="mr-1.5 h-4 w-4" />
                  Auto-Fill Month
                </Button>
              </div>

              {lastAutoFill && lastAutoFill.conflicts.length > 0 && (
                <div className="space-y-2 rounded-lg border border-warning/40 bg-warning/10 p-3">
                  <div className="text-xs font-bold text-warning">
                    Flagged OFF Request Conflicts ({lastAutoFill.conflicts.length}) — Please Review
                  </div>
                  {lastAutoFill.conflicts.map((c, idx) => (
                    <div key={idx} className="text-xs text-ink">
                      <strong>{c.rosterDate}</strong> · {c.roleName.replace(/_/g, ' ')} — {c.message} (
                      {c.requestUserNames.join(', ')})
                    </div>
                  ))}
                </div>
              )}

              {gaps.length > 0 ? (
                <div className="space-y-2 rounded-lg border border-warning-border/60 bg-warning-bg/30 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-warning-text">
                      {gaps.length} understaffed shift slot(s) based on your Staffing Needs rules
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setShowGaps((v) => !v)}
                    >
                      {showGaps ? 'Hide Details' : 'View Details'}
                    </Button>
                  </div>
                  {showGaps && (
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3 pt-1">
                      {gaps.slice(0, 18).map((g, i) => (
                        <div key={i} className="rounded-md border border-theme bg-surface px-2.5 py-1.5 text-xs">
                          <div className="font-semibold text-ink">{g.rosterDate} · {g.shiftName}</div>
                          <div className="text-ink-muted">
                            {g.roleName.replace(/_/g, ' ')} — Need {g.required}, Assigned {g.assigned}{' '}
                            <span className="font-bold text-danger">(Gap {g.gap})</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-ink-muted">
                  No staffing gaps detected for {selectedMonth.monthYear} (define rules in Staffing Needs if empty).
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {activeTab === 'builder' && (
        <div className="space-y-4">
          {!selectedMonth ? (
            <div className="rounded-xl border border-theme bg-surface p-8 text-center text-sm text-ink-muted">
              Select or open a monthly roster in <strong>Monthly Control</strong> first.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-theme bg-surface p-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-base font-extrabold text-ink">
                    {selectedMonth.monthYear}
                  </span>
                  <Badge variant={statusVariant(selectedMonth.status)}>
                    {selectedMonth.status}
                  </Badge>
                  <span className="text-xs text-ink-muted">
                    Click any cell to assign/change shift or off day. Changes save immediately.
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    isLoading={isBulkRunning}
                    onClick={handleApproveAllRequests}
                  >
                    <CheckIcon className="mr-1 h-4 w-4" />
                    Approve All REQs
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    isLoading={isBulkRunning}
                    onClick={handleFillEmptyWithDefault}
                  >
                    Fill Empty
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={openBulkAssignModal}
                  >
                    <UsersIcon className="mr-1 h-4 w-4" />
                    Bulk Assign
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    isLoading={isAutoFilling}
                    onClick={async () => {
                      await handleAutoFill();
                      await loadBuilderData(selectedMonth);
                    }}
                  >
                    <SparklesIcon className="mr-1 h-4 w-4" />
                    Auto-Fill Month
                  </Button>
                  {selectedMonth.status !== 'LOCKED' && selectedMonth.status !== 'PUBLISHED' && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleSetMonthStatus(selectedMonth.monthYear, 'LOCKED')}
                    >
                      Lock
                    </Button>
                  )}
                  {selectedMonth.status !== 'PUBLISHED' && (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => handleSetMonthStatus(selectedMonth.monthYear, 'PUBLISHED')}
                    >
                      <CheckIcon className="mr-1 h-4 w-4" />
                      Publish Roster
                    </Button>
                  )}
                </div>
              </div>

              {isLoadingBuilder ? (
                <div className="rounded-xl border border-theme bg-surface p-8 text-center text-xs text-ink-muted">
                  Loading monthly roster grid...
                </div>
              ) : (
                <RosterMatrixTable
                  monthYear={selectedMonth.monthYear}
                  staff={builderStaff}
                  entries={builderEntries}
                  requests={requests}
                  shifts={shifts}
                  editable
                  toolbarExtra={
                    <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-theme bg-surface-subtle p-2 text-xs">
                      <span className="font-bold text-ink-muted mr-1">Click Mode:</span>
                      <Button
                        type="button"
                        size="sm"
                        variant={paintBrush === 'MODAL' ? 'primary' : 'ghost'}
                        onClick={() => setPaintBrush('MODAL')}
                      >
                        Edit Popup
                      </Button>
                      {shifts.slice(0, 5).map((sh) => {
                        const key = `SHIFT:${sh.id}`;
                        return (
                          <Button
                            key={sh.id}
                            type="button"
                            size="sm"
                            variant={paintBrush === key ? 'primary' : 'ghost'}
                            onClick={() => setPaintBrush(key)}
                          >
                            Paint: {sh.name}
                          </Button>
                        );
                      })}
                      <Button
                        type="button"
                        size="sm"
                        variant={paintBrush === 'OFF' ? 'primary' : 'ghost'}
                        onClick={() => setPaintBrush('OFF')}
                      >
                        Paint: OFF
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={paintBrush === 'CLEAR' ? 'danger' : 'ghost'}
                        onClick={() => setPaintBrush('CLEAR')}
                      >
                        Erase
                      </Button>
                    </div>
                  }
                  onCellClick={async (staff, dateStr, existing, req) => {
                    if (paintBrush !== 'MODAL') {
                      try {
                        if (paintBrush === 'CLEAR') {
                          if (!existing) return;
                          await deleteRosterEntryApi(existing.id);
                          setBuilderEntries((prev) => prev.filter((e) => e.id !== existing.id));
                          return;
                        }
                        const isOff = paintBrush === 'OFF';
                        const shiftId = paintBrush.startsWith('SHIFT:')
                          ? Number(paintBrush.slice(6))
                          : null;
                        const saved = await upsertRosterEntryApi({
                          userId: staff.userId,
                          rosterDate: dateStr,
                          branchId,
                          entryKind: isOff ? 'OFF' : 'SHIFT',
                          shiftId: isOff ? null : shiftId,
                          holidayTypeId: isOff ? holidayTypes[0]?.id || null : null,
                          dayPortion: 'FULL_DAY',
                          notes: '',
                        });
                        setBuilderEntries((prev) => [
                          ...prev.filter((e) => !(e.userId === staff.userId && e.rosterDate === dateStr)),
                          saved,
                        ]);
                      } catch (err: any) {
                        toast.error(err?.response?.data?.message || 'Failed to update cell');
                      }
                      return;
                    }
                    setEditCell({ staff, dateStr, existing });
                    if (existing) {
                      setCellKind(existing.entryKind);
                      setCellShiftId(existing.shiftId ? String(existing.shiftId) : String(shifts[0]?.id || ''));
                      setCellHolidayId(
                        existing.holidayTypeId ? String(existing.holidayTypeId) : String(holidayTypes[0]?.id || ''),
                      );
                      setCellPortion(existing.dayPortion || 'FULL_DAY');
                      setCellNotes(existing.notes || '');
                    } else if (req) {
                      setCellKind(req.requestKind === 'OFF' ? 'OFF' : 'SHIFT');
                      setCellShiftId(req.shiftId ? String(req.shiftId) : String(shifts[0]?.id || ''));
                      setCellHolidayId(
                        req.holidayTypeId ? String(req.holidayTypeId) : String(holidayTypes[0]?.id || ''),
                      );
                      setCellPortion(req.dayPortion || 'FULL_DAY');
                      setCellNotes(req.notes || '');
                    } else {
                      setCellKind('SHIFT');
                      setCellShiftId(String(shifts[0]?.id || ''));
                      setCellHolidayId(String(holidayTypes[0]?.id || ''));
                      setCellPortion('FULL_DAY');
                      setCellNotes('');
                    }
                  }}
                />
              )}
            </>
          )}
        </div>
      )}

      {activeTab === 'staffing' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-theme bg-surface p-4">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-ink-muted">
              Add Daily / Date Override Requirement
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <Select
                label="Role"
                value={reqRoleId}
                onChange={(e) => setReqRoleId(e.target.value)}
                options={rolePolicies.map((p) => ({
                  value: String(p.roleId),
                  label: p.roleName.replace(/_/g, ' '),
                }))}
              />
              <Select
                label="Shift"
                value={reqShiftId}
                onChange={(e) => setReqShiftId(e.target.value)}
                options={shifts.map((s) => ({
                  value: String(s.id),
                  label: `${s.name} (${s.startTime}–${s.endTime})`,
                }))}
              />
              <Select
                label="Rule Type"
                value={reqMode}
                onChange={(e) => setReqMode(e.target.value as 'WEEKDAY' | 'DATE')}
                options={[
                  { value: 'WEEKDAY', label: 'Weekly (Day of Week)' },
                  { value: 'DATE', label: 'Specific Date Override' },
                ]}
              />
              {reqMode === 'WEEKDAY' ? (
                <Select
                  label="Day of Week"
                  value={reqDayOfWeek}
                  onChange={(e) => setReqDayOfWeek(e.target.value)}
                  options={WEEKDAYS}
                />
              ) : (
                <Input
                  label="Specific Date"
                  type="date"
                  min={todayStr()}
                  value={reqSpecificDate}
                  onChange={(e) => setReqSpecificDate(e.target.value)}
                />
              )}
              <Input
                label="Workers Needed"
                type="number"
                min={1}
                value={reqCount}
                onChange={(e) => setReqCount(e.target.value)}
              />
              <div className="flex items-end">
                <Button className="w-full" variant="primary" onClick={handleAddStaffing}>
                  Save Rule
                </Button>
              </div>
            </div>
          </div>

          <DataTable
            columns={staffingColumns}
            data={requirements}
            keyExtractor={(r) => String(r.id)}
            isLoading={isLoading}
            emptyMessage="No staffing requirements yet. Add weekday rules above so Auto-Fill knows how many workers you need."
          />
        </div>
      )}

      {activeTab === 'requests' && (
        <DataTable
          columns={requestColumns}
          data={requests}
          keyExtractor={(r) => String(r.id)}
          isLoading={isLoading}
          emptyMessage={
            selectedMonth
              ? `No staff requests submitted for ${selectedMonth.monthYear} yet.`
              : 'Select or open a monthly roster first.'
          }
        />
      )}

      {activeTab === 'swaps' && (
        <div className="space-y-3">
          {swaps.length === 0 ? (
            <div className="rounded-xl border border-theme bg-surface p-8 text-center text-sm text-ink-muted">
              No off-day swap requests yet.
            </div>
          ) : (
            swaps.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-theme bg-surface p-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-ink">
                      {s.requesterUserName} ({s.requesterDate}) ⇄ {s.targetUserName} ({s.targetDate})
                    </span>
                    <Badge variant="info" size="sm">{s.roleName.replace(/_/g, ' ')}</Badge>
                    <Badge variant={statusVariant(s.status)} size="sm">
                      {s.status.replace(/_/g, ' ')}
                    </Badge>
                  </div>
                  {s.reason && <div className="text-xs text-ink-muted">{s.reason}</div>}
                </div>
                {(s.status === 'PENDING_ADMIN' || s.status === 'PENDING_PEER') && (
                  <div className="flex gap-2">
                    <Button size="sm" variant="primary" onClick={() => handleReviewSwap(s.id, 'APPROVE')}>
                      Approve & Swap
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => handleReviewSwap(s.id, 'REJECT')}>
                      Reject
                    </Button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
      <Modal
        isOpen={Boolean(editCell)}
        onClose={() => setEditCell(null)}
        title={`Edit Roster: ${editCell?.staff.userName || ''} (${editCell?.dateStr || ''})`}
      >
        <div className="space-y-4">
          <Select
            label="Assignment Type"
            value={cellKind}
            onChange={(e) => setCellKind(e.target.value as RosterEntryKind)}
            options={[
              { value: 'SHIFT', label: 'Working Shift' },
              { value: 'OFF', label: 'Off Day / Holiday' },
            ]}
          />
          {cellKind === 'SHIFT' ? (
            <Select
              label="Shift"
              value={cellShiftId}
              onChange={(e) => setCellShiftId(e.target.value)}
              options={shifts.map((s) => ({
                value: String(s.id),
                label: `${s.name} (${s.displayTime || `${s.startTime}–${s.endTime}`})`,
              }))}
            />
          ) : (
            <>
              <Select
                label="Holiday / Off Type"
                value={cellHolidayId}
                onChange={(e) => setCellHolidayId(e.target.value)}
                options={holidayTypes.map((h) => ({
                  value: String(h.id),
                  label: h.name,
                }))}
              />
              <Select
                label="Day Portion"
                value={cellPortion}
                onChange={(e) => setCellPortion(e.target.value as DayPortion)}
                options={[
                  { value: 'FULL_DAY', label: 'Full Day' },
                  { value: 'HALF_DAY_MORNING', label: 'Half Day (Morning)' },
                  { value: 'HALF_DAY_EVENING', label: 'Half Day (Evening)' },
                ]}
              />
            </>
          )}
          <Input
            label="Notes (optional)"
            value={cellNotes}
            onChange={(e) => setCellNotes(e.target.value)}
            placeholder="Optional note..."
          />
          <div className="flex items-center justify-between pt-2">
            {editCell?.existing ? (
              <Button
                type="button"
                variant="danger"
                size="sm"
                isLoading={isSavingCell}
                onClick={async () => {
                  if (!editCell?.existing) return;
                  setIsSavingCell(true);
                  try {
                    await deleteRosterEntryApi(editCell.existing.id);
                    toast.success('Cell cleared');
                    setEditCell(null);
                    await loadBuilderData(selectedMonth);
                  } catch (err: any) {
                    toast.error(err?.response?.data?.message || 'Failed to clear cell');
                  } finally {
                    setIsSavingCell(false);
                  }
                }}
              >
                Clear Cell
              </Button>
            ) : (
              <div />
            )}
            <div className="flex gap-2">
              <Button type="button" variant="secondary" onClick={() => setEditCell(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                isLoading={isSavingCell}
                onClick={async () => {
                  if (!editCell) return;
                  setIsSavingCell(true);
                  try {
                    await upsertRosterEntryApi({
                      userId: editCell.staff.userId,
                      rosterDate: editCell.dateStr,
                      branchId,
                      entryKind: cellKind,
                      shiftId: cellKind === 'SHIFT' ? Number(cellShiftId) || null : null,
                      holidayTypeId: cellKind === 'OFF' ? Number(cellHolidayId) || null : null,
                      dayPortion: cellKind === 'OFF' ? cellPortion : 'FULL_DAY',
                      notes: cellNotes.trim(),
                    });
                    toast.success(
                      selectedMonth?.status === 'PUBLISHED'
                        ? 'Published roster updated!'
                        : 'Roster updated!',
                    );
                    setEditCell(null);
                    await loadBuilderData(selectedMonth);
                  } catch (err: any) {
                    toast.error(err?.response?.data?.message || 'Failed to save roster cell');
                  } finally {
                    setIsSavingCell(false);
                  }
                }}
              >
                Save
              </Button>
            </div>
          </div>
        </div>
      </Modal>
      <Modal
        isOpen={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        title={`Bulk Assign Roster — ${selectedMonth?.monthYear || ''}`}
      >
        <div className="space-y-4">
          <Select
            label="Apply To Staff"
            value={bulkRoleFilter}
            onChange={(e) => setBulkRoleFilter(e.target.value)}
            options={[
              { value: 'ALL', label: `All Branch Staff (${builderStaff.length})` },
              ...Array.from(new Set(builderStaff.map((s) => s.roleName).filter(Boolean))).map((r) => ({
                value: String(r),
                label: String(r).replace(/_/g, ' '),
              })),
            ]}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="From Date"
              type="date"
              value={bulkDateFrom}
              onChange={(e) => setBulkDateFrom(e.target.value)}
            />
            <Input
              label="To Date"
              type="date"
              value={bulkDateTo}
              onChange={(e) => setBulkDateTo(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <span className="block text-xs font-bold uppercase tracking-wider text-ink-muted">
              Weekdays
            </span>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((wd) => {
                const num = Number(wd.value);
                const active = bulkWeekdays.includes(num);
                return (
                  <Button
                    key={wd.value}
                    type="button"
                    size="sm"
                    variant={active ? 'primary' : 'secondary'}
                    onClick={() =>
                      setBulkWeekdays((prev) =>
                        prev.includes(num) ? prev.filter((x) => x !== num) : [...prev, num],
                      )
                    }
                  >
                    {wd.label.slice(0, 3)}
                  </Button>
                );
              })}
            </div>
          </div>
          <Select
            label="Assignment Type"
            value={bulkKind}
            onChange={(e) => setBulkKind(e.target.value as RosterEntryKind)}
            options={[
              { value: 'SHIFT', label: 'Working Shift' },
              { value: 'OFF', label: 'Off Day / Holiday' },
            ]}
          />
          {bulkKind === 'SHIFT' ? (
            <Select
              label="Shift"
              value={bulkShiftId}
              onChange={(e) => setBulkShiftId(e.target.value)}
              options={shifts.map((s) => ({
                value: String(s.id),
                label: `${s.name} (${s.displayTime || `${s.startTime}–${s.endTime}`})`,
              }))}
            />
          ) : (
            <Select
              label="Holiday / Off Type"
              value={bulkHolidayId}
              onChange={(e) => setBulkHolidayId(e.target.value)}
              options={holidayTypes.map((h) => ({ value: String(h.id), label: h.name }))}
            />
          )}
          <div className="flex items-center gap-2 text-xs text-ink">
            <Button
              type="button"
              size="sm"
              variant={bulkOnlyEmpty ? 'primary' : 'secondary'}
              onClick={() => setBulkOnlyEmpty(!bulkOnlyEmpty)}
            >
              {bulkOnlyEmpty ? '✓ Only Empty Cells' : 'Overwrite Existing'}
            </Button>
            <span className="text-ink-muted">
              {bulkOnlyEmpty
                ? 'Keeps existing OFF days & shifts safe.'
                : 'Replaces already assigned entries.'}
            </span>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setBulkModalOpen(false)}>
              Cancel
            </Button>
            <Button type="button" variant="primary" isLoading={isBulkRunning} onClick={handleBulkAssignSubmit}>
              Apply Bulk Schedule
            </Button>
          </div>
        </div>
      </Modal>
      {confirmDialog}
    </div>
  );
}
