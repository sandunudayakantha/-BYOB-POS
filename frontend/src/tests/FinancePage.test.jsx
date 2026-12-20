import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi } from 'vitest';
import { FinancePage } from '../app/pages/owner/finance.page';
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
    activeBranch: { _id: 1, name: 'Kandy Branch' },
  }),
}));

const mockReport = {
  date_from: '2026-12-01',
  date_to: '2026-12-03',
  branch_id: 1,
  total_orders: 12,
  pos_gross_sales: 50000,
  pos_discounts: 2000,
  pos_net_sales: 48000,
  food_sales: 30000,
  beverage_sales: 20000,
  other_income: 5000,
  total_revenue: 53000,
  cogs: 14000,
  stock_purchases: 10000,
  inventory_purchases: 10000,
  gross_profit: 39000,
  gross_margin_percent: 73.6,
  operating_expenses: 8000,
  total_expenses: 18000,
  net_profit: 35000,
  net_margin_percent: 66.0,
  cash_sales: 30000,
  card_sales: 18000,
  cash_other_income: 5000,
  cash_expenses: 4000,
  net_cash_flow: 31000,
  outstanding_payables: 6000,
  pending_cheques: 8000,
  expense_breakdown: [
    { category_id: 1, category_name: 'Inventory Purchases', entry_type: 'EXPENSE', total_amount: 10000, count: 2 },
    { category_id: 2, category_name: 'Utilities', entry_type: 'EXPENSE', total_amount: 8000, count: 1 },
  ],
  income_breakdown: [],
  daily_series: [
    {
      date: '2026-12-03',
      pos_sales: 48000,
      other_income: 5000,
      total_revenue: 53000,
      cogs: 14000,
      expenses: 18000,
      net_profit: 35000,
    },
  ],
};

const mockCategories = [
  { id: 1, restaurant_id: 1, name: 'Inventory Purchases', entry_type: 'EXPENSE', is_active: true },
  { id: 2, restaurant_id: 1, name: 'Utilities', entry_type: 'EXPENSE', is_active: true },
  { id: 3, restaurant_id: 1, name: 'Corkage', entry_type: 'INCOME', is_active: true },
];

const mockEntries = [
  {
    id: 10,
    restaurant_id: 1,
    branch_id: 1,
    branch_name: 'Kandy Branch',
    category_id: 1,
    category_name: 'Inventory Purchases',
    entry_type: 'EXPENSE',
    title: 'Stock Purchase: Vodka',
    amount: 6000,
    payment_method: 'CREDIT',
    payment_status: 'UNPAID',
    entry_date: '2026-12-03',
    due_date: '2026-12-10',
    cheque_no: '',
    paid_at: null,
    settled_method: null,
    source_type: 'INVENTORY_PURCHASE',
    source_id: 99,
    reference_no: 'BAT-01',
    notes: '',
    created_by_name: 'Owner',
    created_at: '2026-12-03T10:00:00Z',
  },
];

function renderPage() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <FinancePage />
    </QueryClientProvider>
  );
}

describe('FinancePage Component & Workflows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiClient.get.mockImplementation((url) => {
      if (url.includes('/finance/profit-report')) {
        return Promise.resolve({ data: { data: mockReport } });
      }
      if (url.includes('/finance/categories')) {
        return Promise.resolve({ data: { data: mockCategories } });
      }
      if (url.includes('/finance/entries')) {
        return Promise.resolve({ data: { data: mockEntries } });
      }
      return Promise.resolve({ data: { data: [] } });
    });
    apiClient.post.mockResolvedValue({ data: { data: { ...mockEntries[0], payment_status: 'PAID' } } });
  });

  it('renders Profit & Loss KPIs, Cash Flow, and Daily Breakdown', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Total Income (POS + Other)')).toBeInTheDocument();
    });

    expect(screen.getAllByText(/Rs\. 53,000\.00/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Unpaid Credit & Cheques')).toBeInTheDocument();
    expect(screen.getByText(/Net Cash in Hand/)).toBeInTheDocument();
    expect(screen.getByText(/Rs\. 31,000\.00/)).toBeInTheDocument();
  });

  it('switches to Expenses & Incomes tab, shows UNPAID badge, and settles credit entry', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Total Income (POS + Other)')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Expenses & Incomes/i }));

    await waitFor(() => {
      expect(screen.getByText('Stock Purchase: Vodka')).toBeInTheDocument();
      expect(screen.getByText('UNPAID')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Settle'));

    await waitFor(() => {
      expect(screen.getByText('Settle Payable / Clear Cheque')).toBeInTheDocument();
    });

    fireEvent.submit(screen.getByText('Confirm Paid / Cleared').closest('form'));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith(
        '/finance/entries/10/settle',
        expect.objectContaining({ settled_method: 'CASH' })
      );
    });
  });

  it('opens Add Expense modal and records a CHEQUE expense with cheque number', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Total Income (POS + Other)')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Add Expense'));

    await waitFor(() => {
      expect(screen.getByText('Record Expense')).toBeInTheDocument();
    });

    // Ensure category is selected
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[0], { target: { value: '1' } });
    fireEvent.change(screen.getByPlaceholderText(/Monthly Rent/), {
      target: { value: 'Generator Fuel' },
    });
    fireEvent.change(screen.getByPlaceholderText('0.00'), {
      target: { value: '2500' },
    });

    fireEvent.change(selects[1], { target: { value: 'CHEQUE' } });

    await waitFor(() => {
      expect(screen.getByPlaceholderText('e.g. CHQ-004512')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText('e.g. CHQ-004512'), {
      target: { value: 'CHQ-777' },
    });

    fireEvent.submit(screen.getByText('Save Entry').closest('form'));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith(
        '/finance/entries',
        expect.objectContaining({
          title: 'Generator Fuel',
          amount: 2500,
          payment_method: 'CHEQUE',
          cheque_no: 'CHQ-777',
        })
      );
    });
  });
});
