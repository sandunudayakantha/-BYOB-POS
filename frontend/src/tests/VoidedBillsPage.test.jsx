import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { VoidedBillsPage } from '../app/pages/owner/voided-bills.page';
import { apiClient } from '../app/core/http/api-client';

vi.mock('../app/core/http/api-client', () => ({
  apiClient: {
    get: vi.fn(),
  },
}));

vi.mock('../contexts/BranchContext', () => ({
  useBranch: () => ({
    activeBranch: { _id: 1, id: 1, name: 'Main Branch' },
  }),
}));

describe('VoidedBillsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiClient.get.mockImplementation((_url, config) => {
      const skip = config?.params?.skip ?? 0;
      return Promise.resolve({
        data: [
          {
            id: skip + 1,
            order_number: skip === 0 ? 'INV-PAGE1' : 'INV-PAGE2',
            branch_id: 1,
            table_label: 'T-01',
            customer_name: 'Guest',
            payment_method: 'CASH',
            total_amount: 1500,
            business_date: '2026-12-20',
            notes: 'VOIDED: Mistake',
            created_at: '2026-12-20T10:00:00Z',
          },
        ],
        pagination: { total: 25, skip, limit: 20 },
      });
    });
  });

  it('renders voided bills table and paginates server-side with skip=20', async () => {
    render(<VoidedBillsPage />);

    await waitFor(() => {
      expect(screen.getByText('INV-PAGE1')).toBeInTheDocument();
    });
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => {
      expect(screen.getByText('INV-PAGE2')).toBeInTheDocument();
    });
    expect(apiClient.get).toHaveBeenLastCalledWith('/pos/orders/voided', {
      params: { skip: 20, limit: 20, branchId: 1 },
    });
  });
});
