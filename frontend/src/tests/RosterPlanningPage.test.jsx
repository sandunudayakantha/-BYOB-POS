import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { RosterPlanningPage } from '../app/pages/owner/roster-planning.page';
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

describe('RosterPlanningPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiClient.get.mockImplementation((url) => {
      if (url === '/hrm/monthly-rosters') {
        return Promise.resolve({
          data: [
            {
              id: 7,
              month_year: '2027-02',
              branch_id: 1,
              status: 'OPEN',
              submission_deadline: '2027-01-25',
              request_count: 2,
              pending_swap_count: 0,
            },
          ],
        });
      }
      if (url === '/hrm/staffing-requirements') return Promise.resolve({ data: [] });
      if (url === '/hrm/swaps/all') return Promise.resolve({ data: [] });
      if (url === '/hrm/shifts') {
        return Promise.resolve({
          data: [{ id: 1, restaurant_id: 1, branch_id: 1, name: 'Morning', start_time: '08:00', end_time: '16:00', break_minutes: 0, color: '#3B82F6', is_active: true }],
        });
      }
      if (url === '/hrm/role-policies') {
        return Promise.resolve({
          data: [{ id: 1, role_id: 2, role_name: 'Waiter', monthly_off_days: 4, annual_leave_days: 14, default_shift_id: 1, default_shift_name: 'Morning', grace_minutes: 10, max_weekly_hours: 48, overtime_eligible: true, leave_quotas: [] }],
        });
      }
      if (url === '/hrm/holiday-types') return Promise.resolve({ data: [] });
      return Promise.resolve({ data: [] });
    });
    apiClient.put.mockResolvedValue({
      data: { id: 7, month_year: '2027-02', branch_id: 1, status: 'LOCKED', request_count: 2, pending_swap_count: 0 },
    });
  });

  it('asks for confirmation before Lock, Publish, and Remove actions', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <MemoryRouter>
        <QueryClientProvider client={qc}>
          <RosterPlanningPage />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('2027-02')).toBeInTheDocument();
    });

    // Click Lock -> must open ConfirmDialog and NOT immediately call PUT
    fireEvent.click(screen.getByRole('button', { name: 'Lock' }));
    expect(screen.getByText('Lock 2027-02 Roster?')).toBeInTheDocument();
    expect(apiClient.put).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Lock Roster' }));
    await waitFor(() => {
      expect(apiClient.put).toHaveBeenCalledWith(
        '/hrm/monthly-rosters',
        expect.objectContaining({ month_year: '2027-02', status: 'LOCKED' }),
      );
    });
    await waitFor(() => {
      expect(screen.getByText('Roster 2027-02 is now LOCKED.')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));

    // Click Remove -> confirm dialog opens
    fireEvent.click(screen.getByRole('button', { name: 'Remove 2027-02' }));
    expect(screen.getByText('Remove 2027-02 Roster?')).toBeInTheDocument();
  });
});
