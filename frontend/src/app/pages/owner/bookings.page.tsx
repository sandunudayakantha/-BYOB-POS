import React, { useMemo, useState } from 'react';
import { useBranch } from '@/contexts/BranchContext';
import {
  useBookingsUseCase,
  useSpaceAvailabilityUseCase,
  useSpaceOptionsUseCase,
  useVenueSpacesUseCase,
} from '@/app/domain/bookings/use-bookings.use-case';
import { PageHeader } from '@/atomic/mol.page-header';
import { Tabs } from '@/atomic/mol.tabs';
import { DataTable, type Column } from '@/atomic/obj.data-table';
import { Modal } from '@/atomic/obj.modal';
import { Input } from '@/atomic/atm.input';
import { Select } from '@/atomic/atm.select';
import { Button } from '@/atomic/atm.button';
import { Badge } from '@/atomic/atm.badge';
import toast from 'react-hot-toast';
import {
  BuildingOffice2Icon,
  CalendarDaysIcon,
  CheckCircleIcon,
  PencilSquareIcon,
  PhoneIcon,
  PlusIcon,
  TagIcon,
  TrashIcon,
  UsersIcon,
} from '@heroicons/react/24/outline';
import type {
  AdvancePaymentMethod,
  BookingStatus,
  RoomCondition,
  SpaceOptionType,
  VenueBookingModel,
  VenueSpaceModel,
  VenueSpaceType,
} from '@/app/models/booking.model';

const FALLBACK_FEATURES = ['TV', 'Karaoke', 'Shisha', 'Projector', 'Private Bar', 'Sound System'];
const FALLBACK_CONDITIONS = ['AC', 'NON_AC'];

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function fmtMoney(n: number): string {
  return `Rs. ${Number(n || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function statusVariant(s: BookingStatus): 'success' | 'info' | 'warning' | 'danger' | 'neutral' {
  if (s === 'CONFIRMED') return 'info';
  if (s === 'CHECKED_IN') return 'warning';
  if (s === 'COMPLETED') return 'success';
  if (s === 'CANCELLED' || s === 'NO_SHOW') return 'danger';
  return 'neutral';
}

export function BookingsPage() {
  const { activeBranch, branches } = useBranch();
  const branchId = activeBranch?.id ?? activeBranch?._id;
  const [activeTab, setActiveTab] = useState<'availability' | 'spaces'>('availability');

  // Availability & booking filters
  const [filterDate, setFilterDate] = useState(() => toIsoDate(new Date()));
  const [filterStartTime, setFilterStartTime] = useState('');
  const [filterEndTime, setFilterEndTime] = useState('');
  const [filterCondition, setFilterCondition] = useState('');
  const [filterFeature, setFilterFeature] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Data hooks
  const {
    spaces,
    isLoading: loadingSpaces,
    createSpace,
    updateSpace,
    deleteSpace,
    isSavingSpace,
  } = useVenueSpacesUseCase({ branchId, includeInactive: true });

  const { availability, isLoading: loadingAvailability } = useSpaceAvailabilityUseCase({
    bookingDate: filterDate,
    startTime: filterStartTime && filterEndTime ? filterStartTime : undefined,
    endTime: filterStartTime && filterEndTime ? filterEndTime : undefined,
    branchId,
    condition: filterCondition || undefined,
    feature: filterFeature || undefined,
  });

  const {
    bookings,
    isLoading: loadingBookings,
    createBooking,
    updateStatus,
    isSavingBooking,
  } = useBookingsUseCase({
    branchId,
    bookingDate: filterDate || undefined,
    search: searchQuery || undefined,
  });

  const {
    conditions: conditionOptions,
    functionsList: functionOptions,
    createOption,
    deleteOption,
    isSavingOption,
  } = useSpaceOptionsUseCase();

  const availableConditionNames = useMemo(
    () =>
      conditionOptions.length > 0
        ? conditionOptions.map((c) => c.name)
        : FALLBACK_CONDITIONS,
    [conditionOptions],
  );

  const availableFunctionNames = useMemo(
    () =>
      functionOptions.length > 0
        ? functionOptions.map((f) => f.name)
        : FALLBACK_FEATURES,
    [functionOptions],
  );

  // Options modal state
  const [optionsModalOpen, setOptionsModalOpen] = useState(false);
  const [newConditionName, setNewConditionName] = useState('');
  const [newFunctionName, setNewFunctionName] = useState('');

  // Space modal state
  const [spaceModalOpen, setSpaceModalOpen] = useState(false);
  const [editingSpace, setEditingSpace] = useState<VenueSpaceModel | null>(null);
  const [spaceForm, setSpaceForm] = useState({
    branchId: branchId ? String(branchId) : String(branches?.[0]?.id || ''),
    name: '',
    spaceType: 'VIP_ROOM' as VenueSpaceType,
    capacity: '8',
    condition: 'AC' as RoomCondition,
    features: ['TV'] as string[],
    customFeatures: '',
    minimumSpend: '0',
    description: '',
    isActive: true,
  });

  // Booking modal state
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [bookingForm, setBookingForm] = useState({
    branchId: branchId ? String(branchId) : String(branches?.[0]?.id || ''),
    spaceId: '',
    customerName: '',
    customerPhone: '',
    guestCount: '4',
    bookingDate: toIsoDate(new Date()),
    startTime: '19:00',
    endTime: '22:00',
    advancePaid: '0',
    advancePaymentMethod: 'CASH' as AdvancePaymentMethod,
    notes: '',
  });

  const activeSpaces = useMemo(() => spaces.filter((s) => s.isActive), [spaces]);

  const openCreateSpace = () => {
    setEditingSpace(null);
    setSpaceForm({
      branchId: branchId ? String(branchId) : String(branches?.[0]?.id || ''),
      name: '',
      spaceType: 'VIP_ROOM',
      capacity: '8',
      condition: 'AC',
      features: ['TV'],
      customFeatures: '',
      minimumSpend: '0',
      description: '',
      isActive: true,
    });
    setSpaceModalOpen(true);
  };

  const openEditSpace = (s: VenueSpaceModel) => {
    setEditingSpace(s);
    const presetSet = new Set(availableFunctionNames.map((f) => f.toLowerCase()));
    const presetSelected = s.features.filter((f) => presetSet.has(f.toLowerCase()));
    const extras = s.features.filter((f) => !presetSet.has(f.toLowerCase()));
    setSpaceForm({
      branchId: String(s.branchId),
      name: s.name,
      spaceType: s.spaceType,
      capacity: String(s.capacity),
      condition: s.condition,
      features: presetSelected,
      customFeatures: extras.join(', '),
      minimumSpend: String(s.minimumSpend),
      description: s.description,
      isActive: s.isActive,
    });
    setSpaceModalOpen(true);
  };

  const toggleFeature = (feat: string) => {
    setSpaceForm((prev) => {
      const exists = prev.features.includes(feat);
      return {
        ...prev,
        features: exists
          ? prev.features.filter((f) => f !== feat)
          : [...prev.features, feat],
      };
    });
  };

  const handleSaveSpace = async () => {
    const effectiveBranchId = Number(spaceForm.branchId || branchId || branches?.[0]?.id || 0);
    if (!effectiveBranchId) {
      toast.error('Please select a branch');
      return;
    }
    if (!spaceForm.name.trim()) {
      toast.error('Space name is required');
      return;
    }
    const extraList = spaceForm.customFeatures
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    const combinedFeatures = Array.from(new Set([...spaceForm.features, ...extraList]));

    try {
      if (editingSpace) {
        await updateSpace({
          spaceId: editingSpace.id,
          payload: {
            name: spaceForm.name.trim(),
            spaceType: spaceForm.spaceType,
            capacity: Number(spaceForm.capacity || 4),
            condition: spaceForm.condition,
            features: combinedFeatures,
            minimumSpend: Number(spaceForm.minimumSpend || 0),
            description: spaceForm.description.trim(),
            isActive: spaceForm.isActive,
          },
        });
        toast.success('Space updated');
      } else {
        await createSpace({
          branchId: effectiveBranchId,
          name: spaceForm.name.trim(),
          spaceType: spaceForm.spaceType,
          capacity: Number(spaceForm.capacity || 4),
          condition: spaceForm.condition,
          features: combinedFeatures,
          minimumSpend: Number(spaceForm.minimumSpend || 0),
          description: spaceForm.description.trim(),
          isActive: spaceForm.isActive,
        });
        toast.success('Floor / VIP Room created');
      }
      setSpaceModalOpen(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save space');
    }
  };

  const handleDeleteSpace = async (s: VenueSpaceModel) => {
    try {
      await deleteSpace(s.id);
      toast.success(`Deleted ${s.name}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Cannot delete space');
    }
  };

  const openCreateBooking = (preselectedSpace?: VenueSpaceModel) => {
    const defaultSpace = preselectedSpace || activeSpaces[0];
    setBookingForm({
      branchId: defaultSpace
        ? String(defaultSpace.branchId)
        : branchId
          ? String(branchId)
          : String(branches?.[0]?.id || ''),
      spaceId: defaultSpace ? String(defaultSpace.id) : '',
      customerName: '',
      customerPhone: '',
      guestCount: '4',
      bookingDate: filterDate || toIsoDate(new Date()),
      startTime: filterStartTime || '19:00',
      endTime: filterEndTime || '22:00',
      advancePaid: '0',
      advancePaymentMethod: 'CASH',
      notes: '',
    });
    setBookingModalOpen(true);
  };

  const handleSaveBooking = async () => {
    const effectiveBranchId = Number(bookingForm.branchId || branchId || branches?.[0]?.id || 0);
    const spaceId = Number(bookingForm.spaceId || 0);
    if (!effectiveBranchId || !spaceId) {
      toast.error('Please select a branch and space');
      return;
    }
    if (!bookingForm.customerName.trim() || !bookingForm.customerPhone.trim()) {
      toast.error('Customer name and phone are required');
      return;
    }
    try {
      await createBooking({
        branchId: effectiveBranchId,
        spaceId,
        customerName: bookingForm.customerName.trim(),
        customerPhone: bookingForm.customerPhone.trim(),
        guestCount: Number(bookingForm.guestCount || 1),
        bookingDate: bookingForm.bookingDate,
        startTime: bookingForm.startTime,
        endTime: bookingForm.endTime,
        advancePaid: Number(bookingForm.advancePaid || 0),
        advancePaymentMethod: bookingForm.advancePaymentMethod,
        notes: bookingForm.notes.trim(),
      });
      toast.success('Booking confirmed');
      setBookingModalOpen(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to create booking');
    }
  };

  const handleStatusChange = async (b: VenueBookingModel, status: BookingStatus) => {
    try {
      await updateStatus(b.id, status);
      toast.success(`Booking ${b.bookingCode} marked ${status.replace('_', ' ')}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to update status');
    }
  };

  const handleAddOption = async (optionType: SpaceOptionType, rawName: string) => {
    const name = rawName.trim();
    if (!name) {
      toast.error('Please enter a name');
      return;
    }
    try {
      await createOption({ optionType, name });
      toast.success(`Added ${name}`);
      if (optionType === 'CONDITION') setNewConditionName('');
      else setNewFunctionName('');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to add option');
    }
  };

  const handleDeleteOption = async (id: number, name: string) => {
    try {
      await deleteOption(id);
      toast.success(`Removed ${name}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to remove option');
    }
  };

  const bookingColumns: Column<VenueBookingModel>[] = [
    {
      key: 'code',
      header: 'Code',
      render: (b) => <span className="font-mono text-xs text-orange-400">{b.bookingCode}</span>,
    },
    {
      key: 'space',
      header: 'Floor / VIP Room',
      render: (b) => (
        <div>
          <div className="font-medium text-white">{b.spaceName}</div>
          <div className="text-xs text-slate-400">
            {b.spaceCondition} · Cap {b.spaceCapacity}
          </div>
        </div>
      ),
    },
    {
      key: 'customer',
      header: 'Booker & Contact',
      render: (b) => (
        <div>
          <div className="font-medium text-white">{b.customerName}</div>
          <div className="flex items-center gap-1 text-xs text-slate-400">
            <PhoneIcon className="h-3 w-3" />
            <span>{b.customerPhone}</span>
          </div>
        </div>
      ),
    },
    {
      key: 'slot',
      header: 'Date & Time',
      render: (b) => (
        <div className="text-xs">
          <div className="text-slate-200">{b.bookingDate}</div>
          <div className="text-slate-400">
            {b.startTime} – {b.endTime} ({b.guestCount} guests)
          </div>
        </div>
      ),
    },
    {
      key: 'advance',
      header: 'Advance Paid',
      render: (b) =>
        b.advancePaid > 0 ? (
          <div>
            <div className="font-medium text-success-400">{fmtMoney(b.advancePaid)}</div>
            <div className="text-xs text-slate-400">{b.advancePaymentMethod || 'CASH'}</div>
          </div>
        ) : (
          <span className="text-xs text-slate-500">None</span>
        ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (b) => <Badge variant={statusVariant(b.status)}>{b.status}</Badge>,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (b) => (
        <div className="flex flex-wrap gap-1.5">
          {b.status === 'CONFIRMED' && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => handleStatusChange(b, 'CHECKED_IN')}
            >
              Check In
            </Button>
          )}
          {(b.status === 'CONFIRMED' || b.status === 'CHECKED_IN') && (
            <>
              <Button
                size="sm"
                variant="primary"
                onClick={() => handleStatusChange(b, 'COMPLETED')}
              >
                Complete
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() => handleStatusChange(b, 'CANCELLED')}
              >
                Cancel
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  const spaceColumns: Column<VenueSpaceModel>[] = [
    {
      key: 'name',
      header: 'Name',
      render: (s) => (
        <div>
          <div className="font-medium text-white">{s.name}</div>
          {s.description && <div className="text-xs text-slate-400">{s.description}</div>}
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type & Condition',
      render: (s) => (
        <div className="flex items-center gap-2">
          <Badge variant="info">{s.spaceType.replace('_', ' ')}</Badge>
          <Badge variant={s.condition === 'AC' ? 'success' : 'neutral'}>{s.condition}</Badge>
        </div>
      ),
    },
    {
      key: 'capacity',
      header: 'Capacity',
      render: (s) => (
        <span className="text-slate-200">{s.capacity} guests</span>
      ),
    },
    {
      key: 'features',
      header: 'Functions / Features',
      render: (s) => (
        <div className="flex flex-wrap gap-1">
          {s.features.length > 0 ? (
            s.features.map((f) => (
              <Badge key={f} variant="neutral">
                {f}
              </Badge>
            ))
          ) : (
            <span className="text-xs text-slate-500">—</span>
          )}
        </div>
      ),
    },
    {
      key: 'minSpend',
      header: 'Min Spend',
      render: (s) => <span className="text-slate-200">{fmtMoney(s.minimumSpend)}</span>,
    },
    {
      key: 'active',
      header: 'Status',
      render: (s) => (
        <Badge variant={s.isActive ? 'success' : 'danger'}>
          {s.isActive ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (s) => (
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => openEditSpace(s)}>
            <PencilSquareIcon className="h-4 w-4" />
          </Button>
          <Button size="sm" variant="danger" onClick={() => handleDeleteSpace(s)}>
            <TrashIcon className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Floors, VIP Rooms & Bookings"
        subtitle="Define VIP rooms, floors, capacities, AC/Non-AC & functions (TV, Karaoke, Shisha) and manage reservations with advance payments."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setOptionsModalOpen(true)}>
              <TagIcon className="mr-1.5 h-4 w-4" />
              Conditions & Functions
            </Button>
            <Button variant="outline" onClick={openCreateSpace}>
              <PlusIcon className="mr-1.5 h-4 w-4" />
              Add Floor / VIP Room
            </Button>
            <Button variant="primary" onClick={() => openCreateBooking()}>
              <CalendarDaysIcon className="mr-1.5 h-4 w-4" />
              New Booking
            </Button>
          </div>
        }
      />

      <Tabs
        activeKey={activeTab}
        onChange={(k) => setActiveTab(k as 'availability' | 'spaces')}
        items={[
          { key: 'availability', label: 'Bookings & Availability' },
          { key: 'spaces', label: `Floors & VIP Rooms (${spaces.length})` },
        ]}
      />

      {activeTab === 'availability' ? (
        <div className="space-y-6">
          {/* Filter Bar */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4 md:grid-cols-6">
            <Input
              label="Date"
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
            />
            <Input
              label="From Time"
              type="time"
              value={filterStartTime}
              onChange={(e) => setFilterStartTime(e.target.value)}
            />
            <Input
              label="To Time"
              type="time"
              value={filterEndTime}
              onChange={(e) => setFilterEndTime(e.target.value)}
            />
            <Select
              label="Condition"
              value={filterCondition}
              onChange={(e) => setFilterCondition(e.target.value)}
              options={[
                { value: '', label: 'All Conditions' },
                ...availableConditionNames.map((c) => ({ value: c, label: c })),
              ]}
            />
            <Select
              label="Function"
              value={filterFeature}
              onChange={(e) => setFilterFeature(e.target.value)}
              options={[
                { value: '', label: 'All Functions' },
                ...availableFunctionNames.map((f) => ({ value: f, label: f })),
              ]}
            />
            <Input
              label="Search Booker / Code"
              placeholder="Name, phone, BK-..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          {/* Availability Grid */}
          <div>
            <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-400">
              Space Availability ({filterDate})
            </h3>
            {loadingAvailability ? (
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 text-center text-sm text-slate-400">
                Checking space availability...
              </div>
            ) : availability.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 text-center text-sm text-slate-400">
                No active floors or VIP rooms match your filters. Add one using &quot;Add Floor / VIP Room&quot;.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {availability.map(({ space, isAvailable, conflictingBookings }) => (
                  <div
                    key={space.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <BuildingOffice2Icon className="h-4 w-4 text-orange-400" />
                            <h4 className="font-semibold text-white">{space.name}</h4>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                            <span>{space.spaceType.replace('_', ' ')}</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <UsersIcon className="h-3.5 w-3.5" />
                              {space.capacity} pax
                            </span>
                            <span>·</span>
                            <Badge variant={space.condition === 'AC' ? 'success' : 'neutral'}>
                              {space.condition}
                            </Badge>
                          </div>
                        </div>
                        <Badge variant={isAvailable ? 'success' : 'warning'}>
                          {isAvailable ? 'Available' : `${conflictingBookings.length} Booked`}
                        </Badge>
                      </div>

                      {space.features.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {space.features.map((f) => (
                            <Badge key={f} variant="info">
                              {f}
                            </Badge>
                          ))}
                        </div>
                      )}

                      {conflictingBookings.length > 0 && (
                        <div className="space-y-1 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-xs">
                          {conflictingBookings.map((cb) => (
                            <div key={cb.id} className="flex items-center justify-between text-slate-300">
                              <span>
                                {cb.startTime}–{cb.endTime} · {cb.customerName}
                              </span>
                              <span className="text-slate-400">{cb.customerPhone}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-3">
                      <span className="text-xs text-slate-400">
                        Min spend: <strong className="text-slate-200">{fmtMoney(space.minimumSpend)}</strong>
                      </span>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => openCreateBooking(space)}
                      >
                        Book Space
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Bookings Table */}
          <div>
            <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-400">
              Reservations for {filterDate}
            </h3>
            <DataTable
              columns={bookingColumns}
              data={bookings}
              keyExtractor={(b) => String(b.id)}
              isLoading={loadingBookings}
              emptyMessage="No bookings found for the selected date."
            />
          </div>
        </div>
      ) : (
        <DataTable
          columns={spaceColumns}
          data={spaces}
          keyExtractor={(s) => String(s.id)}
          isLoading={loadingSpaces}
          emptyMessage="No floors or VIP rooms defined yet."
        />
      )}

      {/* Space Modal */}
      <Modal
        isOpen={spaceModalOpen}
        onClose={() => setSpaceModalOpen(false)}
        title={editingSpace ? `Edit ${editingSpace.name}` : 'Add Floor / VIP Room'}
      >
        <div className="space-y-4">
          {!branchId && branches?.length > 0 && (
            <Select
              label="Branch"
              value={spaceForm.branchId}
              onChange={(e) => setSpaceForm((p) => ({ ...p, branchId: e.target.value }))}
              options={branches.map((b: any) => ({ value: String(b.id), label: b.name }))}
            />
          )}
          <Input
            label="Room / Floor Name"
            placeholder="e.g. Royal VIP Room 1, Sky Lounge"
            value={spaceForm.name}
            onChange={(e) => setSpaceForm((p) => ({ ...p, name: e.target.value }))}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Select
              label="Space Type"
              value={spaceForm.spaceType}
              onChange={(e) =>
                setSpaceForm((p) => ({ ...p, spaceType: e.target.value as VenueSpaceType }))
              }
              options={[
                { value: 'VIP_ROOM', label: 'VIP Room' },
                { value: 'FLOOR', label: 'Floor' },
                { value: 'LOUNGE', label: 'Lounge' },
                { value: 'OUTDOOR', label: 'Outdoor' },
              ]}
            />
            <Input
              label="Capacity (Guests)"
              type="number"
              min={1}
              value={spaceForm.capacity}
              onChange={(e) => setSpaceForm((p) => ({ ...p, capacity: e.target.value }))}
            />
            <Select
              label="Room Condition"
              value={spaceForm.condition}
              onChange={(e) =>
                setSpaceForm((p) => ({ ...p, condition: e.target.value as RoomCondition }))
              }
              options={availableConditionNames.map((c) => ({ value: c, label: c }))}
            />
          </div>

          <div>
            <div className="mb-1.5 text-xs font-medium text-slate-300">
              Functions & Amenities
            </div>
            <div className="flex flex-wrap gap-2">
              {availableFunctionNames.map((feat) => {
                const selected = spaceForm.features.includes(feat);
                return (
                  <Button
                    key={feat}
                    size="sm"
                    variant={selected ? 'primary' : 'outline'}
                    onClick={() => toggleFeature(feat)}
                  >
                    {selected && <CheckCircleIcon className="mr-1 h-3.5 w-3.5" />}
                    {feat}
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Extra Features (comma separated)"
              placeholder="e.g. Pool Table, Balcony"
              value={spaceForm.customFeatures}
              onChange={(e) => setSpaceForm((p) => ({ ...p, customFeatures: e.target.value }))}
            />
            <Input
              label="Minimum Spend (Rs.)"
              type="number"
              min={0}
              value={spaceForm.minimumSpend}
              onChange={(e) => setSpaceForm((p) => ({ ...p, minimumSpend: e.target.value }))}
            />
          </div>

          <Input
            label="Description"
            placeholder="Optional notes about this floor or VIP room"
            value={spaceForm.description}
            onChange={(e) => setSpaceForm((p) => ({ ...p, description: e.target.value }))}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setSpaceModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={isSavingSpace} onClick={handleSaveSpace}>
              {editingSpace ? 'Save Changes' : 'Create Space'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Booking Modal */}
      <Modal
        isOpen={bookingModalOpen}
        onClose={() => setBookingModalOpen(false)}
        title="New Floor / VIP Room Booking"
      >
        <div className="space-y-4">
          <Select
            label="Select Floor / VIP Room"
            value={bookingForm.spaceId}
            onChange={(e) => setBookingForm((p) => ({ ...p, spaceId: e.target.value }))}
            options={activeSpaces.map((s) => ({
              value: String(s.id),
              label: `${s.name} (${s.condition} · Cap ${s.capacity})`,
            }))}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Customer Name"
              placeholder="Full name"
              value={bookingForm.customerName}
              onChange={(e) => setBookingForm((p) => ({ ...p, customerName: e.target.value }))}
            />
            <Input
              label="Customer Phone"
              placeholder="077..."
              value={bookingForm.customerPhone}
              onChange={(e) => setBookingForm((p) => ({ ...p, customerPhone: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <Input
              label="Date"
              type="date"
              value={bookingForm.bookingDate}
              onChange={(e) => setBookingForm((p) => ({ ...p, bookingDate: e.target.value }))}
            />
            <Input
              label="Start Time"
              type="time"
              value={bookingForm.startTime}
              onChange={(e) => setBookingForm((p) => ({ ...p, startTime: e.target.value }))}
            />
            <Input
              label="End Time"
              type="time"
              value={bookingForm.endTime}
              onChange={(e) => setBookingForm((p) => ({ ...p, endTime: e.target.value }))}
            />
            <Input
              label="Guests"
              type="number"
              min={1}
              value={bookingForm.guestCount}
              onChange={(e) => setBookingForm((p) => ({ ...p, guestCount: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Advance Payment (Rs.)"
              type="number"
              min={0}
              value={bookingForm.advancePaid}
              onChange={(e) => setBookingForm((p) => ({ ...p, advancePaid: e.target.value }))}
            />
            <Select
              label="Advance Method"
              value={bookingForm.advancePaymentMethod}
              onChange={(e) =>
                setBookingForm((p) => ({
                  ...p,
                  advancePaymentMethod: e.target.value as AdvancePaymentMethod,
                }))
              }
              options={[
                { value: 'CASH', label: 'Cash' },
                { value: 'CARD', label: 'Card' },
                { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
              ]}
            />
          </div>
          <Input
            label="Notes"
            placeholder="Special requests, occasion, setup..."
            value={bookingForm.notes}
            onChange={(e) => setBookingForm((p) => ({ ...p, notes: e.target.value }))}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setBookingModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={isSavingBooking} onClick={handleSaveBooking}>
              Confirm Booking
            </Button>
          </div>
        </div>
      </Modal>

      {/* Room Conditions & Functions Modal */}
      <Modal
        isOpen={optionsModalOpen}
        onClose={() => setOptionsModalOpen(false)}
        title="Define Room Conditions & Functions"
      >
        <div className="space-y-6">
          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-white">Room Conditions</h4>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Input
                  label="Add Condition"
                  placeholder="e.g. AC, NON_AC, Semi-Outdoor, Soundproof"
                  value={newConditionName}
                  onChange={(e) => setNewConditionName(e.target.value)}
                />
              </div>
              <Button
                variant="primary"
                loading={isSavingOption}
                onClick={() => handleAddOption('CONDITION', newConditionName)}
              >
                Add
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {conditionOptions.map((c) => (
                <div
                  key={c.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-xs text-slate-200"
                >
                  <span>{c.name}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleDeleteOption(c.id, c.name)}
                  >
                    <TrashIcon className="h-3.5 w-3.5 text-danger-400" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3 border-t border-slate-800 pt-4">
            <h4 className="text-sm font-semibold text-white">Room Functions & Amenities</h4>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Input
                  label="Add Function"
                  placeholder="e.g. TV, Karaoke, Shisha, PS5, Pool Table"
                  value={newFunctionName}
                  onChange={(e) => setNewFunctionName(e.target.value)}
                />
              </div>
              <Button
                variant="primary"
                loading={isSavingOption}
                onClick={() => handleAddOption('FUNCTION', newFunctionName)}
              >
                Add
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {functionOptions.map((f) => (
                <div
                  key={f.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-xs text-slate-200"
                >
                  <span>{f.name}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleDeleteOption(f.id, f.name)}
                  >
                    <TrashIcon className="h-3.5 w-3.5 text-danger-400" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button variant="outline" onClick={() => setOptionsModalOpen(false)}>
              Done
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
