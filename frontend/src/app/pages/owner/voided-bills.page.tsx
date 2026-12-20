import React, { useCallback, useEffect, useState } from 'react';
import { useBranch } from '@/contexts/BranchContext';
import { apiClient } from '@/app/core/http/api-client';
import { PageHeader } from '@/atomic/mol.page-header';
import { DataTable, type Column } from '@/atomic/obj.data-table';
import { Badge } from '@/atomic/atm.badge';
import { Button } from '@/atomic/atm.button';
import { ArrowPathIcon, NoSymbolIcon } from '@heroicons/react/24/outline';

interface VoidedOrderRow {
  id: number;
  order_number: string;
  branch_id: number;
  table_label: string;
  customer_name?: string | null;
  payment_method?: string | null;
  total_amount: number;
  business_date?: string | null;
  notes: string;
  created_at: string;
}

export const VoidedBillsPage: React.FC = () => {
  const { activeBranch } = useBranch();
  const branchId = activeBranch ? Number(activeBranch._id || activeBranch.id) : null;

  const [orders, setOrders] = useState<VoidedOrderRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [scope, setScope] = useState<'branch' | 'all'>('branch');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const limit = 20;

  const fetchVoided = useCallback(
    async (targetPage: number) => {
      setLoading(true);
      try {
        const params: Record<string, string | number> = {
          skip: (targetPage - 1) * limit,
          limit,
        };
        if (scope === 'branch' && branchId) {
          params.branchId = branchId;
        }
        const res: any = await apiClient.get('/pos/orders/voided', { params });
        setOrders(Array.isArray(res?.data) ? res.data : []);
        setTotal(Number(res?.pagination?.total || 0));
      } catch {
        setOrders([]);
        setTotal(0);
      } finally {
        setLoading(false);
      }
    },
    [branchId, scope]
  );

  useEffect(() => {
    setPage(1);
  }, [branchId, scope]);

  useEffect(() => {
    fetchVoided(page);
  }, [fetchVoided, page]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  const columns: Column<VoidedOrderRow>[] = [
    {
      key: 'order_number',
      header: 'Order #',
      render: (row) => <span className="font-bold text-ink">{row.order_number}</span>,
    },
    {
      key: 'business_date',
      header: 'Business Date',
      render: (row) => (
        <span className="text-ink-muted text-xs">
          {row.business_date || row.created_at?.slice(0, 10) || '-'}
        </span>
      ),
    },
    {
      key: 'table_label',
      header: 'Table / Customer',
      render: (row) => (
        <div>
          <div className="font-medium text-ink">{row.table_label || 'Take-away'}</div>
          {row.customer_name && (
            <div className="text-xs text-ink-muted">{row.customer_name}</div>
          )}
        </div>
      ),
    },
    {
      key: 'payment_method',
      header: 'Payment',
      render: (row) => (
        <Badge variant="danger">{row.payment_method || 'HELD'}</Badge>
      ),
    },
    {
      key: 'total_amount',
      header: 'Amount',
      render: (row) => (
        <span className="font-semibold text-danger">
          Rs. {Number(row.total_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
        </span>
      ),
    },
    {
      key: 'notes',
      header: 'Void Reason / Audit',
      render: (row) => (
        <span className="text-xs text-ink-muted">{row.notes || 'Voided'}</span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Voided Bills"
        subtitle="Audit log of voided POS orders, reasons, and restored stock."
        icon={<NoSymbolIcon className="w-6 h-6 text-danger" />}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant={scope === 'branch' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setScope('branch')}
            >
              Current Branch
            </Button>
            <Button
              variant={scope === 'all' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setScope('all')}
            >
              All Branches
            </Button>
            <Button variant="secondary" size="sm" onClick={() => fetchVoided(page)} disabled={loading}>
              <ArrowPathIcon className="w-4 h-4 mr-1" />
              Refresh
            </Button>
          </div>
        }
      />

      <DataTable
        data={orders}
        columns={columns}
        keyExtractor={(row) => String(row.id)}
        loading={loading}
        emptyMessage="No voided bills recorded."
      />

      {total > 0 && (
        <div className="flex items-center justify-between text-xs text-ink-muted pt-2">
          <span>
            Showing {(page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total} voided bills
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <span className="px-2 font-medium text-ink">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
