import { apiClient } from '@/app/core/http/api-client';
import type {
  FinanceCategoryModel,
  FinanceEntryModel,
  FinanceEntryType,
  FinancePaymentMethod,
  ProfitReportModel,
} from '@/app/models/finance.model';

function mapCategory(raw: any): FinanceCategoryModel {
  return {
    id: Number(raw.id),
    restaurantId: Number(raw.restaurant_id),
    name: raw.name || '',
    entryType: (raw.entry_type || 'EXPENSE') as FinanceEntryType,
    isActive: Boolean(raw.is_active ?? true),
  };
}

function mapEntry(raw: any): FinanceEntryModel {
  return {
    id: Number(raw.id),
    restaurantId: Number(raw.restaurant_id),
    branchId: raw.branch_id ?? null,
    branchName: raw.branch_name || 'All / Head Office',
    categoryId: Number(raw.category_id),
    categoryName: raw.category_name || 'Uncategorized',
    entryType: (raw.entry_type || 'EXPENSE') as FinanceEntryType,
    title: raw.title || '',
    amount: Number(raw.amount || 0),
    paymentMethod: (raw.payment_method || 'CASH') as FinancePaymentMethod,
    entryDate: raw.entry_date || '',
    referenceNo: raw.reference_no || '',
    notes: raw.notes || '',
    createdByName: raw.created_by_name ?? null,
    createdAt: raw.created_at || '',
  };
}

export async function getFinanceCategoriesApi(entryType?: FinanceEntryType): Promise<FinanceCategoryModel[]> {
  const res = await apiClient.get<any>('/finance/categories', {
    params: entryType ? { entryType } : undefined,
  });
  return (res.data.data || []).map(mapCategory);
}

export async function createFinanceCategoryApi(payload: {
  name: string;
  entryType: FinanceEntryType;
}): Promise<FinanceCategoryModel> {
  const res = await apiClient.post<any>('/finance/categories', {
    name: payload.name,
    entry_type: payload.entryType,
  });
  return mapCategory(res.data.data);
}

export async function deleteFinanceCategoryApi(categoryId: number): Promise<void> {
  await apiClient.delete(`/finance/categories/${categoryId}`);
}

export interface FinanceEntriesFilter {
  branchId?: number | null;
  entryType?: FinanceEntryType;
  categoryId?: number;
  dateFrom?: string;
  dateTo?: string;
}

export async function getFinanceEntriesApi(filters: FinanceEntriesFilter): Promise<FinanceEntryModel[]> {
  const params: Record<string, any> = {};
  if (filters.branchId) params.branchId = filters.branchId;
  if (filters.entryType) params.entryType = filters.entryType;
  if (filters.categoryId) params.categoryId = filters.categoryId;
  if (filters.dateFrom) params.dateFrom = filters.dateFrom;
  if (filters.dateTo) params.dateTo = filters.dateTo;

  const res = await apiClient.get<any>('/finance/entries', { params });
  return (res.data.data || []).map(mapEntry);
}

export interface FinanceEntryInput {
  branchId: number | null;
  categoryId: number;
  entryType: FinanceEntryType;
  title: string;
  amount: number;
  paymentMethod: FinancePaymentMethod;
  entryDate: string;
  referenceNo?: string;
  notes?: string;
}

export async function createFinanceEntryApi(payload: FinanceEntryInput): Promise<FinanceEntryModel> {
  const res = await apiClient.post<any>('/finance/entries', {
    branch_id: payload.branchId,
    category_id: payload.categoryId,
    entry_type: payload.entryType,
    title: payload.title,
    amount: payload.amount,
    payment_method: payload.paymentMethod,
    entry_date: payload.entryDate,
    reference_no: payload.referenceNo || '',
    notes: payload.notes || '',
  });
  return mapEntry(res.data.data);
}

export async function updateFinanceEntryApi(
  entryId: number,
  payload: Partial<FinanceEntryInput>
): Promise<FinanceEntryModel> {
  const body: Record<string, any> = {};
  if (payload.branchId !== undefined) body.branch_id = payload.branchId;
  if (payload.categoryId !== undefined) body.category_id = payload.categoryId;
  if (payload.entryType !== undefined) body.entry_type = payload.entryType;
  if (payload.title !== undefined) body.title = payload.title;
  if (payload.amount !== undefined) body.amount = payload.amount;
  if (payload.paymentMethod !== undefined) body.payment_method = payload.paymentMethod;
  if (payload.entryDate !== undefined) body.entry_date = payload.entryDate;
  if (payload.referenceNo !== undefined) body.reference_no = payload.referenceNo;
  if (payload.notes !== undefined) body.notes = payload.notes;

  const res = await apiClient.patch<any>(`/finance/entries/${entryId}`, body);
  return mapEntry(res.data.data);
}

export async function deleteFinanceEntryApi(entryId: number): Promise<void> {
  await apiClient.delete(`/finance/entries/${entryId}`);
}

export async function getProfitReportApi(params: {
  branchId?: number | null;
  dateFrom?: string;
  dateTo?: string;
}): Promise<ProfitReportModel> {
  const query: Record<string, any> = {};
  if (params.branchId) query.branchId = params.branchId;
  if (params.dateFrom) query.dateFrom = params.dateFrom;
  if (params.dateTo) query.dateTo = params.dateTo;

  const res = await apiClient.get<any>('/finance/profit-report', { params: query });
  const d = res.data.data || {};
  return {
    dateFrom: d.date_from || '',
    dateTo: d.date_to || '',
    branchId: d.branch_id ?? null,
    totalOrders: Number(d.total_orders || 0),
    posGrossSales: Number(d.pos_gross_sales || 0),
    posDiscounts: Number(d.pos_discounts || 0),
    posNetSales: Number(d.pos_net_sales || 0),
    foodSales: Number(d.food_sales || 0),
    beverageSales: Number(d.beverage_sales || 0),
    otherIncome: Number(d.other_income || 0),
    totalRevenue: Number(d.total_revenue || 0),
    cogs: Number(d.cogs || 0),
    stockPurchases: Number(d.stock_purchases || 0),
    grossProfit: Number(d.gross_profit || 0),
    grossMarginPercent: Number(d.gross_margin_percent || 0),
    operatingExpenses: Number(d.operating_expenses || 0),
    netProfit: Number(d.net_profit || 0),
    netMarginPercent: Number(d.net_margin_percent || 0),
    cashSales: Number(d.cash_sales || 0),
    cardSales: Number(d.card_sales || 0),
    cashOtherIncome: Number(d.cash_other_income || 0),
    cashExpenses: Number(d.cash_expenses || 0),
    netCashFlow: Number(d.net_cash_flow || 0),
    expenseBreakdown: (d.expense_breakdown || []).map((x: any) => ({
      categoryId: Number(x.category_id),
      categoryName: x.category_name || '',
      entryType: x.entry_type,
      totalAmount: Number(x.total_amount || 0),
      count: Number(x.count || 0),
    })),
    incomeBreakdown: (d.income_breakdown || []).map((x: any) => ({
      categoryId: Number(x.category_id),
      categoryName: x.category_name || '',
      entryType: x.entry_type,
      totalAmount: Number(x.total_amount || 0),
      count: Number(x.count || 0),
    })),
    dailySeries: (d.daily_series || []).map((p: any) => ({
      date: p.date,
      posSales: Number(p.pos_sales || 0),
      otherIncome: Number(p.other_income || 0),
      totalRevenue: Number(p.total_revenue || 0),
      cogs: Number(p.cogs || 0),
      expenses: Number(p.expenses || 0),
      netProfit: Number(p.net_profit || 0),
    })),
  };
}
