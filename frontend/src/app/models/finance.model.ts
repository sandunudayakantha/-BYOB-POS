export type FinanceEntryType = 'INCOME' | 'EXPENSE';
export type FinancePaymentMethod = 'CASH' | 'CARD' | 'BANK_TRANSFER';

export interface FinanceCategoryModel {
  id: number;
  restaurantId: number;
  name: string;
  entryType: FinanceEntryType;
  isActive: boolean;
}

export interface FinanceEntryModel {
  id: number;
  restaurantId: number;
  branchId: number | null;
  branchName: string;
  categoryId: number;
  categoryName: string;
  entryType: FinanceEntryType;
  title: string;
  amount: number;
  paymentMethod: FinancePaymentMethod;
  entryDate: string;
  referenceNo: string;
  notes: string;
  createdByName: string | null;
  createdAt: string;
}

export interface CategoryBreakdownItemModel {
  categoryId: number;
  categoryName: string;
  entryType: FinanceEntryType;
  totalAmount: number;
  count: number;
}

export interface DailyProfitPointModel {
  date: string;
  posSales: number;
  otherIncome: number;
  totalRevenue: number;
  cogs: number;
  expenses: number;
  netProfit: number;
}

export interface ProfitReportModel {
  dateFrom: string;
  dateTo: string;
  branchId: number | null;
  totalOrders: number;
  posGrossSales: number;
  posDiscounts: number;
  posNetSales: number;
  foodSales: number;
  beverageSales: number;
  otherIncome: number;
  totalRevenue: number;
  cogs: number;
  stockPurchases: number;
  grossProfit: number;
  grossMarginPercent: number;
  operatingExpenses: number;
  netProfit: number;
  netMarginPercent: number;
  cashSales: number;
  cardSales: number;
  cashOtherIncome: number;
  cashExpenses: number;
  netCashFlow: number;
  expenseBreakdown: CategoryBreakdownItemModel[];
  incomeBreakdown: CategoryBreakdownItemModel[];
  dailySeries: DailyProfitPointModel[];
}
