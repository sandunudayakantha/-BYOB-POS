import React, { useEffect, useMemo, useState } from 'react';
import { Modal } from '@/atomic/obj.modal';
import { Badge } from '@/atomic/atm.badge';
import { Button } from '@/atomic/atm.button';
import { apiClient } from '@/app/core/http/api-client';
import { ChevronDownIcon, ChevronUpIcon } from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';

export interface PosDailySalesModalProps {
  isOpen: boolean;
  onClose: () => void;
  branchId: number;
  branchName: string;
  date: string;
  paymentFilter?: string | null;
}

interface PosOrderItemRow {
  id: number;
  product_name: string;
  quantity: number;
  unit_price: number;
  notes?: string;
  modifiers?: Array<{ modifier_name: string; unit_price: number; quantity: number }>;
}

interface PosOrderRow {
  id: number;
  order_number: string;
  table_label?: string;
  status: string;
  subtotal: number;
  discount_amount: number;
  service_charge_percent: number;
  service_charge_amount: number;
  total_amount: number;
  payment_method?: string;
  paid_at?: string;
  items?: PosOrderItemRow[];
}

interface PosSalesSummaryPayload {
  total_orders: number;
  gross_sales: number;
  total_discounts: number;
  net_sales: number;
  cash_sales: number;
  card_sales: number;
  food_sales: number;
  beverage_sales: number;
  orders: PosOrderRow[];
}

const fmtMoney = (val: number) =>
  `Rs. ${Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const PosDailySalesModal: React.FC<PosDailySalesModalProps> = ({
  isOpen,
  onClose,
  branchId,
  branchName,
  date,
  paymentFilter,
}) => {
  const [summary, setSummary] = useState<PosSalesSummaryPayload | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [expandedOrderId, setExpandedOrderId] = useState<number | null>(null);
  const [activeFilter, setActiveFilter] = useState<string>('ALL');

  useEffect(() => {
    if (!isOpen || !branchId || !date) return;
    setActiveFilter(
      paymentFilter === 'CASH' || paymentFilter === 'CARD' ? paymentFilter : 'ALL'
    );
    setExpandedOrderId(null);
    let active = true;
    setIsLoading(true);
    apiClient
      .get('/pos/sales', {
        params: { branchId, dateFrom: date, dateTo: date },
      })
      .then((res: any) => {
        if (!active) return;
        const data = res?.data?.data || res?.data || res;
        setSummary(data);
      })
      .catch(() => {
        if (active) toast.error('Failed to load POS bills for this date');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, branchId, date, paymentFilter]);

  const filteredOrders = useMemo(() => {
    const orders = summary?.orders || [];
    if (activeFilter === 'ALL') return orders;
    return orders.filter((o) => (o.payment_method || '').toUpperCase() === activeFilter);
  }, [summary, activeFilter]);

  const totalServiceCharge = useMemo(
    () => (summary?.orders || []).reduce((acc, o) => acc + Number(o.service_charge_amount || 0), 0),
    [summary]
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`POS Daily Sales — ${date}${branchName ? ` (${branchName})` : ''}`}
      maxWidth="2xl"
    >
      {isLoading ? (
        <div className="py-10 text-center text-sm text-ink-muted">Loading POS bills...</div>
      ) : !summary ? (
        <div className="py-10 text-center text-sm text-ink-muted">No sales data found.</div>
      ) : (
        <div className="space-y-4">
          {/* Summary cards matching Android POS Daily Sales */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-surface-subtle border border-theme">
              <div className="text-ink-muted">Gross Sales</div>
              <div className="font-extrabold text-sm text-ink mt-0.5">
                {fmtMoney(summary.gross_sales)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-surface-subtle border border-theme">
              <div className="text-ink-muted">Discounts</div>
              <div className="font-extrabold text-sm text-ink mt-0.5">
                {fmtMoney(summary.total_discounts)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-surface-subtle border border-theme">
              <div className="text-ink-muted">Service Charge</div>
              <div className="font-extrabold text-sm text-ink mt-0.5">
                {fmtMoney(totalServiceCharge)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-primary-light/40 border border-primary-border">
              <div className="text-primary font-semibold">Total Collected</div>
              <div className="font-extrabold text-sm text-primary mt-0.5">
                {fmtMoney(summary.net_sales)}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              {(['ALL', 'CASH', 'CARD'] as const).map((f) => (
                <Button
                  key={f}
                  type="button"
                  size="sm"
                  variant={activeFilter === f ? 'primary' : 'secondary'}
                  onClick={() => setActiveFilter(f)}
                >
                  {f === 'ALL'
                    ? `All (${summary.orders.length})`
                    : f === 'CASH'
                      ? `Cash (${fmtMoney(summary.cash_sales)})`
                      : `Card (${fmtMoney(summary.card_sales)})`}
                </Button>
              ))}
            </div>
            <span className="text-ink-muted">
              Food: <strong className="text-ink">{fmtMoney(summary.food_sales)}</strong> • Beverages:{' '}
              <strong className="text-ink">{fmtMoney(summary.beverage_sales)}</strong>
            </span>
          </div>

          {/* Orders list with expandable items */}
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {filteredOrders.length === 0 ? (
              <div className="py-6 text-center text-xs text-ink-muted">
                No orders match this filter.
              </div>
            ) : (
              filteredOrders.map((order) => {
                const isExpanded = expandedOrderId === order.id;
                return (
                  <div
                    key={order.id}
                    className="rounded-xl border border-theme bg-surface-subtle overflow-hidden"
                  >
                    <div className="p-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-xs text-primary">
                            {order.order_number}
                          </span>
                          <span className="text-xs font-semibold text-ink">
                            {order.table_label || 'Take-away'}
                          </span>
                        </div>
                        <div className="text-[11px] text-ink-muted mt-0.5 flex flex-wrap gap-2">
                          {order.service_charge_amount > 0 && (
                            <span>
                              SC ({order.service_charge_percent}%): +{fmtMoney(order.service_charge_amount)}
                            </span>
                          )}
                          {order.discount_amount > 0 && (
                            <span className="text-danger">
                              Disc: -{fmtMoney(order.discount_amount)}
                            </span>
                          )}
                          <span>{(order.items || []).length} item(s)</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Badge tone={order.payment_method === 'CARD' ? 'info' : 'success'}>
                          {order.payment_method || 'PAID'}
                        </Badge>
                        <span className="font-extrabold text-xs text-ink w-24 text-right">
                          {fmtMoney(order.total_amount)}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                          title={isExpanded ? 'Hide items' : 'View items'}
                        >
                          {isExpanded ? (
                            <ChevronUpIcon className="w-4 h-4" />
                          ) : (
                            <ChevronDownIcon className="w-4 h-4" />
                          )}
                        </Button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-theme bg-surface px-3 py-2 space-y-1.5 text-xs">
                        {(order.items || []).map((item) => (
                          <div key={item.id} className="flex items-start justify-between gap-2">
                            <div>
                              <span className="font-semibold text-ink">
                                {item.quantity}x {item.product_name}
                              </span>
                              {(item.modifiers || []).length > 0 && (
                                <div className="text-[11px] text-primary pl-3">
                                  {(item.modifiers || [])
                                    .map((m) => `+ ${m.modifier_name}`)
                                    .join(', ')}
                                </div>
                              )}
                              {item.notes && (
                                <div className="text-[11px] text-ink-muted pl-3">
                                  Note: {item.notes}
                                </div>
                              )}
                            </div>
                            <span className="text-ink-secondary font-medium">
                              {fmtMoney(item.quantity * item.unit_price)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </Modal>
  );
};
