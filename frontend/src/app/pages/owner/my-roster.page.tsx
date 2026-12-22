import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useBranch } from '@/contexts/BranchContext';
import { useAuth } from '@/contexts/AuthContext';
import {
  cancelSwapApi,
  createMyRosterRequestApi,
  createSwapApi,
  deleteMyRosterRequestApi,
  getMyRosterApi,
  listMySwapsApi,
  listMyVisibleMonthsApi,
  respondSwapApi,
  type MonthlyRosterModel,
  type MyRosterBundleModel,
  type OffSwapModel,
  type RosterRequestModel,
} from '@/app/data/http/hrm/hrm-planning.api';
import { Badge } from '@/atomic/atm.badge';
import { Button } from '@/atomic/atm.button';
import { Input } from '@/atomic/atm.input';
import { Select } from '@/atomic/atm.select';
import { Modal } from '@/atomic/obj.modal';
import toast from 'react-hot-toast';
import {
  ArrowsRightLeftIcon,
  CalendarDaysIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  UsersIcon,
} from '@heroicons/react/24/outline';
import type { DayPortion, HrmRosterEntryModel } from '@/app/models/hrm.model';

function currentMonthStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function shiftMonth(monthYear: string, delta: number): string {
  const [y, m] = monthYear.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function monthLabel(monthYear: string): string {
  const [y, m] = monthYear.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

function allDatesInMonth(monthYear: string): string[] {
  const [y, m] = monthYear.split('-').map(Number);
  const count = new Date(y, m, 0).getDate();
  return Array.from({ length: count }, (_, i) => {
    const day = String(i + 1).padStart(2, '0');
    return `${y}-${String(m).padStart(2, '0')}-${day}`;
  });
}

function shortDay(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
  });
}

function statusBadgeVariant(status?: string): 'success' | 'info' | 'warning' | 'danger' | 'default' {
  if (status === 'OPEN') return 'info';
  if (status === 'PUBLISHED' || status === 'APPROVED') return 'success';
  if (status === 'LOCKED' || status === 'PENDING_ADMIN' || status === 'PENDING_PEER') return 'warning';
  if (status === 'REJECTED' || status === 'CANCELLED') return 'danger';
  return 'default';
}

export function MyRosterPage() {
  const { user } = useAuth();
  const { activeBranch } = useBranch();
  const branchId = Number(activeBranch?._id || activeBranch?.id || 0) || null;

  const [monthYear, setMonthYear] = useState(currentMonthStr);
  const [visibleMonths, setVisibleMonths] = useState<MonthlyRosterModel[]>([]);
  const [hasAutoSelected, setHasAutoSelected] = useState(false);
  const [activeTab, setActiveTab] = useState<'own' | 'team' | 'swaps'>('own');
  const [bundle, setBundle] = useState<MyRosterBundleModel | null>(null);
  const [swaps, setSwaps] = useState<OffSwapModel[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Mark Day Modal
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [reqKind, setReqKind] = useState<'OFF' | 'PREFERRED_SHIFT'>('OFF');
  const [holidayTypeId, setHolidayTypeId] = useState('');
  const [shiftId, setShiftId] = useState('');
  const [dayPortion, setDayPortion] = useState<DayPortion>('FULL_DAY');
  const [reqNotes, setReqNotes] = useState('');
  const [isSavingReq, setIsSavingReq] = useState(false);

  // Swap Modal
  const [swapModalOpen, setSwapModalOpen] = useState(false);
  const [swapMyDate, setSwapMyDate] = useState('');
  const [swapPeerId, setSwapPeerId] = useState('');
  const [swapTargetDate, setSwapTargetDate] = useState('');
  const [swapReason, setSwapReason] = useState('');
  const [isSavingSwap, setIsSavingSwap] = useState(false);

  // Fetch open/published months and auto-jump to the first OPEN month
  useEffect(() => {
    listMyVisibleMonthsApi(branchId)
      .then((list) => {
        setVisibleMonths(list);
        if (!hasAutoSelected && list.length > 0) {
          const openOne = list.find((m) => m.status === 'OPEN') || list[0];
          if (openOne) setMonthYear(openOne.monthYear);
          setHasAutoSelected(true);
        }
      })
      .catch(() => {});
  }, [branchId, hasAutoSelected]);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [b, s] = await Promise.all([
        getMyRosterApi(monthYear, branchId),
        listMySwapsApi(),
      ]);
      setBundle(b);
      setSwaps(s);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to load roster');
    } finally {
      setIsLoading(false);
    }
  }, [monthYear, branchId]);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    Promise.all([getMyRosterApi(monthYear, branchId), listMySwapsApi()])
      .then(([b, s]) => {
        if (!active) return;
        setBundle(b);
        setSwaps(s);
      })
      .catch((err: any) => {
        if (!active) return;
        toast.error(err?.response?.data?.message || err?.message || 'Failed to load roster');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [monthYear, branchId]);

  const monthDates = useMemo(() => allDatesInMonth(monthYear), [monthYear]);

  // Leading empty cells for Mon-first calendar grid (0=Mon .. 6=Sun)
  const leadingEmptyDays = useMemo(() => {
    const [y, m] = monthYear.split('-').map(Number);
    const jsDay = new Date(y, m - 1, 1).getDay(); // 0=Sun..6=Sat
    return (jsDay + 6) % 7;
  }, [monthYear]);

  const reqByDate = useMemo(() => {
    const m = new Map<string, RosterRequestModel>();
    (bundle?.myRequests || []).forEach((r) => m.set(r.rosterDate, r));
    return m;
  }, [bundle]);

  const mySchedByDate = useMemo(() => {
    const m = new Map<string, HrmRosterEntryModel>();
    (bundle?.mySchedule || []).forEach((e) => m.set(e.rosterDate, e));
    return m;
  }, [bundle]);

  const teamGroupedByDate = useMemo(() => {
    const map = new Map<string, HrmRosterEntryModel[]>();
    (bundle?.teamSchedule || []).forEach((e) => {
      const list = map.get(e.rosterDate) || [];
      list.push(e);
      map.set(e.rosterDate, list);
    });
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [bundle]);

  const monthStatus = bundle?.monthlyRoster?.status || 'NOT_OPEN';
  const isOpenForMarking = monthStatus === 'OPEN';
  const isPublished = monthStatus === 'PUBLISHED';

  const openMarkModal = (dateStr: string) => {
    if (!isOpenForMarking) return;
    setSelectedDate(dateStr);
    setReqKind('OFF');
    setHolidayTypeId(String(bundle?.holidayTypes?.[0]?.id || ''));
    setShiftId(String(bundle?.shifts?.[0]?.id || ''));
    setDayPortion('FULL_DAY');
    setReqNotes('');
  };

  const handleSaveRequest = async () => {
    if (!selectedDate) return;
    setIsSavingReq(true);
    try {
      await createMyRosterRequestApi({
        monthYear,
        branchId,
        rosterDate: selectedDate,
        requestKind: reqKind,
        holidayTypeId: reqKind === 'OFF' ? Number(holidayTypeId) : null,
        shiftId: reqKind === 'PREFERRED_SHIFT' ? Number(shiftId) : null,
        dayPortion: reqKind === 'OFF' ? dayPortion : 'FULL_DAY',
        notes: reqNotes,
      });
      toast.success('Marking saved');
      setSelectedDate(null);
      await loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Rule limit reached');
    } finally {
      setIsSavingReq(false);
    }
  };

  const handleRemoveRequest = async (reqId: number) => {
    try {
      await deleteMyRosterRequestApi(reqId);
      toast.success('Marking removed');
      await loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Could not remove marking');
    }
  };

  const openSwapModal = (prefillDate?: string) => {
    setSwapMyDate(prefillDate || monthDates[0] || '');
    setSwapTargetDate(prefillDate || monthDates[0] || '');
    setSwapPeerId(String(bundle?.sameRolePeers?.[0]?.id || ''));
    setSwapReason('');
    setSwapModalOpen(true);
  };

  const handleCreateSwap = async () => {
    if (!swapPeerId || !swapMyDate || !swapTargetDate) return;
    setIsSavingSwap(true);
    try {
      await createSwapApi({
        branchId,
        requesterDate: swapMyDate,
        targetUserId: Number(swapPeerId),
        targetDate: swapTargetDate,
        reason: swapReason,
      });
      toast.success('Swap request sent');
      setSwapModalOpen(false);
      setActiveTab('swaps');
      await loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to send swap');
    } finally {
      setIsSavingSwap(false);
    }
  };

  const handleRespondSwap = async (swapId: number, action: 'ACCEPT' | 'REJECT') => {
    try {
      await respondSwapApi(swapId, action);
      toast.success(action === 'ACCEPT' ? 'Accepted! Waiting for admin approval.' : 'Swap declined');
      await loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to respond');
    }
  };

  const handleCancelSwap = async (swapId: number) => {
    try {
      await cancelSwapApi(swapId);
      toast.success('Swap cancelled');
      await loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to cancel');
    }
  };

  const incomingPendingCount = swaps.filter(
    (s) => s.targetUserId === Number(user?.id) && s.status === 'PENDING_PEER',
  ).length;

  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-10">
      {/* Mobile-First Sticky Month Header */}
      <div className="rounded-2xl border border-theme bg-surface p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <Button
            size="icon"
            variant="secondary"
            onClick={() => setMonthYear(shiftMonth(monthYear, -1))}
            aria-label="Previous Month"
            className="h-10 w-10 rounded-xl"
          >
            <ChevronLeftIcon className="h-5 w-5" />
          </Button>

          <div className="text-center">
            <h1 className="text-base font-bold text-ink sm:text-lg">{monthLabel(monthYear)}</h1>
            <div className="mt-0.5 flex items-center justify-center gap-2">
              <Badge variant={statusBadgeVariant(monthStatus)} size="sm">
                {monthStatus === 'NOT_OPEN' ? 'Not Open Yet' : monthStatus}
              </Badge>
              {bundle?.roleName && (
                <span className="text-xs text-ink-muted">{bundle.roleName.replace(/_/g, ' ')}</span>
              )}
            </div>
          </div>

          <Button
            size="icon"
            variant="secondary"
            onClick={() => setMonthYear(shiftMonth(monthYear, 1))}
            aria-label="Next Month"
            className="h-10 w-10 rounded-xl"
          >
            <ChevronRightIcon className="h-5 w-5" />
          </Button>
        </div>

        {isOpenForMarking && bundle?.monthlyRoster?.submissionDeadline && (
          <p className="mt-3 rounded-lg bg-info/10 px-3 py-2 text-center text-xs font-medium text-info">
            Roster open — mark your off days before{' '}
            <strong>{bundle.monthlyRoster.submissionDeadline}</strong>
          </p>
        )}

        {/* Quick-Access Pills for Open / Locked / Published Months */}
        {visibleMonths.length > 0 && (
          <div className="mt-3 flex gap-1.5 overflow-x-auto pb-0.5">
            {visibleMonths.map((vm) => {
              const active = vm.monthYear === monthYear;
              return (
                <Button
                  key={vm.id}
                  size="sm"
                  variant={active ? 'primary' : 'outline'}
                  onClick={() => setMonthYear(vm.monthYear)}
                  className="shrink-0 whitespace-nowrap text-xs"
                >
                  {vm.monthYear} · {vm.status}
                </Button>
              );
            })}
          </div>
        )}
      </div>

      {/* Horizontal Scrollable Quota Strip */}
      {bundle && (
        <div className="flex gap-2.5 overflow-x-auto pb-1">
          <div className="min-w-[130px] shrink-0 rounded-xl border border-theme bg-surface p-3">
            <div className="text-[11px] font-medium text-ink-muted">Monthly Offs</div>
            <div className="mt-1 text-lg font-bold text-ink">
              {bundle.monthlyOffUsed}
              <span className="text-sm font-normal text-ink-muted"> / {bundle.monthlyOffAllowed}</span>
            </div>
          </div>
          {bundle.quotas.map((q) => (
            <div
              key={q.holidayTypeId}
              className="min-w-[135px] shrink-0 rounded-xl border border-theme bg-surface p-3"
            >
              <div className="truncate text-[11px] font-medium text-ink-muted">
                {q.holidayTypeName}
              </div>
              <div className="mt-1 text-base font-bold text-ink">
                {q.monthlyUsed}
                {q.monthlyAllowed > 0 && (
                  <span className="text-xs font-normal text-ink-muted"> / {q.monthlyAllowed} mo</span>
                )}
              </div>
              {q.maxConsecutiveDays && (
                <div className="text-[10px] text-ink-muted">Max {q.maxConsecutiveDays} in a row</div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Thumb-Friendly Segmented Tabs */}
      <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-theme bg-surface-subtle p-1">
        <Button
          size="sm"
          variant={activeTab === 'own' ? 'primary' : 'ghost'}
          onClick={() => setActiveTab('own')}
          className="w-full py-2.5 text-xs"
        >
          <CalendarDaysIcon className="mr-1 h-4 w-4" />
          My Roster
        </Button>
        <Button
          size="sm"
          variant={activeTab === 'team' ? 'primary' : 'ghost'}
          onClick={() => setActiveTab('team')}
          className="w-full py-2.5 text-xs"
        >
          <UsersIcon className="mr-1 h-4 w-4" />
          Team
        </Button>
        <Button
          size="sm"
          variant={activeTab === 'swaps' ? 'primary' : 'ghost'}
          onClick={() => setActiveTab('swaps')}
          className="w-full py-2.5 text-xs"
        >
          <ArrowsRightLeftIcon className="mr-1 h-4 w-4" />
          Swaps{incomingPendingCount > 0 ? ` (${incomingPendingCount})` : ''}
        </Button>
      </div>

      {/* Main Content */}
      {isLoading ? (
        <div className="rounded-2xl border border-theme bg-surface p-8 text-center text-sm text-ink-muted">
          Loading your roster...
        </div>
      ) : activeTab === 'own' ? (
        <div className="space-y-2.5">
          {!isOpenForMarking && !isPublished && (
            <div className="rounded-2xl border border-theme bg-surface p-6 text-center text-sm text-ink-muted">
              {monthStatus === 'LOCKED'
                ? 'This month is locked while admin finalizes the schedule.'
                : 'This month has not been opened by your admin yet.'}
            </div>
          )}

          {(isOpenForMarking || isPublished) && (
            <div className="rounded-2xl border border-theme bg-surface p-3 sm:p-4">
              {/* Day-of-week headers */}
              <div className="mb-2 grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase tracking-wider text-ink-muted sm:text-xs">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((wd) => (
                  <div key={wd} className="py-1">
                    {wd}
                  </div>
                ))}
              </div>

              {/* 7-column Interactive Calendar Grid */}
              <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                {Array.from({ length: leadingEmptyDays }).map((_, i) => (
                  <div key={`empty-${i}`} className="min-h-[58px] sm:min-h-[68px]" />
                ))}

                {monthDates.map((dateStr) => {
                  const dayNum = Number(dateStr.split('-')[2]);
                  const isPast = dateStr < todayStr();
                  const isToday = dateStr === todayStr();
                  const req = reqByDate.get(dateStr);
                  const entry = mySchedByDate.get(dateStr);

                  let cellStyle = 'border-theme bg-surface-subtle/60 text-ink';
                  let subLabel = '';
                  if (isPublished && entry) {
                    if (entry.entryKind === 'OFF') {
                      cellStyle = 'border-warning/50 bg-warning/15 text-ink';
                      subLabel = entry.holidayTypeName || 'OFF';
                    } else {
                      cellStyle = 'border-success/50 bg-success/15 text-ink';
                      subLabel = entry.shiftName || 'Shift';
                    }
                  } else if (req) {
                    if (req.requestKind === 'OFF') {
                      cellStyle = 'border-warning/60 bg-warning/15 text-ink';
                      subLabel = req.holidayTypeName || 'OFF';
                    } else {
                      cellStyle = 'border-info/60 bg-info/15 text-ink';
                      subLabel = req.shiftName || 'Pref';
                    }
                  } else if (isPast) {
                    cellStyle = 'border-theme/50 bg-surface-subtle/20 text-ink-muted opacity-60';
                    subLabel = '';
                  }

                  const clickable =
                    (isOpenForMarking && (!isPast || Boolean(req))) ||
                    (isPublished && !isPast && Boolean(entry) && Boolean(bundle?.sameRolePeers.length));

                  return (
                    <Button
                      key={dateStr}
                      variant="ghost"
                      disabled={!clickable}
                      onClick={() => {
                        if (isOpenForMarking) {
                          if (req) {
                            handleRemoveRequest(req.id);
                          } else if (!isPast) {
                            openMarkModal(dateStr);
                          }
                        } else if (isPublished && !isPast && entry) {
                          openSwapModal(dateStr);
                        }
                      }}
                      className={`flex min-h-[58px] w-full flex-col items-center justify-between rounded-xl border p-1.5 text-center transition sm:min-h-[68px] ${cellStyle} ${
                        isToday ? 'ring-2 ring-primary' : ''
                      }`}
                    >
                      <span className="text-xs font-bold sm:text-sm">{dayNum}</span>
                      <span className="w-full truncate text-[9px] font-semibold leading-tight sm:text-[10px]">
                        {subLabel || (isOpenForMarking && !isPast ? '+' : '')}
                      </span>
                    </Button>
                  );
                })}
              </div>

              {/* Compact Legend & Hint */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-theme pt-2.5 text-[11px] text-ink-muted">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-sm bg-warning/50" /> OFF
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-sm bg-info/50" /> Preferred
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-sm bg-success/50" /> Shift
                  </span>
                </div>
                <span>
                  {isOpenForMarking
                    ? 'Tap a day to mark • Tap a marked day to remove'
                    : isPublished
                    ? 'Tap a shift day to request swap'
                    : ''}
                </span>
              </div>
            </div>
          )}
        </div>
      ) : activeTab === 'team' ? (
        <div className="space-y-3">
          {!isPublished ? (
            <div className="rounded-2xl border border-theme bg-surface p-6 text-center text-sm text-ink-muted">
              Team schedule will appear once admin publishes {monthLabel(monthYear)}.
            </div>
          ) : teamGroupedByDate.length === 0 ? (
            <div className="rounded-2xl border border-theme bg-surface p-6 text-center text-sm text-ink-muted">
              No team entries published yet.
            </div>
          ) : (
            teamGroupedByDate.map(([dateStr, items]) => (
              <div key={dateStr} className="rounded-xl border border-theme bg-surface p-3.5">
                <div className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-muted">
                  {shortDay(dateStr)}
                </div>
                <div className="space-y-1.5">
                  {items.map((e) => (
                    <div key={e.id} className="flex items-center justify-between text-xs">
                      <span className="font-medium text-ink">{e.userName}</span>
                      <Badge variant={e.entryKind === 'OFF' ? 'warning' : 'success'} size="sm">
                        {e.entryKind === 'OFF' ? e.holidayTypeName || 'OFF' : e.shiftName || 'SHIFT'}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <Button
            className="w-full"
            variant="primary"
            disabled={!bundle?.sameRolePeers.length}
            onClick={() => openSwapModal()}
          >
            <ArrowsRightLeftIcon className="mr-1.5 h-4 w-4" />
            Request Mutual Off-Day Swap
          </Button>
          {!bundle?.sameRolePeers.length && (
            <p className="text-center text-xs text-ink-muted">
              No coworkers with your same role are available to swap with.
            </p>
          )}
          {swaps.length === 0 ? (
            <div className="rounded-2xl border border-theme bg-surface p-6 text-center text-sm text-ink-muted">
              No swap requests yet.
            </div>
          ) : (
            swaps.map((s) => {
              const isIncoming = s.targetUserId === Number(user?.id);
              const isMine = s.requesterUserId === Number(user?.id);
              return (
                <div key={s.id} className="space-y-2 rounded-xl border border-theme bg-surface p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-ink">
                      {s.requesterUserName} ({s.requesterDate}) ⇄ {s.targetUserName} ({s.targetDate})
                    </span>
                    <Badge variant={statusBadgeVariant(s.status)} size="sm">
                      {s.status.replace(/_/g, ' ')}
                    </Badge>
                  </div>
                  {s.reason && <p className="text-xs text-ink-muted">{s.reason}</p>}
                  {s.adminNote && (
                    <p className="text-xs text-info">Admin note: {s.adminNote}</p>
                  )}
                  <div className="flex gap-2 pt-1">
                    {isIncoming && s.status === 'PENDING_PEER' && (
                      <>
                        <Button size="sm" variant="primary" onClick={() => handleRespondSwap(s.id, 'ACCEPT')}>
                          Accept
                        </Button>
                        <Button size="sm" variant="danger" onClick={() => handleRespondSwap(s.id, 'REJECT')}>
                          Decline
                        </Button>
                      </>
                    )}
                    {isMine && (s.status === 'PENDING_PEER' || s.status === 'PENDING_ADMIN') && (
                      <Button size="sm" variant="outline" onClick={() => handleCancelSwap(s.id)}>
                        Cancel
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Mark Day Modal */}
      <Modal
        isOpen={Boolean(selectedDate)}
        onClose={() => setSelectedDate(null)}
        title={selectedDate ? `Mark ${shortDay(selectedDate)}` : 'Mark Day'}
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant={reqKind === 'OFF' ? 'primary' : 'secondary'}
              onClick={() => setReqKind('OFF')}
            >
              Request OFF
            </Button>
            <Button
              variant={reqKind === 'PREFERRED_SHIFT' ? 'primary' : 'secondary'}
              onClick={() => setReqKind('PREFERRED_SHIFT')}
            >
              Preferred Shift
            </Button>
          </div>

          {reqKind === 'OFF' ? (
            <>
              <Select
                label="Off / Holiday Type"
                value={holidayTypeId}
                onChange={(e) => setHolidayTypeId(e.target.value)}
                options={(bundle?.holidayTypes || []).map((h) => ({
                  value: String(h.id),
                  label: `${h.name}${h.isPaid ? ' (Paid)' : ' (Unpaid)'}`,
                }))}
              />
              <Select
                label="Day Portion"
                value={dayPortion}
                onChange={(e) => setDayPortion(e.target.value as DayPortion)}
                options={[
                  { value: 'FULL_DAY', label: 'Full Day' },
                  { value: 'HALF_DAY_AM', label: 'Half Day (Morning)' },
                  { value: 'HALF_DAY_PM', label: 'Half Day (Evening)' },
                ]}
              />
            </>
          ) : (
            <Select
              label="Preferred Shift"
              value={shiftId}
              onChange={(e) => setShiftId(e.target.value)}
              options={(bundle?.shifts || []).map((s) => ({
                value: String(s.id),
                label: `${s.name} (${s.startTime}–${s.endTime})`,
              }))}
            />
          )}

          <Input
            label="Note (optional)"
            placeholder="Reason or preference"
            value={reqNotes}
            onChange={(e) => setReqNotes(e.target.value)}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setSelectedDate(null)}>
              Cancel
            </Button>
            <Button variant="primary" isLoading={isSavingReq} onClick={handleSaveRequest}>
              Save Marking
            </Button>
          </div>
        </div>
      </Modal>

      {/* Mutual Swap Modal */}
      <Modal
        isOpen={swapModalOpen}
        onClose={() => setSwapModalOpen(false)}
        title="Request Off-Day Swap (Same Role)"
      >
        <div className="space-y-4">
          <Select
            label="Coworker (Same Role)"
            value={swapPeerId}
            onChange={(e) => setSwapPeerId(e.target.value)}
            options={(bundle?.sameRolePeers || []).map((p) => ({
              value: String(p.id),
              label: p.name,
            }))}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Your Date"
              type="date"
              min={todayStr()}
              value={swapMyDate}
              onChange={(e) => setSwapMyDate(e.target.value)}
            />
            <Input
              label="Coworker's Date"
              type="date"
              min={todayStr()}
              value={swapTargetDate}
              onChange={(e) => setSwapTargetDate(e.target.value)}
            />
          </div>
          <Input
            label="Reason (optional)"
            placeholder="e.g. Family event"
            value={swapReason}
            onChange={(e) => setSwapReason(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setSwapModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" isLoading={isSavingSwap} onClick={handleCreateSwap}>
              Send Request
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
