export type FinanceEntryType = 'INCOME' | 'EXPENSE';
export type FinancePaymentMethod = 'CASH' | 'CARD' | 'BANK_TRANSFER' | 'CHEQUE' | 'CREDIT';
export type FinancePaymentStatus = 'PAID' | 'PARTIAL' | 'UNPAID' | 'PENDING' | 'BOUNCED';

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
  amountPaid: number;
  remainingAmount: number;
  paymentMethod: FinancePaymentMethod;
  paymentStatus: FinancePaymentStatus;
  entryDate: string;
  dueDate: string | null;
  chequeNo: string;
  paidAt: string | null;
  settledMethod: string | null;
  sourceType: string;
  sourceId: number | null;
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
  posServiceCharges: number;
  posNetSales: number;
  foodSales: number;
  beverageSales: number;
  otherIncome: number;
  totalRevenue: number;
  cogs: number;
  stockPurchases: number;
  inventoryPurchases: number;
  grossProfit: number;
  grossMarginPercent: number;
  operatingExpenses: number;
  totalExpenses: number;
  netProfit: number;
  netMarginPercent: number;
  cashSales: number;
  cardSales: number;
  cashOtherIncome: number;
  cashExpenses: number;
  netCashFlow: number;
  outstandingPayables: number;
  pendingCheques: number;
  overduePayables: number;
  dueSoonPayables: number;
  bouncedCheques: number;
  expenseBreakdown: CategoryBreakdownItemModel[];
  incomeBreakdown: CategoryBreakdownItemModel[];
  dailySeries: DailyProfitPointModel[];
}
