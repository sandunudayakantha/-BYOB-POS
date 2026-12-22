import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { MyRosterPage } from '../app/pages/owner/my-roster.page';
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
    activeBranch: { _id: 1, id: 1, name: 'Main Branch' },
  }),
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 10, name: 'Waiter One', role: 'STAFF' },
  }),
}));

function nextMonthYear() {
  const d = new Date();
  const nm = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  return `${nm.getFullYear()}-${String(nm.getMonth() + 1).padStart(2, '0')}`;
}

describe('MyRosterPage', () => {
  const nm = nextMonthYear();

  beforeEach(() => {
    vi.clearAllMocks();
    apiClient.get.mockImplementation((url) => {
      if (url === '/hrm/my-roster/months') {
        return Promise.resolve({
          data: [
            {
              id: 5,
              month_year: nm,
              branch_id: 1,
              status: 'OPEN',
              submission_deadline: `${nm}-15`,
              request_count: 0,
              pending_swap_count: 0,
            },
          ],
        });
      }
      if (url === '/hrm/my-roster') {
        return Promise.resolve({
          data: {
            month_year: nm,
            monthly_roster: { id: 5, month_year: nm, branch_id: 1, status: 'OPEN' },
            role_name: 'Waiter',
            role_id: 2,
            monthly_off_allowed: 4,
            monthly_off_used: 1,
            annual_leave_allowed: 14,
            grace_minutes: 10,
            max_weekly_hours: 48,
            overtime_eligible: true,
            quotas: [
              {
                holiday_type_id: 1,
                holiday_type_name: 'Casual Leave',
                is_paid: true,
                allow_half_day: true,
                color: '#3B82F6',
                monthly_allowed: 2,
                monthly_used: 1,
                annual_allowed: 12,
                annual_used: 1,
                max_consecutive_days: 2,
              },
            ],
            holiday_types: [
              { id: 1, restaurant_id: 1, name: 'Casual Leave', is_paid: true, allow_half_day: true, counts_toward_quota: true, color: '#3B82F6', is_active: true },
            ],
            shifts: [
              { id: 1, restaurant_id: 1, branch_id: 1, name: 'Morning', start_time: '08:00', end_time: '16:00', break_minutes: 30, color: '#3B82F6', is_active: true },
            ],
            my_requests: [],
            my_schedule: [],
            team_schedule: [],
            same_role_peers: [{ id: 11, name: 'Waiter Two', role_id: 2, role_name: 'Waiter' }],
          },
        });
      }
      if (url === '/hrm/swaps') return Promise.resolve({ data: [] });
      return Promise.resolve({ data: [] });
    });
  });

  it('auto-selects OPEN month, renders 7-day calendar grid, and opens Mark modal', async () => {
    render(<MyRosterPage />);

    await waitFor(() => {
      expect(screen.getByText(`${nm} · OPEN`)).toBeInTheDocument();
    });

    // Calendar weekday headers (wait for roster bundle to finish loading)
    await waitFor(() => {
      expect(screen.getByText('Mon')).toBeInTheDocument();
    });
    expect(screen.getByText('Sun')).toBeInTheDocument();
    expect(screen.getByText('Casual Leave')).toBeInTheDocument();

    // Tap day 15 of next month (guaranteed future date)
    fireEvent.click(screen.getByRole('button', { name: /^15\b/ }));
    await waitFor(() => {
      expect(screen.getByText('Request OFF')).toBeInTheDocument();
    });
    expect(screen.getByText('Preferred Shift')).toBeInTheDocument();

    // Close modal & switch tabs
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: /Team/i }));
    await waitFor(() => {
      expect(screen.getByText(/Team schedule will appear/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Swaps/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Request Mutual Off-Day Swap/i })).toBeInTheDocument();
    });
  });
});
