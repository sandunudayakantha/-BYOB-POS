import React, { useCallback, useEffect, useState } from 'react';
import { useBranch } from '@/contexts/BranchContext';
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
  const { shifts, rolePolicies } = useHrmConfigUseCase();
  const { confirm, confirmDialog } = useConfirmAction();

  const [activeTab, setActiveTab] = useState<'months' | 'staffing' | 'requests' | 'swaps'>('months');
  const [months, setMonths] = useState<MonthlyRosterModel[]>([]);
  const [selectedMonth, setSelectedMonth] = useState<MonthlyRosterModel | null>(null);
  const [requirements, setRequirements] = useState<StaffingRequirementModel[]>([]);
  const [requests, setRequests] = useState<RosterRequestModel[]>([]);
  const [gaps, setGaps] = useState<GapItemModel[]>([]);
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

  useEffect(() => {
    if (!selectedMonth) {
      setRequests([]);
      setGaps([]);
      return;
    }
    Promise.all([
      listMonthRequestsApi(selectedMonth.id),
      getMonthGapsApi(selectedMonth.id),
    ])
      .then(([r, g]) => {
        setRequests(r);
        setGaps(g);
      })
      .catch(() => {});
  }, [selectedMonth]);

  useEffect(() => {
    if (!reqRoleId && rolePolicies.length > 0) setReqRoleId(String(rolePolicies[0].roleId));
    if (!reqShiftId && shifts.length > 0) setReqShiftId(String(shifts[0].id));
  }, [rolePolicies, shifts, reqRoleId, reqShiftId]);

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

  const pendingAdminSwaps = swaps.filter((s) => s.status === 'PENDING_ADMIN').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Roster Planning & Auto-Fill"
        badge={activeBranch?.name}
        subtitle="Open monthly rosters for staff self-service, define staffing requirements, auto-fill shifts, resolve gaps, and approve off-day swaps."
        actions={
          <Tabs
            activeKey={activeTab}
            onChange={(k) => setActiveTab(k as any)}
            items={[
              { key: 'months', label: 'Monthly Control', icon: CalendarDaysIcon },
              { key: 'staffing', label: `Staffing Needs (${requirements.length})`, icon: UsersIcon },
              { key: 'requests', label: `Requests (${requests.length})`, icon: PlayIcon },
              { key: 'swaps', label: `Swaps (${pendingAdminSwaps})`, icon: ArrowsRightLeftIcon },
            ]}
          />
        }
      />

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
                <div className="space-y-1.5 rounded-lg border border-danger/30 bg-danger/5 p-3">
                  <div className="text-xs font-bold text-danger">
                    Understaffed Gaps ({gaps.length})
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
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
      {confirmDialog}
    </div>
  );
}
