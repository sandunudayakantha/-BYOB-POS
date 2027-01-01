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
import { PaginationBar } from '@/app/components/shared/pagination-bar.component';
import { Modal } from '@/atomic/obj.modal';
import { useConfirmAction } from '@/atomic/obj.confirm-dialog';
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
  const [activeTab, setActiveTab] = useState<'availability' | 'reservations' | 'spaces'>('availability');
  const { confirm, confirmDialog } = useConfirmAction();

  // Availability & booking filters
  const [filterDate, setFilterDate] = useState(() => toIsoDate(new Date()));
  const [filterStartTime, setFilterStartTime] = useState('');
  const [filterEndTime, setFilterEndTime] = useState('');
  const [filterFloorId, setFilterFloorId] = useState('');
  const [filterSpaceType, setFilterSpaceType] = useState('');
  const [filterAvailability, setFilterAvailability] = useState<'ALL' | 'AVAILABLE' | 'BOOKED'>('ALL');
  const [filterMinCapacity, setFilterMinCapacity] = useState('');
  const [filterCondition, setFilterCondition] = useState('');
  const [filterFeature, setFilterFeature] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const hasActiveFilters = Boolean(
    filterStartTime ||
      filterEndTime ||
      filterFloorId ||
      filterSpaceType ||
      filterAvailability !== 'ALL' ||
      filterMinCapacity ||
      filterCondition ||
      filterFeature ||
      searchQuery,
  );

  const clearFilters = () => {
    setFilterStartTime('');
    setFilterEndTime('');
    setFilterFloorId('');
    setFilterSpaceType('');
    setFilterAvailability('ALL');
    setFilterMinCapacity('');
    setFilterCondition('');
    setFilterFeature('');
    setSearchQuery('');
  };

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

  const [bookingsPage, setBookingsPage] = useState(1);
  const bookingsPageSize = 20;

  const {
    bookings,
    total: bookingsTotal,
    isLoading: loadingBookings,
    createBooking,
    updateStatus,
    isSavingBooking,
  } = useBookingsUseCase({
    branchId,
    bookingDate: filterDate || undefined,
    search: searchQuery || undefined,
    skip: (bookingsPage - 1) * bookingsPageSize,
    limit: bookingsPageSize,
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

  const floorOptions = useMemo(
    () => spaces.filter((s) => s.spaceType === 'FLOOR'),
    [spaces],
  );

  const spaceById = useMemo(() => {
    const map = new Map<number, VenueSpaceModel>();
    spaces.forEach((s) => map.set(s.id, s));
    return map;
  }, [spaces]);

  const availabilityById = useMemo(() => {
    const map = new Map<number, (typeof availability)[number]>();
    availability.forEach((item) => map.set(item.space.id, item));
    return map;
  }, [availability]);

  const getRootFloorId = useMemo(
    () => (space: VenueSpaceModel): number | null => {
      let current: VenueSpaceModel | undefined = space;
      const visited = new Set<number>();
      while (current) {
        if (visited.has(current.id)) return null;
        visited.add(current.id);
        if (current.spaceType === 'FLOOR') return current.id;
        current = current.parentId ? spaceById.get(current.parentId) : undefined;
      }
      return null;
    },
    [spaceById],
  );

  const filteredAvailability = useMemo(() => {
    const minCap = filterMinCapacity ? Number(filterMinCapacity) : 0;
    const floorIdNum = filterFloorId ? Number(filterFloorId) : null;
    return availability.filter((item) => {
      const { space, isAvailable } = item;
      if (floorIdNum !== null && getRootFloorId(space) !== floorIdNum) return false;
      if (filterSpaceType && space.spaceType !== filterSpaceType) return false;
      if (filterAvailability === 'AVAILABLE' && !isAvailable) return false;
      if (filterAvailability === 'BOOKED' && isAvailable) return false;
      if (minCap > 0 && space.capacity < minCap) return false;
      return true;
    });
  }, [
    availability,
    filterFloorId,
    filterSpaceType,
    filterAvailability,
    filterMinCapacity,
    getRootFloorId,
  ]);

  // Options modal state
  const [optionsModalOpen, setOptionsModalOpen] = useState(false);
  const [newConditionName, setNewConditionName] = useState('');
  const [newFunctionName, setNewFunctionName] = useState('');

  // Space modal state
  const [spaceModalOpen, setSpaceModalOpen] = useState(false);
  const [editingSpace, setEditingSpace] = useState<VenueSpaceModel | null>(null);
  const [spaceForm, setSpaceForm] = useState({
    branchId: branchId ? String(branchId) : String(branches?.[0]?.id || ''),
    parentId: '',
    name: '',
    spaceType: 'VIP_ROOM' as VenueSpaceType,
    capacity: '8',
    condition: 'AC' as RoomCondition,
    features: ['TV'] as string[],
    customFeatures: '',
    imagesText: '',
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

  const openCreateSpace = (
    presetType: VenueSpaceType = 'FLOOR',
    presetParentId: number | null = null,
  ) => {
    setEditingSpace(null);
    setSpaceForm({
      branchId: branchId ? String(branchId) : String(branches?.[0]?.id || ''),
      parentId: presetParentId ? String(presetParentId) : '',
      name: '',
      spaceType: presetType,
      capacity: presetType === 'FLOOR' ? '40' : presetType === 'AREA' ? '20' : presetType === 'TABLE' ? '4' : '8',
      condition: 'AC',
      features: presetType === 'TABLE' ? [] : ['TV'],
      customFeatures: '',
      imagesText: '',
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
      parentId: s.parentId ? String(s.parentId) : '',
      name: s.name,
      spaceType: s.spaceType,
      capacity: String(s.capacity),
      condition: s.condition,
      features: presetSelected,
      customFeatures: extras.join(', '),
      imagesText: (s.images || []).join('\n'),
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
    const parsedImages = spaceForm.imagesText
      .split(/[\n,]+/)
      .map((u) => u.trim())
      .filter(Boolean);
    const parsedParentId =
      spaceForm.spaceType === 'FLOOR' || !spaceForm.parentId
        ? null
        : Number(spaceForm.parentId);

    try {
      if (editingSpace) {
        await updateSpace({
          spaceId: editingSpace.id,
          payload: {
            parentId: parsedParentId,
            name: spaceForm.name.trim(),
            spaceType: spaceForm.spaceType,
            capacity: Number(spaceForm.capacity || 4),
            condition: spaceForm.condition,
            features: combinedFeatures,
            images: parsedImages,
            minimumSpend: Number(spaceForm.minimumSpend || 0),
            description: spaceForm.description.trim(),
            isActive: spaceForm.isActive,
          },
        });
        toast.success('Space updated');
      } else {
        await createSpace({
          branchId: effectiveBranchId,
          parentId: parsedParentId,
          name: spaceForm.name.trim(),
          spaceType: spaceForm.spaceType,
          capacity: Number(spaceForm.capacity || 4),
          condition: spaceForm.condition,
          features: combinedFeatures,
          images: parsedImages,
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

  const handleDeleteSpace = (s: VenueSpaceModel) => {
    confirm({
      title: `Delete ${s.spaceType.replace('_', ' ')}`,
      message: `Are you sure you want to delete "${s.name}"? Any nested divisions inside it may also be removed.`,
      confirmLabel: 'Delete',
      loadingLabel: 'Deleting...',
      variant: 'danger',
      successMessage: `"${s.name}" deleted successfully.`,
      errorMessage: 'Cannot delete space.',
      onConfirm: async () => {
        await deleteSpace(s.id);
      },
    });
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
      header: 'Floor / Area / Room / Table',
      render: (b) => {
        const meta = spaces.find((s) => s.id === b.spaceId);
        const path = meta?.breadcrumb || b.spaceName;
        return (
          <div>
            <div className="font-medium text-white">{b.spaceName}</div>
            {path && path !== b.spaceName && (
              <div className="text-[11px] text-orange-400">{path}</div>
            )}
            <div className="text-xs text-slate-400">
              {b.spaceCondition} · Cap {b.spaceCapacity}
            </div>
          </div>
        );
      },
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
            <Button variant="outline" onClick={() => openCreateSpace('FLOOR', null)}>
              <PlusIcon className="mr-1.5 h-4 w-4" />
              Add Floor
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
        onChange={(k) => setActiveTab(k as 'availability' | 'reservations' | 'spaces')}
        items={[
          { key: 'availability', label: 'Availability' },
          { key: 'reservations', label: `Reservations (${bookings.length})` },
          { key: 'spaces', label: `Floors & VIP Rooms (${spaces.length})` },
        ]}
      />

      {activeTab === 'availability' ? (
        <div className="space-y-6">
          {/* Filter Bar */}
          <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
              <Input
                label="Search Booker / Code"
                placeholder="Name, phone, BK-..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
              <Select
                label="Floor"
                value={filterFloorId}
                onChange={(e) => setFilterFloorId(e.target.value)}
                options={[
                  { value: '', label: 'All Floors' },
                  ...floorOptions.map((f) => ({ value: String(f.id), label: f.name })),
                ]}
              />
              <Select
                label="Space Type"
                value={filterSpaceType}
                onChange={(e) => setFilterSpaceType(e.target.value)}
                options={[
                  { value: '', label: 'All Types' },
                  { value: 'FLOOR', label: 'Floor' },
                  { value: 'AREA', label: 'Area' },
                  { value: 'ROOM', label: 'Room' },
                  { value: 'VIP_ROOM', label: 'VIP Room' },
                  { value: 'TABLE', label: 'Table' },
                  { value: 'LOUNGE', label: 'Lounge' },
                  { value: 'OUTDOOR', label: 'Outdoor' },
                ]}
              />
              <Select
                label="Availability"
                value={filterAvailability}
                onChange={(e) =>
                  setFilterAvailability(e.target.value as 'ALL' | 'AVAILABLE' | 'BOOKED')
                }
                options={[
                  { value: 'ALL', label: 'All Status' },
                  { value: 'AVAILABLE', label: 'Available Only' },
                  { value: 'BOOKED', label: 'Booked Only' },
                ]}
              />
              <Input
                label="Min Capacity"
                type="number"
                min="1"
                placeholder="Any pax"
                value={filterMinCapacity}
                onChange={(e) => setFilterMinCapacity(e.target.value)}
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
            </div>

            {hasActiveFilters && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5">
                <span className="text-xs text-slate-400">
                  Showing <strong className="text-slate-200">{filteredAvailability.length}</strong> of{' '}
                  <strong className="text-slate-200">{availability.length}</strong> spaces
                </span>
                <Button size="sm" variant="outline" onClick={clearFilters}>
                  Clear Filters
                </Button>
              </div>
            )}
          </div>

          {/* Grouped Hierarchy Availability View */}
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
                Space Availability ({filterDate})
              </h3>
              <span className="text-xs text-slate-500">
                Grouped by Floor › Area / Room › Table
              </span>
            </div>
            {loadingAvailability ? (
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 text-center text-sm text-slate-400">
                Checking space availability...
              </div>
            ) : filteredAvailability.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 text-center text-sm text-slate-400">
                {availability.length === 0
                  ? 'No active floors or VIP rooms found. Add one using "Add Floor".'
                  : 'No spaces match your selected filters.'}
              </div>
            ) : (
              (() => {
                const matchedIds = new Set(filteredAvailability.map((a) => a.space.id));

                const renderSpaceCard = (
                  item: (typeof availability)[number],
                  compact = false,
                ) => {
                  const { space, isAvailable, conflictingBookings } = item;
                  return (
                    <div
                      key={space.id}
                      className={`flex flex-col justify-between rounded-xl border bg-slate-950/70 ${
                        isAvailable ? 'border-slate-800' : 'border-warning/40'
                      } ${compact ? 'p-3' : 'p-3.5'}`}
                    >
                      <div className="space-y-2">
                        {space.images?.[0] && (
                          <img
                            src={space.images[0]}
                            alt={space.name}
                            className={`${
                              compact ? 'h-20' : 'h-24'
                            } w-full rounded-lg border border-slate-800 object-cover`}
                          />
                        )}
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="truncate text-sm font-semibold text-white">
                              {space.name}
                            </h4>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                              <span>{space.spaceType.replace('_', ' ')}</span>
                              <span>·</span>
                              <span className="inline-flex items-center gap-0.5">
                                <UsersIcon className="h-3 w-3" />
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
                          <div className="space-y-1 rounded-lg border border-warning/20 bg-warning/10 p-2 text-[11px]">
                            {conflictingBookings.map((cb) => (
                              <div
                                key={cb.id}
                                className="flex items-center justify-between gap-2 text-slate-300"
                              >
                                <span className="truncate">
                                  {cb.startTime}–{cb.endTime} · {cb.customerName}
                                  {cb.spaceId !== space.id && (
                                    <span className="ml-1 text-orange-400">
                                      ({cb.spaceName})
                                    </span>
                                  )}
                                </span>
                                <span className="shrink-0 text-slate-400">{cb.customerPhone}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-slate-800/80 pt-2.5">
                        <span className="text-[11px] text-slate-400">
                          Min: <strong className="text-slate-200">{fmtMoney(space.minimumSpend)}</strong>
                        </span>
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => openCreateBooking(space)}
                        >
                          {space.spaceType === 'TABLE'
                            ? 'Book Table'
                            : ['ROOM', 'VIP_ROOM'].includes(space.spaceType)
                            ? 'Book Room'
                            : 'Book Space'}
                        </Button>
                      </div>
                    </div>
                  );
                };

                const renderConflictsInline = (
                  item: (typeof availability)[number],
                  spaceId: number,
                ) =>
                  item.conflictingBookings.length > 0 ? (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {item.conflictingBookings.map((cb) => (
                        <div
                          key={cb.id}
                          className="inline-flex items-center gap-1.5 rounded-md border border-warning/25 bg-warning/10 px-2 py-1 text-[11px] text-slate-200"
                        >
                          <span className="font-medium text-warning">
                            {cb.startTime}–{cb.endTime}
                          </span>
                          <span>· {cb.customerName}</span>
                          {cb.spaceId !== spaceId && (
                            <span className="text-orange-400">({cb.spaceName})</span>
                          )}
                          <span className="text-slate-400">{cb.customerPhone}</span>
                        </div>
                      ))}
                    </div>
                  ) : null;

                // Determine which floors have either themselves or any descendant matched
                const floorsToRender = floorOptions.filter((floor) => {
                  if (matchedIds.has(floor.id)) return true;
                  return filteredAvailability.some(
                    (a) => getRootFloorId(a.space) === floor.id,
                  );
                });

                const unassignedItems = filteredAvailability.filter(
                  (a) => getRootFloorId(a.space) === null,
                );

                return (
                  <div className="space-y-4">
                    {floorsToRender.map((floor) => {
                      const floorAvail = availabilityById.get(floor.id);
                      const isFloorDirectlyMatched = matchedIds.has(floor.id);
                      const floorDescendants = filteredAvailability.filter(
                        (a) => a.space.id !== floor.id && getRootFloorId(a.space) === floor.id,
                      );

                      // Direct rooms under this floor
                      const directRooms = floorDescendants.filter(
                        (a) =>
                          a.space.parentId === floor.id &&
                          ['ROOM', 'VIP_ROOM'].includes(a.space.spaceType),
                      );

                      // Areas belonging to this floor that either match themselves or have matching children
                      const allFloorAreas = spaces.filter(
                        (s) =>
                          s.parentId === floor.id &&
                          ['AREA', 'LOUNGE', 'OUTDOOR'].includes(s.spaceType),
                      );
                      const areasToRender = allFloorAreas.filter(
                        (area) =>
                          matchedIds.has(area.id) ||
                          floorDescendants.some((d) => d.space.parentId === area.id),
                      );

                      // Any other direct children (e.g. legacy TABLE directly under floor)
                      const otherDirectChildren = floorDescendants.filter(
                        (a) =>
                          a.space.parentId === floor.id &&
                          !['ROOM', 'VIP_ROOM', 'AREA', 'LOUNGE', 'OUTDOOR'].includes(
                            a.space.spaceType,
                          ),
                      );

                      return (
                        <div
                          key={floor.id}
                          className={`overflow-hidden rounded-2xl border bg-slate-900/70 ${
                            floorAvail && !floorAvail.isAvailable
                              ? 'border-warning/40'
                              : 'border-slate-700'
                          }`}
                        >
                          {/* Floor Header */}
                          <div className="border-b border-slate-800 bg-slate-950/60 px-5 py-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div className="flex items-center gap-3">
                                {floor.images?.[0] && (
                                  <img
                                    src={floor.images[0]}
                                    alt={floor.name}
                                    className="h-11 w-16 rounded-lg border border-slate-700 object-cover"
                                  />
                                )}
                                <div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <BuildingOffice2Icon className="h-5 w-5 shrink-0 text-orange-400" />
                                    <h4 className="text-base font-bold text-white">
                                      {floor.name}
                                    </h4>
                                    <Badge variant="info">FLOOR</Badge>
                                    <Badge variant={floor.condition === 'AC' ? 'success' : 'neutral'}>
                                      {floor.condition}
                                    </Badge>
                                    {!isFloorDirectlyMatched && (
                                      <Badge variant="neutral">Parent Floor</Badge>
                                    )}
                                  </div>
                                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                                    <span className="inline-flex items-center gap-1">
                                      <UsersIcon className="h-3.5 w-3.5" />
                                      {floor.capacity} pax
                                    </span>
                                    <span>·</span>
                                    <span>
                                      Min spend: <strong className="text-slate-200">{fmtMoney(floor.minimumSpend)}</strong>
                                    </span>
                                    {floor.features.length > 0 && (
                                      <>
                                        <span>·</span>
                                        <span className="truncate">{floor.features.join(', ')}</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2.5">
                                {floorAvail && (
                                  <Badge variant={floorAvail.isAvailable ? 'success' : 'warning'}>
                                    {floorAvail.isAvailable
                                      ? 'Available'
                                      : `${floorAvail.conflictingBookings.length} Booked`}
                                  </Badge>
                                )}
                                {floor.isActive && (
                                  <Button
                                    size="sm"
                                    variant={isFloorDirectlyMatched ? 'primary' : 'outline'}
                                    onClick={() => openCreateBooking(floor)}
                                  >
                                    Book Floor
                                  </Button>
                                )}
                              </div>
                            </div>
                            {floorAvail && renderConflictsInline(floorAvail, floor.id)}
                          </div>

                          {/* Nested Divisions inside Floor */}
                          {directRooms.length > 0 ||
                          areasToRender.length > 0 ||
                          otherDirectChildren.length > 0 ? (
                            <div className="space-y-4 p-4">
                              {/* Direct Private Rooms */}
                              {directRooms.length > 0 && (
                                <div>
                                  <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                    <span>Private Rooms / VIP Suites in {floor.name}</span>
                                    <span className="text-slate-600">({directRooms.length})</span>
                                  </div>
                                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                                    {directRooms.map((item) => renderSpaceCard(item))}
                                  </div>
                                </div>
                              )}

                              {/* Areas with nested Tables & Rooms */}
                              {areasToRender.map((area) => {
                                const areaAvail = availabilityById.get(area.id);
                                const isAreaDirectlyMatched = matchedIds.has(area.id);
                                const areaChildren = floorDescendants.filter(
                                  (d) => d.space.parentId === area.id,
                                );

                                return (
                                  <div
                                    key={area.id}
                                    className={`rounded-xl border bg-slate-950/35 p-3.5 ${
                                      areaAvail && !areaAvail.isAvailable
                                        ? 'border-warning/35'
                                        : 'border-slate-700/80'
                                    }`}
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
                                      <div className="flex items-center gap-2.5">
                                        {area.images?.[0] && (
                                          <img
                                            src={area.images[0]}
                                            alt={area.name}
                                            className="h-9 w-12 rounded-md border border-slate-700 object-cover"
                                          />
                                        )}
                                        <div>
                                          <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="text-sm font-bold text-white">
                                              {area.name}
                                            </span>
                                            <Badge variant="warning">{area.spaceType}</Badge>
                                            <Badge
                                              variant={area.condition === 'AC' ? 'success' : 'neutral'}
                                            >
                                              {area.condition}
                                            </Badge>
                                            {!isAreaDirectlyMatched && (
                                              <Badge variant="neutral">Parent Area</Badge>
                                            )}
                                          </div>
                                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                                            <span className="text-orange-400">
                                              ↳ in {floor.name}
                                            </span>
                                            <span>·</span>
                                            <span>{area.capacity} pax</span>
                                            <span>·</span>
                                            <span>Min: {fmtMoney(area.minimumSpend)}</span>
                                            {area.features.length > 0 && (
                                              <>
                                                <span>·</span>
                                                <span>{area.features.join(', ')}</span>
                                              </>
                                            )}
                                          </div>
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-2">
                                        {areaAvail && (
                                          <Badge
                                            variant={areaAvail.isAvailable ? 'success' : 'warning'}
                                          >
                                            {areaAvail.isAvailable
                                              ? 'Available'
                                              : `${areaAvail.conflictingBookings.length} Booked`}
                                          </Badge>
                                        )}
                                        {area.isActive && (
                                          <Button
                                            size="sm"
                                            variant={isAreaDirectlyMatched ? 'primary' : 'outline'}
                                            onClick={() => openCreateBooking(area)}
                                          >
                                            Book Area
                                          </Button>
                                        )}
                                      </div>
                                    </div>
                                    {areaAvail && renderConflictsInline(areaAvail, area.id)}

                                    {areaChildren.length > 0 && (
                                      <div className="mt-3 border-l-2 border-slate-700/80 pl-3">
                                        <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                                          Tables & Rooms inside {area.name} ({areaChildren.length})
                                        </div>
                                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                                          {areaChildren.map((child) => renderSpaceCard(child, true))}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}

                              {/* Other Direct Children */}
                              {otherDirectChildren.length > 0 && (
                                <div>
                                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                    Other Spaces in {floor.name} ({otherDirectChildren.length})
                                  </div>
                                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                                    {otherDirectChildren.map((item) => renderSpaceCard(item))}
                                  </div>
                                </div>
                              )}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}

                    {/* Unassigned / Legacy spaces without a parent Floor */}
                    {unassignedItems.length > 0 && (
                      <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/50 p-4">
                        <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                          Other Spaces (Not Assigned to a Floor)
                        </div>
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                          {unassignedItems.map((item) => renderSpaceCard(item))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()
            )}
          </div>

        </div>
      ) : activeTab === 'reservations' ? (
        <div className="space-y-4">
          {/* Reservations Filter Bar */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4 sm:grid-cols-3">
            <Input
              label="Date"
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
            />
            <Input
              label="Search Booker / Code"
              placeholder="Name, phone, BK-..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <div className="flex items-end justify-end">
              {(searchQuery || filterDate !== toIsoDate(new Date())) && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setFilterDate(toIsoDate(new Date()));
                    setSearchQuery('');
                  }}
                >
                  Reset to Today
                </Button>
              )}
            </div>
          </div>

          {/* Reservations Table */}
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
            <PaginationBar
              page={bookingsPage}
              pageSize={bookingsPageSize}
              total={bookingsTotal}
              onPageChange={setBookingsPage}
              itemLabel="reservations"
            />
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {spaces.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/50 p-10 text-center">
              <BuildingOffice2Icon className="mx-auto mb-3 h-10 w-10 text-slate-500" />
              <h4 className="text-base font-semibold text-white">Start by creating a Floor</h4>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
                Create a Floor first (e.g. Ground Floor, Rooftop), then divide it into Areas, Rooms, and Tables.
              </p>
              <Button
                className="mt-4"
                variant="primary"
                onClick={() => openCreateSpace('FLOOR', null)}
              >
                <PlusIcon className="mr-1.5 h-4 w-4" />
                Add First Floor
              </Button>
            </div>
          ) : (
            (() => {
              const floors = spaces.filter((s) => s.spaceType === 'FLOOR');
              const byParent = new Map<number, VenueSpaceModel[]>();
              spaces.forEach((s) => {
                if (s.parentId) {
                  const arr = byParent.get(s.parentId) || [];
                  arr.push(s);
                  byParent.set(s.parentId, arr);
                }
              });
              const orphans = spaces.filter((s) => s.spaceType !== 'FLOOR' && !s.parentId);

              const renderThumb = (s: VenueSpaceModel, cls = 'h-12 w-16') =>
                s.images?.[0] ? (
                  <img
                    src={s.images[0]}
                    alt={s.name}
                    className={`${cls} rounded-lg border border-slate-700 object-cover`}
                  />
                ) : null;

              return (
                <>
                  {floors.map((floor) => {
                    const floorChildren = byParent.get(floor.id) || [];
                    const areas = floorChildren.filter((c) =>
                      ['AREA', 'LOUNGE', 'OUTDOOR'].includes(c.spaceType),
                    );
                    const floorRooms = floorChildren.filter((c) =>
                      ['ROOM', 'VIP_ROOM'].includes(c.spaceType),
                    );
                    const totalTables = areas.reduce(
                      (acc, a) => acc + (byParent.get(a.id) || []).filter((t) => t.spaceType === 'TABLE').length,
                      0,
                    );

                    return (
                      <div
                        key={floor.id}
                        className="overflow-hidden rounded-2xl border border-slate-700 bg-slate-900/70"
                      >
                        {/* Floor Header */}
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-950/60 px-5 py-4">
                          <div className="flex items-center gap-3">
                            {renderThumb(floor, 'h-12 w-20')}
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <BuildingOffice2Icon className="h-5 w-5 text-orange-400" />
                                <h3 className="text-base font-bold text-white">{floor.name}</h3>
                                <Badge variant="info">FLOOR</Badge>
                                <Badge variant={floor.condition === 'AC' ? 'success' : 'neutral'}>
                                  {floor.condition}
                                </Badge>
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                                <span>{floor.capacity} pax</span>
                                <span>·</span>
                                <span>{areas.length} Area(s)</span>
                                <span>·</span>
                                <span>{floorRooms.length} Room(s)</span>
                                <span>·</span>
                                <span>{totalTables} Table(s)</span>
                                <span>·</span>
                                <span>Min: {fmtMoney(floor.minimumSpend)}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openCreateSpace('AREA', floor.id)}
                            >
                              <PlusIcon className="mr-1 h-3.5 w-3.5" />
                              Add Area
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openCreateSpace('ROOM', floor.id)}
                            >
                              <PlusIcon className="mr-1 h-3.5 w-3.5" />
                              Add Room
                            </Button>
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => openCreateBooking(floor)}
                            >
                              Book Floor
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => openEditSpace(floor)}>
                              <PencilSquareIcon className="h-4 w-4" />
                            </Button>
                            <Button size="sm" variant="danger" onClick={() => handleDeleteSpace(floor)}>
                              <TrashIcon className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>

                        {/* Visual Floor Plan / Divisions */}
                        <div className="space-y-4 p-4">
                          {floorChildren.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/30 p-5 text-center text-xs text-slate-400">
                              This floor has no divisions yet. Use <strong>+ Add Area</strong> or <strong>+ Add Room</strong> above to divide it.
                            </div>
                          ) : (
                            <>
                              {/* Direct Rooms on Floor */}
                              {floorRooms.length > 0 && (
                                <div>
                                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                    Private Rooms / VIP Suites
                                  </div>
                                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                                    {floorRooms.map((room) => (
                                      <div
                                        key={room.id}
                                        className="rounded-xl border border-slate-700 bg-slate-950/60 p-3"
                                      >
                                        <div className="flex items-start justify-between gap-2">
                                          <div className="flex items-center gap-2.5">
                                            {renderThumb(room, 'h-10 w-14')}
                                            <div>
                                              <div className="text-sm font-semibold text-white">{room.name}</div>
                                              <div className="text-[11px] text-slate-400">
                                                {room.spaceType.replace('_', ' ')} · {room.capacity} pax · {room.condition}
                                              </div>
                                            </div>
                                          </div>
                                          <div className="flex items-center gap-1">
                                            <Button size="sm" variant="outline" onClick={() => openEditSpace(room)}>
                                              <PencilSquareIcon className="h-3.5 w-3.5" />
                                            </Button>
                                            <Button size="sm" variant="danger" onClick={() => handleDeleteSpace(room)}>
                                              <TrashIcon className="h-3.5 w-3.5" />
                                            </Button>
                                          </div>
                                        </div>
                                        {room.features.length > 0 && (
                                          <div className="mt-2 flex flex-wrap gap-1">
                                            {room.features.map((f) => (
                                              <Badge key={f} variant="info">{f}</Badge>
                                            ))}
                                          </div>
                                        )}
                                        <div className="mt-2.5 flex items-center justify-between border-t border-slate-800 pt-2">
                                          <span className="text-[11px] text-slate-400">
                                            Min: {fmtMoney(room.minimumSpend)}
                                          </span>
                                          <Button size="sm" variant="primary" onClick={() => openCreateBooking(room)}>
                                            Book Room
                                          </Button>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {/* Areas with nested Tables & Rooms */}
                              {areas.map((area) => {
                                const areaChildren = byParent.get(area.id) || [];
                                const tables = areaChildren.filter((c) => c.spaceType === 'TABLE');
                                const areaRooms = areaChildren.filter((c) =>
                                  ['ROOM', 'VIP_ROOM'].includes(c.spaceType),
                                );

                                return (
                                  <div
                                    key={area.id}
                                    className="rounded-xl border border-slate-700 bg-slate-950/40 p-3.5"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                                      <div className="flex items-center gap-2.5">
                                        {renderThumb(area, 'h-10 w-14')}
                                        <div>
                                          <div className="flex items-center gap-2">
                                            <span className="text-sm font-bold text-white">{area.name}</span>
                                            <Badge variant="warning">{area.spaceType}</Badge>
                                            <Badge variant="neutral">{area.condition}</Badge>
                                          </div>
                                          <div className="text-[11px] text-slate-400">
                                            {area.capacity} pax · {tables.length} Table(s) · Min: {fmtMoney(area.minimumSpend)}
                                          </div>
                                        </div>
                                      </div>
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          onClick={() => openCreateSpace('TABLE', area.id)}
                                        >
                                          <PlusIcon className="mr-1 h-3.5 w-3.5" />
                                          Add Table
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          onClick={() => openCreateSpace('ROOM', area.id)}
                                        >
                                          <PlusIcon className="mr-1 h-3.5 w-3.5" />
                                          Add Room
                                        </Button>
                                        <Button size="sm" variant="primary" onClick={() => openCreateBooking(area)}>
                                          Book Area
                                        </Button>
                                        <Button size="sm" variant="outline" onClick={() => openEditSpace(area)}>
                                          <PencilSquareIcon className="h-3.5 w-3.5" />
                                        </Button>
                                        <Button size="sm" variant="danger" onClick={() => handleDeleteSpace(area)}>
                                          <TrashIcon className="h-3.5 w-3.5" />
                                        </Button>
                                      </div>
                                    </div>

                                    {tables.length === 0 && areaRooms.length === 0 ? (
                                      <div className="mt-3 text-center text-xs text-slate-500">
                                        No tables yet. Click <strong>+ Add Table</strong> to populate this area.
                                      </div>
                                    ) : (
                                      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                                        {[...tables, ...areaRooms].map((node) => (
                                          <div
                                            key={node.id}
                                            className="flex flex-col justify-between rounded-lg border border-slate-800 bg-slate-900/90 p-2.5 text-center"
                                          >
                                            <div>
                                              {node.images?.[0] && (
                                                <img
                                                  src={node.images[0]}
                                                  alt={node.name}
                                                  className="mb-1.5 h-14 w-full rounded object-cover"
                                                />
                                              )}
                                              <div className="text-xs font-bold text-white">{node.name}</div>
                                              <div className="text-[11px] text-slate-400">
                                                {node.spaceType === 'TABLE' ? 'Table' : 'Room'} · {node.capacity} seats
                                              </div>
                                            </div>
                                            <div className="mt-2 flex items-center justify-center gap-1">
                                              <Button size="sm" variant="primary" onClick={() => openCreateBooking(node)}>
                                                Book
                                              </Button>
                                              <Button size="sm" variant="outline" onClick={() => openEditSpace(node)}>
                                                <PencilSquareIcon className="h-3 w-3" />
                                              </Button>
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {/* Legacy Unassigned Spaces (if any exist) */}
                  {orphans.length > 0 && (
                    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                      <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                        Unassigned Legacy Spaces ({orphans.length}) — edit to place inside a Floor
                      </h4>
                      <DataTable
                        columns={spaceColumns}
                        data={orphans}
                        keyExtractor={(s) => String(s.id)}
                        isLoading={loadingSpaces}
                        emptyMessage="No unassigned spaces."
                      />
                    </div>
                  )}
                </>
              );
            })()
          )}
        </div>
      )}

      {/* Space Modal */}
      <Modal
        isOpen={spaceModalOpen}
        onClose={() => setSpaceModalOpen(false)}
        title={(() => {
          if (editingSpace) return `Edit ${editingSpace.name}`;
          const parentObj = spaceForm.parentId
            ? spaces.find((sp) => String(sp.id) === spaceForm.parentId)
            : null;
          if (!parentObj) return 'Add Floor';
          if (parentObj.spaceType === 'FLOOR') return `Add Area / Room inside ${parentObj.name}`;
          return `Add Table / Room inside ${parentObj.name}`;
        })()}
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
                setSpaceForm((p) => ({
                  ...p,
                  spaceType: e.target.value as VenueSpaceType,
                  parentId: e.target.value === 'FLOOR' ? '' : p.parentId,
                }))
              }
              options={(() => {
                const parentObj = spaceForm.parentId
                  ? spaces.find((sp) => String(sp.id) === spaceForm.parentId)
                  : null;
                if (!editingSpace) {
                  if (!parentObj) {
                    return [{ value: 'FLOOR', label: 'Floor' }];
                  }
                  if (parentObj.spaceType === 'FLOOR') {
                    return [
                      { value: 'AREA', label: 'Area' },
                      { value: 'ROOM', label: 'Room' },
                      { value: 'VIP_ROOM', label: 'VIP Room' },
                      { value: 'LOUNGE', label: 'Lounge' },
                      { value: 'OUTDOOR', label: 'Outdoor' },
                    ];
                  }
                  return [
                    { value: 'TABLE', label: 'Table' },
                    { value: 'ROOM', label: 'Room' },
                    { value: 'VIP_ROOM', label: 'VIP Room' },
                  ];
                }
                const all = [
                  { value: 'FLOOR', label: 'Floor' },
                  { value: 'AREA', label: 'Area' },
                  { value: 'ROOM', label: 'Room' },
                  { value: 'VIP_ROOM', label: 'VIP Room' },
                  { value: 'TABLE', label: 'Table' },
                  { value: 'LOUNGE', label: 'Lounge' },
                  { value: 'OUTDOOR', label: 'Outdoor' },
                ];
                return parentObj ? all.filter((o) => o.value !== 'FLOOR') : all;
              })()}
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

          {spaceForm.spaceType !== 'FLOOR' && (
            <Select
              label="Parent Floor / Area (Optional Hierarchy)"
              value={spaceForm.parentId}
              onChange={(e) => setSpaceForm((p) => ({ ...p, parentId: e.target.value }))}
              options={[
                { value: '', label: 'Top-level (no parent)' },
                ...spaces
                  .filter((sp) => {
                    if (editingSpace && sp.id === editingSpace.id) return false;
                    if (spaceForm.spaceType === 'TABLE') {
                      return ['AREA', 'OUTDOOR', 'LOUNGE'].includes(sp.spaceType);
                    }
                    if (['AREA', 'OUTDOOR', 'LOUNGE'].includes(spaceForm.spaceType)) {
                      return sp.spaceType === 'FLOOR';
                    }
                    return ['FLOOR', 'AREA', 'OUTDOOR', 'LOUNGE'].includes(sp.spaceType);
                  })
                  .map((sp) => ({
                    value: String(sp.id),
                    label: `${sp.breadcrumb || sp.name} (${sp.spaceType})`,
                  })),
              ]}
            />
          )}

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
            placeholder="Optional notes about this floor, area, room, or table"
            value={spaceForm.description}
            onChange={(e) => setSpaceForm((p) => ({ ...p, description: e.target.value }))}
          />

          <Input
            label="Image URLs (comma or newline separated)"
            placeholder="https://example.com/room-photo.jpg"
            value={spaceForm.imagesText}
            onChange={(e) => setSpaceForm((p) => ({ ...p, imagesText: e.target.value }))}
          />
          {spaceForm.imagesText.trim() && (
            <div className="flex flex-wrap gap-2">
              {spaceForm.imagesText
                .split(/[\n,]+/)
                .map((u) => u.trim())
                .filter((u) => /^https?:\/\//i.test(u) || u.startsWith('/'))
                .slice(0, 6)
                .map((u, idx) => (
                  <img
                    key={`${u}-${idx}`}
                    src={u}
                    alt={`Space preview ${idx + 1}`}
                    className="h-14 w-20 rounded border border-border object-cover"
                  />
                ))}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setSpaceModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" isLoading={isSavingSpace} onClick={handleSaveSpace}>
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
            <Button variant="primary" isLoading={isSavingBooking} onClick={handleSaveBooking}>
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
                isLoading={isSavingOption}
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
                isLoading={isSavingOption}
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
      {confirmDialog}
    </div>
  );
}
