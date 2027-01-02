import React, { useMemo, useState } from 'react';
import { useBranch } from '@/contexts/BranchContext';
import {
  useFinanceCategoriesUseCase,
  useFinanceEntriesUseCase,
  useProfitReportUseCase,
} from '@/app/domain/finance/use-finance.use-case';
import { PageHeader } from '@/atomic/mol.page-header';
import { Tabs } from '@/atomic/mol.tabs';
import { DataTable, type Column } from '@/atomic/obj.data-table';
import { PaginationBar } from '@/app/components/shared/pagination-bar.component';
import { Modal } from '@/atomic/obj.modal';
import { useConfirmAction } from '@/atomic/obj.confirm-dialog';
import { Input } from '@/atomic/atm.input';
import { Select } from '@/atomic/atm.select';
import { Button } from '@/atomic/atm.button';
import { Badge } from '@/atomic/atm.badge';
import toast from 'react-hot-toast';
import {
  BanknotesIcon,
  ChartBarIcon,
  PlusIcon,
  PencilSquareIcon,
  TrashIcon,
  ArrowDownTrayIcon,
  TagIcon,
  CheckCircleIcon,
  ListBulletIcon,
} from '@heroicons/react/24/outline';
import { PosDailySalesModal } from '@/app/components/finance/pos-daily-sales-modal.component';
import type {
  DailyProfitPointModel,
  FinanceEntryModel,
  FinanceEntryType,
  FinancePaymentMethod,
  FinancePaymentStatus,
} from '@/app/models/finance.model';

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function fmtMoney(n: number): string {
  return `Rs. ${Number(n || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const FinancePage: React.FC = () => {
  const { activeBranch } = useBranch();
  const selectedBranchId = activeBranch ? Number(activeBranch._id || activeBranch.id) : null;
  const [posSalesModalEntry, setPosSalesModalEntry] = useState<FinanceEntryModel | null>(null);

  const today = useMemo(() => new Date(), []);
  const monthStart = useMemo(() => new Date(today.getFullYear(), today.getMonth(), 1), [today]);

  const [activeTab, setActiveTab] = useState<'report' | 'entries'>('report');
  const [dateFrom, setDateFrom] = useState(toIsoDate(monthStart));
  const [dateTo, setDateTo] = useState(toIsoDate(today));
  const [branchScope, setBranchScope] = useState<'branch' | 'all'>('branch');
  const [typeFilter, setTypeFilter] = useState<'ALL' | FinanceEntryType>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | FinancePaymentStatus>('ALL');

  const effectiveBranchId = branchScope === 'branch' ? selectedBranchId : null;

  const { report, isLoading: loadingReport } = useProfitReportUseCase({
    branchId: effectiveBranchId,
    dateFrom,
    dateTo,
  });

  const { categories, createCategory, deleteCategory, isSavingCategory } =
    useFinanceCategoriesUseCase();

  const [entriesPage, setEntriesPage] = useState(1);
  const entriesPageSize = 20;
  const [dailyPage, setDailyPage] = useState(1);
  const dailyPageSize = 15;

  const {
    entries,
    total: entriesTotal,
    isLoading: loadingEntries,
    createEntry,
    updateEntry,
    settleEntry,
    deleteEntry,
    isSaving,
  } = useFinanceEntriesUseCase({
    branchId: effectiveBranchId,
    entryType: typeFilter === 'ALL' ? undefined : typeFilter,
    paymentStatus: statusFilter === 'ALL' ? undefined : statusFilter,
    dateFrom,
    dateTo,
    skip: (entriesPage - 1) * entriesPageSize,
    limit: entriesPageSize,
  });

  // Entry Modal State
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const { confirm, confirmDialog } = useConfirmAction();
  const [editingEntry, setEditingEntry] = useState<FinanceEntryModel | null>(null);
  const [formType, setFormType] = useState<FinanceEntryType>('EXPENSE');
  const [formCategoryId, setFormCategoryId] = useState<string>('');
  const [formTitle, setFormTitle] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [formPayment, setFormPayment] = useState<FinancePaymentMethod>('CASH');
  const [formDate, setFormDate] = useState(toIsoDate(today));
  const [formDueDate, setFormDueDate] = useState('');
  const [formChequeNo, setFormChequeNo] = useState('');
  const [formRef, setFormRef] = useState('');
  const [formNotes, setFormNotes] = useState('');

  // Settle Modal State
  const [settlingEntry, setSettlingEntry] = useState<FinanceEntryModel | null>(null);
  const [settleMethod, setSettleMethod] = useState<'CASH' | 'CARD' | 'BANK_TRANSFER' | 'CHEQUE'>('CASH');
  const [settleAmount, setSettleAmount] = useState('');
  const [settleRef, setSettleRef] = useState('');
  const [settleNotes, setSettleNotes] = useState('');

  // Inline Category Modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState<FinanceEntryType>('EXPENSE');

  const applyPreset = (preset: 'today' | '7d' | 'month') => {
    const now = new Date();
    setDateTo(toIsoDate(now));
    if (preset === 'today') {
      setDateFrom(toIsoDate(now));
    } else if (preset === '7d') {
      const d = new Date(now);
      d.setDate(d.getDate() - 6);
      setDateFrom(toIsoDate(d));
    } else {
      setDateFrom(toIsoDate(new Date(now.getFullYear(), now.getMonth(), 1)));
    }
  };

  const filteredCategoriesForForm = useMemo(
    () => categories.filter((c) => c.entryType === formType),
    [categories, formType]
  );

  const openNewEntry = (defaultType: FinanceEntryType) => {
    setEditingEntry(null);
    setFormType(defaultType);
    const firstCat = categories.find((c) => c.entryType === defaultType);
    setFormCategoryId(firstCat ? String(firstCat.id) : '');
    setFormTitle('');
    setFormAmount('');
    setFormPayment('CASH');
    setFormDate(toIsoDate(new Date()));
    setFormDueDate('');
    setFormChequeNo('');
    setFormRef('');
    setFormNotes('');
    setEntryModalOpen(true);
  };

  const openEditEntry = (entry: FinanceEntryModel) => {
    setEditingEntry(entry);
    setFormType(entry.entryType);
    setFormCategoryId(String(entry.categoryId));
    setFormTitle(entry.title);
    setFormAmount(String(entry.amount));
    setFormPayment(entry.paymentMethod);
    setFormDate(entry.entryDate);
    setFormDueDate(entry.dueDate || '');
    setFormChequeNo(entry.chequeNo || '');
    setFormRef(entry.referenceNo);
    setFormNotes(entry.notes);
    setEntryModalOpen(true);
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(formAmount);
    if (!formTitle.trim() || !formCategoryId || !Number.isFinite(amt) || amt <= 0) {
      toast.error('Please enter a category, title, and valid amount');
      return;
    }
    try {
      const payload = {
        branchId: effectiveBranchId,
        categoryId: Number(formCategoryId),
        entryType: formType,
        title: formTitle.trim(),
        amount: amt,
        paymentMethod: formPayment,
        entryDate: formDate,
        dueDate: formDueDate || null,
        chequeNo: formChequeNo.trim(),
        referenceNo: formRef.trim(),
        notes: formNotes.trim(),
      };
      if (editingEntry) {
        await updateEntry({ id: editingEntry.id, payload });
        toast.success('Entry updated');
      } else {
        await createEntry(payload);
        toast.success(`${formType === 'INCOME' ? 'Income' : 'Expense'} recorded`);
      }
      setEntryModalOpen(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to save entry');
    }
  };

  const handleSettleEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settlingEntry) return;
    const payAmt = settleAmount ? Number(settleAmount) : undefined;
    if (payAmt !== undefined && (!Number.isFinite(payAmt) || payAmt <= 0)) {
      toast.error('Enter a valid settlement amount');
      return;
    }
    try {
      await settleEntry({
        id: settlingEntry.id,
        payload: {
          settledMethod: settleMethod,
          amount: payAmt,
          action: 'PAY',
          referenceNo: settleRef.trim(),
          notes: settleNotes.trim(),
        },
      });
      toast.success('Payment recorded');
      setSettlingEntry(null);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to settle entry');
    }
  };

  const handleBounceCheque = async () => {
    if (!settlingEntry) return;
    try {
      await settleEntry({
        id: settlingEntry.id,
        payload: {
          settledMethod: 'CHEQUE',
          action: 'BOUNCE',
          notes: settleNotes.trim() || 'Cheque bounced',
        },
      });
      toast.error('Cheque marked as BOUNCED (kept as unpaid payable)');
      setSettlingEntry(null);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to update cheque');
    }
  };

  const handleDeleteEntry = (entry: FinanceEntryModel) => {
    confirm({
      title: 'Delete Finance Entry',
      message: `Delete "${entry.title}" (${fmtMoney(entry.amount)})? This action cannot be undone.`,
      confirmLabel: 'Delete',
      loadingLabel: 'Deleting...',
      variant: 'danger',
      successMessage: 'Finance entry deleted.',
      errorMessage: 'Failed to delete entry.',
      onConfirm: async () => {
        await deleteEntry(entry.id);
      },
    });
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    try {
      const created = await createCategory({ name: catName.trim(), entryType: catType });
      toast.success(`Category "${created.name}" created`);
      setCatName('');
      if (entryModalOpen && created.entryType === formType) {
        setFormCategoryId(String(created.id));
      }
      setCatModalOpen(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to create category');
    }
  };

  const escapeCsvCell = (cell: unknown): string => {
    const raw = String(cell ?? '');
    // Neutralize spreadsheet formula injection characters (=, +, -, @, tab, CR) on non-numeric strings
    const isFiniteNumber = raw !== '' && !Number.isNaN(Number(raw));
    const safe = !isFiniteNumber && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    if (/[",\n\r]/.test(safe)) {
      return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
  };

  const handleExportCsv = () => {
    if (!report) return;
    const rows = [
      ['Metric', 'Amount'],
      ['Date From', report.dateFrom],
      ['Date To', report.dateTo],
      ['POS Gross Sales', String(report.posGrossSales)],
      ['POS Discounts', String(report.posDiscounts)],
      ['POS Service Charges', String(report.posServiceCharges)],
      ['POS Net Sales', String(report.posNetSales)],
      ['Food Sales', String(report.foodSales)],
      ['Beverage Sales', String(report.beverageSales)],
      ['Other Income', String(report.otherIncome)],
      ['Total Revenue', String(report.totalRevenue)],
      ['COGS (Inventory)', String(report.cogs)],
      ['Gross Profit', String(report.grossProfit)],
      ['Operating Expenses', String(report.operatingExpenses)],
      ['Net Profit', String(report.netProfit)],
      ['Net Cash Flow', String(report.netCashFlow)],
      [],
      ['Date', 'POS Sales', 'Other Income', 'Total Revenue', 'COGS', 'Expenses', 'Net Profit'],
      ...report.dailySeries.map((d) => [
        d.date,
        String(d.posSales),
        String(d.otherIncome),
        String(d.totalRevenue),
        String(d.cogs),
        String(d.expenses),
        String(d.netProfit),
      ]),
    ];
    const csv = rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `profit-report-${report.dateFrom}-to-${report.dateTo}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const entryColumns: Column<FinanceEntryModel>[] = [
    {
      key: 'date',
      header: 'Date',
      render: (e) => <span className="text-xs font-semibold text-ink-secondary">{e.entryDate}</span>,
    },
    {
      key: 'type',
      header: 'Type',
      render: (e) => (
        <Badge tone={e.entryType === 'INCOME' ? 'success' : 'danger'}>
          {e.entryType}
        </Badge>
      ),
    },
    {
      key: 'title',
      header: 'Title & Notes',
      render: (e) => (
        <div>
          <p className="text-xs font-bold text-ink">{e.title}</p>
          {e.notes && <p className="text-[11px] text-ink-muted line-clamp-1">{e.notes}</p>}
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (e) => <Badge tone="neutral">{e.categoryName}</Badge>,
    },
    {
      key: 'branch',
      header: 'Branch',
      render: (e) => <span className="text-xs text-ink-muted">{e.branchName}</span>,
    },
    {
      key: 'method',
      header: 'Payment & Status',
      render: (e) => (
        <div className="space-y-1">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-ink-secondary">{e.paymentMethod}</span>
            <Badge
              tone={
                e.paymentStatus === 'PAID'
                  ? 'success'
                  : e.paymentStatus === 'PENDING' || e.paymentStatus === 'PARTIAL'
                    ? 'warning'
                    : 'danger'
              }
            >
              {e.paymentStatus}
            </Badge>
          </div>
          {e.paymentStatus === 'PARTIAL' && (
            <p className="text-[10px] text-warning-text">
              Paid: {fmtMoney(e.amountPaid)} • Bal: {fmtMoney(e.remainingAmount)}
            </p>
          )}
          {e.chequeNo && <p className="text-[10px] text-ink-muted">Chq: {e.chequeNo}</p>}
          {e.dueDate && e.paymentStatus !== 'PAID' && (
            <p className="text-[10px] text-warning-text">Due: {e.dueDate}</p>
          )}
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      render: (e) => (
        <span
          className={`text-xs font-extrabold ${
            e.entryType === 'INCOME' ? 'text-success-text' : 'text-danger-text'
          }`}
        >
          {e.entryType === 'INCOME' ? '+' : '-'} {fmtMoney(e.amount)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (e) => (
        <div className="flex justify-end gap-1.5">
          {(e.categoryName === 'POS Sales' || e.title.startsWith('POS Daily Sales')) && (
            <Button
              variant="soft-primary"
              size="sm"
              className="whitespace-nowrap"
              onClick={() => setPosSalesModalEntry(e)}
              title="View individual POS bills for this day"
            >
              <ListBulletIcon className="w-3.5 h-3.5 mr-1" />
              View Bills
            </Button>
          )}
          {e.paymentStatus !== 'PAID' && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setSettlingEntry(e);
                setSettleMethod(e.paymentMethod === 'CHEQUE' ? 'BANK_TRANSFER' : 'CASH');
                setSettleAmount(String(e.remainingAmount || e.amount));
                setSettleRef(e.referenceNo || e.chequeNo || '');
                setSettleNotes('');
              }}
              title="Mark Paid / Cleared"
            >
              <CheckCircleIcon className="w-3.5 h-3.5 mr-1" />
              Settle
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => openEditEntry(e)}>
            <PencilSquareIcon className="w-3.5 h-3.5" />
          </Button>
          <Button variant="danger" size="sm" onClick={() => handleDeleteEntry(e)}>
            <TrashIcon className="w-3.5 h-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  const dailyColumns: Column<DailyProfitPointModel>[] = [
    {
      key: 'date',
      header: 'Date',
      render: (d) => <span className="text-xs font-semibold text-ink">{d.date}</span>,
    },
    {
      key: 'posSales',
      header: 'POS Sales',
      align: 'right',
      render: (d) => <span className="text-xs text-ink-secondary">{fmtMoney(d.posSales)}</span>,
    },
    {
      key: 'otherIncome',
      header: 'Other Income',
      align: 'right',
      render: (d) => <span className="text-xs text-success-text">{fmtMoney(d.otherIncome)}</span>,
    },
    {
      key: 'totalRevenue',
      header: 'Revenue',
      align: 'right',
      render: (d) => <span className="text-xs font-bold text-ink">{fmtMoney(d.totalRevenue)}</span>,
    },
    {
      key: 'cogs',
      header: 'COGS',
      align: 'right',
      render: (d) => <span className="text-xs text-warning-text">{fmtMoney(d.cogs)}</span>,
    },
    {
      key: 'expenses',
      header: 'Expenses',
      align: 'right',
      render: (d) => <span className="text-xs text-danger-text">{fmtMoney(d.expenses)}</span>,
    },
    {
      key: 'netProfit',
      header: 'Net Profit',
      align: 'right',
      render: (d) => (
        <span
          className={`text-xs font-extrabold ${
            d.netProfit >= 0 ? 'text-success-text' : 'text-danger-text'
          }`}
        >
          {fmtMoney(d.netProfit)}
        </span>
      ),
    },
  ];

  const totalEntriesIncome = useMemo(
    () => entries.filter((e) => e.entryType === 'INCOME').reduce((s, e) => s + e.amount, 0),
    [entries]
  );
  const totalEntriesExpense = useMemo(
    () => entries.filter((e) => e.entryType === 'EXPENSE').reduce((s, e) => s + e.amount, 0),
    [entries]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Finance, Expenses & Profit Report"
        badge={branchScope === 'branch' && activeBranch ? activeBranch.name : 'All Branches'}
        subtitle="Track operating expenses, other incomes, COGS, and real-time Profit & Loss."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setCatModalOpen(true)}>
              <TagIcon className="w-4 h-4 mr-1.5" />
              Categories
            </Button>
            <Button variant="secondary" onClick={() => openNewEntry('INCOME')}>
              <PlusIcon className="w-4 h-4 mr-1.5" />
              Add Income
            </Button>
            <Button variant="primary" onClick={() => openNewEntry('EXPENSE')}>
              <PlusIcon className="w-4 h-4 mr-1.5" />
              Add Expense
            </Button>
          </div>
        }
      />

      {/* Filter & Date Range Bar */}
      <div className="flex flex-wrap items-end justify-between gap-3 p-4 rounded-2xl bg-surface border border-theme">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => applyPreset('today')}>
            Today
          </Button>
          <Button variant="secondary" size="sm" onClick={() => applyPreset('7d')}>
            Last 7 Days
          </Button>
          <Button variant="secondary" size="sm" onClick={() => applyPreset('month')}>
            This Month
          </Button>
          <div className="flex items-center gap-2 ml-2">
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="py-1.5 text-xs"
            />
            <span className="text-xs text-ink-muted">to</span>
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="py-1.5 text-xs"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex gap-1 p-1 rounded-lg bg-surface-muted border border-theme">
            <Button
              type="button"
              size="sm"
              variant={branchScope === 'branch' ? 'primary' : 'ghost'}
              onClick={() => setBranchScope('branch')}
            >
              Current Branch
            </Button>
            <Button
              type="button"
              size="sm"
              variant={branchScope === 'all' ? 'primary' : 'ghost'}
              onClick={() => setBranchScope('all')}
            >
              All Branches
            </Button>
          </div>
          {report && (
            <Button variant="secondary" size="sm" onClick={handleExportCsv}>
              <ArrowDownTrayIcon className="w-4 h-4 mr-1.5" />
              Export CSV
            </Button>
          )}
        </div>
      </div>

      <Tabs
        activeKey={activeTab}
        onChange={(k) => setActiveTab(k as 'report' | 'entries')}
        items={[
          { key: 'report', label: 'Profit & Loss Report', icon: ChartBarIcon },
          { key: 'entries', label: 'Expenses & Incomes', count: entries.length, icon: BanknotesIcon },
        ]}
      />

      {activeTab === 'report' ? (
        loadingReport || !report ? (
          <div className="p-10 text-center text-sm text-ink-muted bg-surface rounded-2xl border border-theme">
            Loading profit & loss report...
          </div>
        ) : (
          <div className="space-y-6">
            {/* Manager & Accountant Alerts */}
            {(report.overduePayables > 0 || report.dueSoonPayables > 0 || report.bouncedCheques > 0) && (
              <div className="p-4 rounded-2xl bg-warning-bg/40 border border-warning-border flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  {report.overduePayables > 0 && (
                    <span className="font-extrabold text-danger-text">
                      Overdue Payables: {fmtMoney(report.overduePayables)}
                    </span>
                  )}
                  {report.dueSoonPayables > 0 && (
                    <span className="font-bold text-warning-text">
                      Due in 7 Days: {fmtMoney(report.dueSoonPayables)}
                    </span>
                  )}
                  {report.bouncedCheques > 0 && (
                    <span className="font-extrabold text-danger-text">
                      Bounced Cheques: {fmtMoney(report.bouncedCheques)}
                    </span>
                  )}
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setActiveTab('entries');
                    setStatusFilter('UNPAID');
                  }}
                >
                  Review Payables
                </Button>
              </div>
            )}

            {/* Top P&L KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="p-4 rounded-2xl bg-surface border border-theme">
                <p className="text-xs font-semibold text-ink-muted">Total Income (POS + Other)</p>
                <p className="text-xl font-extrabold text-ink mt-1">{fmtMoney(report.totalRevenue)}</p>
                <p className="text-[11px] text-ink-muted mt-1">
                  POS: {fmtMoney(report.posNetSales)} ({report.totalOrders} orders)
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-surface border border-theme">
                <p className="text-xs font-semibold text-ink-muted">Inventory Purchases</p>
                <p className="text-xl font-extrabold text-warning-text mt-1">
                  {fmtMoney(report.inventoryPurchases)}
                </p>
                <p className="text-[11px] text-ink-muted mt-1">
                  Sale COGS Ref: {fmtMoney(report.cogs)}
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-surface border border-theme">
                <p className="text-xs font-semibold text-ink-muted">Operating Expenses</p>
                <p className="text-xl font-extrabold text-danger-text mt-1">
                  {fmtMoney(report.operatingExpenses)}
                </p>
                <p className="text-[11px] text-ink-muted mt-1">
                  Total Exp: {fmtMoney(report.totalExpenses)}
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-surface border border-theme">
                <p className="text-xs font-semibold text-ink-muted">Unpaid Credit & Cheques</p>
                <p className="text-xl font-extrabold text-warning-text mt-1">
                  {fmtMoney(report.outstandingPayables + report.pendingCheques)}
                </p>
                <p className="text-[11px] text-ink-muted mt-1">
                  Credit: {fmtMoney(report.outstandingPayables)} • Chq: {fmtMoney(report.pendingCheques)}
                </p>
              </div>
              <div
                className={`p-4 rounded-2xl border ${
                  report.netProfit >= 0
                    ? 'bg-success-bg/40 border-success-border'
                    : 'bg-danger-bg/40 border-danger-border'
                }`}
              >
                <p className="text-xs font-semibold text-ink-muted">Net Profit</p>
                <p
                  className={`text-xl font-extrabold mt-1 ${
                    report.netProfit >= 0 ? 'text-success-text' : 'text-danger-text'
                  }`}
                >
                  {fmtMoney(report.netProfit)}
                </p>
                <p className="text-[11px] text-ink-muted mt-1">
                  Net Margin: {report.netMarginPercent}%
                </p>
              </div>
            </div>

            {/* Secondary Breakdowns: Sales Mix + Cash Flow + Category Expenses */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="p-5 rounded-2xl bg-surface border border-theme space-y-3">
                <h3 className="text-sm font-extrabold text-ink">POS Sales Mix</h3>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Gross Sales</span>
                    <span className="font-bold text-ink">{fmtMoney(report.posGrossSales)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Discounts Given</span>
                    <span className="font-bold text-danger-text">- {fmtMoney(report.posDiscounts)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Service Charges</span>
                    <span className="font-bold text-success-text">+ {fmtMoney(report.posServiceCharges)}</span>
                  </div>
                  <div className="flex justify-between border-t border-theme pt-2">
                    <span className="text-ink-muted">Food Sales</span>
                    <span className="font-bold text-ink">{fmtMoney(report.foodSales)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Beverage Sales</span>
                    <span className="font-bold text-ink">{fmtMoney(report.beverageSales)}</span>
                  </div>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-surface border border-theme space-y-3">
                <h3 className="text-sm font-extrabold text-ink">Cash Flow Summary</h3>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Cash POS Sales</span>
                    <span className="font-bold text-ink">{fmtMoney(report.cashSales)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Card POS Sales</span>
                    <span className="font-bold text-ink">{fmtMoney(report.cardSales)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Cash Other Income</span>
                    <span className="font-bold text-success-text">+ {fmtMoney(report.cashOtherIncome)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Cash Expenses</span>
                    <span className="font-bold text-danger-text">- {fmtMoney(report.cashExpenses)}</span>
                  </div>
                  <div className="flex justify-between border-t border-theme pt-2">
                    <span className="font-bold text-ink">Net Cash in Hand</span>
                    <span className="font-extrabold text-primary">{fmtMoney(report.netCashFlow)}</span>
                  </div>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-surface border border-theme space-y-3">
                <h3 className="text-sm font-extrabold text-ink">Expenses by Category</h3>
                {report.expenseBreakdown.length === 0 ? (
                  <p className="text-xs text-ink-muted">No operating expenses recorded in this period.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {report.expenseBreakdown.map((item) => (
                      <div key={item.categoryId} className="flex justify-between items-center">
                        <span className="text-ink-secondary">
                          {item.categoryName}{' '}
                          <span className="text-ink-muted">({item.count})</span>
                        </span>
                        <span className="font-bold text-danger-text">{fmtMoney(item.totalAmount)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Daily P&L Table */}
            <div className="space-y-3">
              <h3 className="text-sm font-extrabold text-ink">Daily Breakdown</h3>
              <DataTable
                columns={dailyColumns}
                data={report.dailySeries.slice(
                  (dailyPage - 1) * dailyPageSize,
                  dailyPage * dailyPageSize,
                )}
                keyExtractor={(d) => d.date}
                emptyMessage="No daily records in this period."
              />
              <PaginationBar
                page={dailyPage}
                pageSize={dailyPageSize}
                total={report.dailySeries.length}
                onPageChange={setDailyPage}
                itemLabel="days"
              />
            </div>
          </div>
        )
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(['ALL', 'EXPENSE', 'INCOME'] as const).map((t) => (
                <Button
                  key={t}
                  variant={typeFilter === t ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setTypeFilter(t)}
                >
                  {t === 'ALL' ? 'All Types' : t === 'EXPENSE' ? 'Expenses' : 'Incomes'}
                </Button>
              ))}
              <span className="mx-1 border-l border-theme" />
              {(['ALL', 'PAID', 'PARTIAL', 'UNPAID', 'PENDING', 'BOUNCED'] as const).map((st) => (
                <Button
                  key={st}
                  variant={statusFilter === st ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setStatusFilter(st)}
                >
                  {st === 'ALL'
                    ? 'All Status'
                    : st === 'UNPAID'
                      ? 'Unpaid Credit'
                      : st === 'PENDING'
                        ? 'Pending Cheques'
                        : st === 'PARTIAL'
                          ? 'Partial'
                          : st === 'BOUNCED'
                            ? 'Bounced'
                            : 'Paid'}
                </Button>
              ))}
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="text-success-text font-bold">
                Total Income: + {fmtMoney(totalEntriesIncome)}
              </span>
              <span className="text-danger-text font-bold">
                Total Expenses: - {fmtMoney(totalEntriesExpense)}
              </span>
            </div>
          </div>

          <DataTable
            columns={entryColumns}
            data={entries}
            keyExtractor={(e) => String(e.id)}
            isLoading={loadingEntries}
            emptyMessage="No income or expense entries recorded for this period."
          />
          <PaginationBar
            page={entriesPage}
            pageSize={entriesPageSize}
            total={entriesTotal}
            onPageChange={setEntriesPage}
            itemLabel="entries"
          />
        </div>
      )}

      {/* Add / Edit Entry Modal */}
      <Modal
        isOpen={entryModalOpen}
        onClose={() => setEntryModalOpen(false)}
        title={editingEntry ? 'Edit Finance Entry' : `Record ${formType === 'INCOME' ? 'Income' : 'Expense'}`}
      >
        <form onSubmit={handleSaveEntry} className="space-y-4">
          <div className="flex gap-2">
            {(['EXPENSE', 'INCOME'] as const).map((t) => (
              <Button
                key={t}
                type="button"
                variant={formType === t ? 'primary' : 'secondary'}
                size="sm"
                className="flex-1"
                onClick={() => {
                  setFormType(t);
                  const first = categories.find((c) => c.entryType === t);
                  setFormCategoryId(first ? String(first.id) : '');
                }}
              >
                {t}
              </Button>
            ))}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-sm font-semibold text-ink-secondary">Category</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setCatType(formType);
                  setCatModalOpen(true);
                }}
              >
                + New Category
              </Button>
            </div>
            <Select
              value={formCategoryId}
              onChange={(e) => setFormCategoryId(e.target.value)}
              options={[
                { value: '', label: 'Select category…' },
                ...filteredCategoriesForForm.map((c) => ({ value: String(c.id), label: c.name })),
              ]}
              required
            />
          </div>

          <Input
            label="Title / Description"
            placeholder="e.g. Monthly Rent / Electricity Bill / Event Booking"
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
            required
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Amount (Rs.)"
              type="number"
              step="0.01"
              min="0.01"
              placeholder="0.00"
              value={formAmount}
              onChange={(e) => setFormAmount(e.target.value)}
              required
            />
            <Input
              label="Date"
              type="date"
              value={formDate}
              onChange={(e) => setFormDate(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Payment Method"
              value={formPayment}
              onChange={(e) => setFormPayment(e.target.value as FinancePaymentMethod)}
              options={[
                { value: 'CASH', label: 'Cash' },
                { value: 'CARD', label: 'Card' },
                { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
                { value: 'CHEQUE', label: 'Cheque (Pending Clearance)' },
                { value: 'CREDIT', label: 'Credit (Unpaid Payable)' },
              ]}
            />
            <Input
              label="Reference / Invoice #"
              placeholder="Optional"
              value={formRef}
              onChange={(e) => setFormRef(e.target.value)}
            />
          </div>

          {(formPayment === 'CHEQUE' || formPayment === 'CREDIT') && (
            <div className="grid grid-cols-2 gap-3">
              {formPayment === 'CHEQUE' && (
                <Input
                  label="Cheque Number"
                  placeholder="e.g. CHQ-004512"
                  value={formChequeNo}
                  onChange={(e) => setFormChequeNo(e.target.value)}
                />
              )}
              <Input
                label={formPayment === 'CHEQUE' ? 'Cheque Date' : 'Credit Due Date'}
                type="date"
                value={formDueDate}
                onChange={(e) => setFormDueDate(e.target.value)}
              />
            </div>
          )}

          <Input
            label="Notes"
            placeholder="Optional details"
            value={formNotes}
            onChange={(e) => setFormNotes(e.target.value)}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setEntryModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isSaving}>
              Save Entry
            </Button>
          </div>
        </form>
      </Modal>

      {/* Settle Credit / Clear Cheque Modal */}
      <Modal
        isOpen={Boolean(settlingEntry)}
        onClose={() => setSettlingEntry(null)}
        title="Settle Payable / Clear Cheque"
      >
        {settlingEntry && (
          <form onSubmit={handleSettleEntry} className="space-y-4">
            <div className="p-3 rounded-xl bg-surface-muted border border-theme text-xs space-y-1">
              <p className="font-bold text-ink">{settlingEntry.title}</p>
              <p className="text-ink-muted">
                Total: <span className="font-bold text-ink">{fmtMoney(settlingEntry.amount)}</span> •
                Remaining: <span className="font-extrabold text-primary">{fmtMoney(settlingEntry.remainingAmount)}</span>
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Select
                label="Settled Via"
                value={settleMethod}
                onChange={(e) =>
                  setSettleMethod(e.target.value as 'CASH' | 'CARD' | 'BANK_TRANSFER' | 'CHEQUE')
                }
                options={[
                  { value: 'CASH', label: 'Cash' },
                  { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
                  { value: 'CARD', label: 'Card' },
                  { value: 'CHEQUE', label: 'Cheque' },
                ]}
              />
              <Input
                label="Payment Amount (Rs.)"
                type="number"
                step="0.01"
                min="0.01"
                max={String(settlingEntry.remainingAmount || settlingEntry.amount)}
                value={settleAmount}
                onChange={(e) => setSettleAmount(e.target.value)}
                required
              />
            </div>
            <Input
              label="Settlement Reference #"
              placeholder="Optional receipt / bank ref"
              value={settleRef}
              onChange={(e) => setSettleRef(e.target.value)}
            />
            <Input
              label="Notes"
              placeholder="Optional note (or bounce reason)"
              value={settleNotes}
              onChange={(e) => setSettleNotes(e.target.value)}
            />
            <div className="flex flex-wrap justify-between gap-2 pt-2">
              {settlingEntry.paymentMethod === 'CHEQUE' && settlingEntry.paymentStatus === 'PENDING' ? (
                <Button type="button" variant="danger" onClick={handleBounceCheque} isLoading={isSaving}>
                  Mark Bounced
                </Button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <Button type="button" variant="secondary" onClick={() => setSettlingEntry(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" isLoading={isSaving}>
                  Confirm Paid / Cleared
                </Button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      {/* Manage Categories Modal */}
      <Modal
        isOpen={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title="Finance Categories"
      >
        <div className="space-y-4">
          <form onSubmit={handleSaveCategory} className="flex gap-2 items-end">
            <div className="flex-1">
              <Input
                label="Category Name"
                placeholder="e.g. Rent, Salaries, Utilities, Corkage"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                required
              />
            </div>
            <Select
              value={catType}
              onChange={(e) => setCatType(e.target.value as FinanceEntryType)}
              options={[
                { value: 'EXPENSE', label: 'EXPENSE' },
                { value: 'INCOME', label: 'INCOME' },
              ]}
            />
            <Button type="submit" variant="primary" isLoading={isSavingCategory}>
              Add
            </Button>
          </form>

          <div className="divide-y divide-theme max-h-64 overflow-y-auto border border-theme rounded-xl">
            {categories.length === 0 ? (
              <p className="p-4 text-xs text-ink-muted text-center">No categories created yet.</p>
            ) : (
              categories.map((c) => (
                <div key={c.id} className="flex items-center justify-between px-3 py-2">
                  <div className="flex items-center gap-2">
                    <Badge tone={c.entryType === 'INCOME' ? 'success' : 'danger'}>
                      {c.entryType}
                    </Badge>
                    <span className="text-xs font-semibold text-ink">{c.name}</span>
                  </div>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={async () => {
                      try {
                        await deleteCategory(c.id);
                        toast.success('Category deleted');
                      } catch (err: any) {
                        toast.error(err?.response?.data?.detail || 'Cannot delete category');
                      }
                    }}
                  >
                    <TrashIcon className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>
      <PosDailySalesModal
        isOpen={Boolean(posSalesModalEntry)}
        onClose={() => setPosSalesModalEntry(null)}
        branchId={Number(posSalesModalEntry?.branchId || selectedBranchId || 0)}
        branchName={posSalesModalEntry?.branchName || activeBranch?.name || ''}
        date={posSalesModalEntry?.entryDate || ''}
        paymentFilter={posSalesModalEntry?.paymentMethod || null}
      />
      {confirmDialog}
    </div>
  );
};

export default FinancePage;
