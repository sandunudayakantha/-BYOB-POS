import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi } from 'vitest';
import { HrmRosterPage } from '../app/pages/owner/hrm-roster.page';
import { apiClient } from '../app/core/http/api-client';

vi.mock('../app/core/http/api-client', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('../contexts/BranchContext', () => ({
  useBranch: () => ({
    activeBranch: { _id: 1, id: 1, name: 'Kandy Branch' },
  }),
}));

describe('HrmRosterPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiClient.get.mockImplementation((url) => {
      if (url === '/hrm/shifts') {
        return Promise.resolve({
          data: [
            {
              id: 1,
              restaurant_id: 1,
              branch_id: 1,
              name: 'Morning Shift',
              start_time: '08:00',
              end_time: '16:00',
              break_minutes: 30,
              color: '#3B82F6',
              is_active: true,
            },
          ],
        });
      }
      if (url === '/hrm/holiday-types') {
        return Promise.resolve({
          data: [
            {
              id: 1,
              restaurant_id: 1,
              name: 'Weekly Off',
              is_paid: true,
              allow_half_day: true,
              counts_toward_quota: true,
              color: '#F59E0B',
              is_active: true,
            },
          ],
        });
      }
      if (url === '/hrm/role-policies') {
        return Promise.resolve({
          data: [
            {
              id: 1,
              role_id: 2,
              role_name: 'Kitchen Crew',
              monthly_off_days: 4,
              annual_leave_days: 14,
              default_shift_id: 1,
              default_shift_name: 'Morning Shift',
            },
          ],
        });
      }
      if (url === '/hrm/leave-balances') {
        return Promise.resolve({
          data: [
            {
              user_id: 10,
              user_name: 'Chef Kamal',
              role_id: 2,
              role_name: 'Kitchen Crew',
              monthly_off_allowed: 4,
              monthly_off_used: 1.5,
              monthly_off_remaining: 2.5,
              default_shift_name: 'Morning Shift',
            },
          ],
        });
      }
      return Promise.resolve({ data: [] });
    });
  });

  it('renders weekly roster with staff leave quota', async () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={qc}>
        <HrmRosterPage />
      </QueryClientProvider>,
    );

    expect(screen.getByText('HRM & Roster Management')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Chef Kamal')).toBeInTheDocument();
    });
    expect(screen.getByText('2.5 / 4 off left')).toBeInTheDocument();
  });
});
