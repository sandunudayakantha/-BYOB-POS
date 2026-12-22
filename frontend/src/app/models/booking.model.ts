export type VenueSpaceType = 'FLOOR' | 'AREA' | 'ROOM' | 'VIP_ROOM' | 'TABLE' | 'OUTDOOR' | 'LOUNGE';
export type RoomCondition = string;
export type SpaceOptionType = 'CONDITION' | 'FUNCTION';
export type BookingStatus = 'CONFIRMED' | 'CHECKED_IN' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
export type AdvancePaymentMethod = 'CASH' | 'CARD' | 'BANK_TRANSFER';

export interface VenueSpaceOptionModel {
  id: number;
  restaurantId: number;
  optionType: SpaceOptionType;
  name: string;
  isActive: boolean;
}

export interface VenueSpaceModel {
  id: number;
  restaurantId: number;
  branchId: number;
  parentId: number | null;
  parentName?: string | null;
  breadcrumb?: string | null;
  name: string;
  spaceType: VenueSpaceType;
  capacity: number;
  condition: RoomCondition;
  features: string[];
  images: string[];
  minimumSpend: number;
  description: string;
  isActive: boolean;
}

export interface VenueBookingModel {
  id: number;
  bookingCode: string;
  restaurantId: number;
  branchId: number;
  spaceId: number;
  spaceName: string;
  spaceType: VenueSpaceType;
  spaceCapacity: number;
  spaceCondition: RoomCondition;
  spaceFeatures: string[];
  customerId: number | null;
  customerName: string;
  customerPhone: string;
  guestCount: number;
  bookingDate: string;
  startTime: string;
  endTime: string;
  status: BookingStatus;
  advancePaid: number;
  advancePaymentMethod: AdvancePaymentMethod | null;
  notes: string;
  createdByName: string | null;
  createdAt: string;
}

export interface SpaceAvailabilityModel {
  space: VenueSpaceModel;
  isAvailable: boolean;
  conflictingBookings: VenueBookingModel[];
}
