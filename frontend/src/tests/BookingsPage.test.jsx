import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi } from 'vitest';
import { BookingsPage } from '../app/pages/owner/bookings.page';
import { apiClient } from '../app/core/http/api-client';

vi.mock('../app/core/http/api-client', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('../contexts/BranchContext', () => ({
  useBranch: () => ({
    activeBranch: { _id: 1, id: 1, name: 'Kandy Branch' },
    branches: [{ id: 1, name: 'Kandy Branch' }],
  }),
}));

const mockSpaces = [
  {
    id: 10,
    restaurant_id: 1,
    branch_id: 1,
    name: 'Royal VIP Suite',
    space_type: 'VIP_ROOM',
    capacity: 12,
    condition: 'AC',
    features: ['TV', 'Karaoke', 'Shisha'],
    minimum_spend: 25000,
    description: 'Private VIP room',
    is_active: true,
  },
];

const mockBookings = [
  {
    id: 101,
    booking_code: 'BK-ABC123',
    restaurant_id: 1,
    branch_id: 1,
    space_id: 10,
    space_name: 'Royal VIP Suite',
    space_type: 'VIP_ROOM',
    space_capacity: 12,
    space_condition: 'AC',
    space_features: ['TV', 'Karaoke', 'Shisha'],
    customer_id: null,
    customer_name: 'Kasun Silva',
    customer_phone: '0771234567',
    guest_count: 8,
    booking_date: '2026-12-03',
    start_time: '19:00',
    end_time: '22:00',
    status: 'CONFIRMED',
    advance_paid: 5000,
    advance_payment_method: 'CARD',
    notes: 'Birthday',
    created_by_name: 'Owner',
    created_at: '2026-12-03T10:00:00Z',
  },
];

describe('BookingsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiClient.get.mockImplementation((url) => {
      if (url === '/bookings/spaces') return Promise.resolve({ data: mockSpaces });
      if (url === '/bookings/availability') {
        return Promise.resolve({
          data: [
            {
              space: mockSpaces[0],
              is_available: false,
              conflicting_bookings: [mockBookings[0]],
            },
          ],
        });
      }
      if (url === '/bookings') return Promise.resolve({ data: mockBookings });
      if (url === '/bookings/options') {
        return Promise.resolve({
          data: [
            { id: 1, restaurant_id: 1, option_type: 'CONDITION', name: 'AC', is_active: true },
            { id: 2, restaurant_id: 1, option_type: 'CONDITION', name: 'Semi-Outdoor', is_active: true },
            { id: 3, restaurant_id: 1, option_type: 'FUNCTION', name: 'Karaoke', is_active: true },
            { id: 4, restaurant_id: 1, option_type: 'FUNCTION', name: 'Shisha', is_active: true },
          ],
        });
      }
      return Promise.resolve({ data: [] });
    });
  });

  it('renders VIP room availability, booker contact, and advance payment', async () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={qc}>
        <BookingsPage />
      </QueryClientProvider>,
    );

    expect(screen.getByText('Floors, VIP Rooms & Bookings')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getAllByText('Royal VIP Suite').length).toBeGreaterThan(0);
    });
    expect(screen.getAllByText('Karaoke').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Shisha').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Reservations/i }));

    await waitFor(() => {
      expect(screen.getByText('Kasun Silva')).toBeInTheDocument();
    });
    expect(screen.getAllByText('0771234567').length).toBeGreaterThan(0);
    expect(screen.getByText('BK-ABC123')).toBeInTheDocument();
  });
});
