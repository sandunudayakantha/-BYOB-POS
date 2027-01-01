import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useBranch } from '@/contexts/BranchContext';
import {
  getSmsBalance,
  getSmsSettings,
  updateSmsSettings,
  listCampaigns,
  listCampaignAudience,
  createCampaign,
  getCampaignDetail,
  sendCampaign,
  type SmsBalanceModel,
  type RestaurantSmsSettingsModel,
  type SmsCampaignModel,
  type SmsCampaignDetailModel,
  type CampaignAudienceCustomer,
} from '@/app/data/http/campaigns/campaigns.api';
import { PageHeader } from '@/atomic/mol.page-header';
import { Tabs } from '@/atomic/mol.tabs';
import { Button } from '@/atomic/atm.button';
import { Input } from '@/atomic/atm.input';
import { Textarea } from '@/atomic/atm.textarea';
import { Badge } from '@/atomic/atm.badge';
import { Card } from '@/atomic/atm.card';
import { DataTable, type Column } from '@/atomic/obj.data-table';
import { Modal } from '@/atomic/obj.modal';
import { useConfirmAction } from '@/atomic/obj.confirm-dialog';
import { PaginationBar } from '@/app/components/shared/pagination-bar.component';
import {
  MegaphoneIcon,
  PlusIcon,
  PaperAirplaneIcon,
  MagnifyingGlassIcon,
  EyeIcon,
  ArrowPathIcon,
  Cog6ToothIcon,
} from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';

const GSM7_EXTENDED = new Set(['^', '{', '}', '\\', '[', '~', ']', '|', '€']);

function normalizeSmsText(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u00A0/g, ' ');
}

function estimateSmsSegments(text: string): {
  length: number;
  segments: number;
  isUnicode: boolean;
  nearLimit: boolean;
} {
  const normalized = normalizeSmsText(text);
  if (normalized.length === 0) {
    return { length: 0, segments: 0, isUnicode: false, nearLimit: false };
  }
  const chars = Array.from(normalized);
  const isUnicode = chars.some(
    (ch) => (ch.codePointAt(0) ?? 0) > 127 && !GSM7_EXTENDED.has(ch)
  );
  if (isUnicode) {
    // Text.lk converts each '\n' to '\r\n' (2 chars); emojis use UTF-16 code units (ch.length)
    const len = chars.reduce((sum, ch) => sum + (ch === '\n' ? 2 : ch.length), 0);
    const segments = len <= 70 ? 1 : Math.ceil(len / 67);
    return { length: len, segments, isUnicode: true, nearLimit: len >= 64 && len <= 70 };
  }
  // GSM-7 extended chars and '\n' (converted to '\r\n' by Text.lk) count as 2 chars each
  const gsmLen = chars.reduce(
    (sum, ch) => sum + (ch === '\n' || GSM7_EXTENDED.has(ch) ? 2 : 1),
    0
  );
  const segments = gsmLen <= 160 ? 1 : Math.ceil(gsmLen / 153);
  return { length: gsmLen, segments, isUnicode: false, nearLimit: gsmLen >= 150 && gsmLen <= 160 };
}

function statusBadgeVariant(status: string): 'success' | 'warning' | 'danger' | 'neutral' {
  switch (status) {
    case 'SENT':
      return 'success';
    case 'PARTIAL':
    case 'SENDING':
      return 'warning';
    case 'FAILED':
      return 'danger';
    default:
      return 'neutral';
  }
}

export const CampaignsPage: React.FC = () => {
  const { activeBranch } = useBranch();
  const branchId = Number(activeBranch?.id || activeBranch?._id || 0);
  const { confirm, confirmDialog } = useConfirmAction();

  const [activeTab, setActiveTab] = useState<'history' | 'create' | 'settings'>('history');
  const [balance, setBalance] = useState<SmsBalanceModel | null>(null);
  const [smsSettings, setSmsSettings] = useState<RestaurantSmsSettingsModel | null>(null);
  const [settingsSenderId, setSettingsSenderId] = useState('');
  const [settingsToken, setSettingsToken] = useState('');
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  // History state
  const [campaigns, setCampaigns] = useState<SmsCampaignModel[]>([]);
  const [campaignsTotal, setCampaignsTotal] = useState(0);
  const [historyPage, setHistoryPage] = useState(1);
  const historyPageSize = 15;
  const [historyLoading, setHistoryLoading] = useState(false);

  // Detail modal
  const [detailCampaign, setDetailCampaign] = useState<SmsCampaignDetailModel | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Create form state
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [audienceMode, setAudienceMode] = useState<'ALL' | 'SELECT'>('ALL');
  const [audience, setAudience] = useState<CampaignAudienceCustomer[]>([]);
  const [audienceTotal, setAudienceTotal] = useState(0);
  const [audienceSearch, setAudienceSearch] = useState('');
  const [audiencePage, setAudiencePage] = useState(1);
  const audiencePageSize = 20;
  const [audienceLoading, setAudienceLoading] = useState(false);
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<number[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  const smsStats = useMemo(() => estimateSmsSegments(message), [message]);
  const estimatedRecipients = audienceMode === 'ALL' ? audienceTotal : selectedCustomerIds.length;
  const estimatedUnits = estimatedRecipients * smsStats.segments;

  const loadBalance = useCallback(async () => {
    try {
      const [b, s] = await Promise.all([getSmsBalance(), getSmsSettings()]);
      setBalance(b);
      setSmsSettings(s);
      setSettingsSenderId(s.sms_sender_id || '');
    } catch {
      // Non-blocking
    }
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSettings(true);
    try {
      const payload: { sms_sender_id: string; sms_api_token?: string } = {
        sms_sender_id: settingsSenderId.trim(),
      };
      if (settingsToken.trim()) {
        payload.sms_api_token = settingsToken.trim();
      }
      const saved = await updateSmsSettings(payload);
      setSmsSettings(saved);
      setSettingsToken('');
      const b = await getSmsBalance();
      setBalance(b);
      toast.success('SMS settings saved');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to save SMS settings');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleClearToken = () => {
    confirm({
      title: 'Remove API Token?',
      message: 'Clear your saved Text.lk API token for this restaurant? Campaigns will pause until reconfigured.',
      confirmLabel: 'Remove',
      variant: 'danger',
      successMessage: 'API token removed.',
      onConfirm: async () => {
        const saved = await updateSmsSettings({
          sms_sender_id: settingsSenderId.trim(),
          clear_api_token: true,
        });
        setSmsSettings(saved);
        setSettingsToken('');
        const b = await getSmsBalance();
        setBalance(b);
      },
    });
  };

  const loadHistory = useCallback(async () => {
    if (!branchId) return;
    setHistoryLoading(true);
    try {
      const res = await listCampaigns({
        branchId,
        skip: (historyPage - 1) * historyPageSize,
        limit: historyPageSize,
      });
      setCampaigns(res.items);
      setCampaignsTotal(res.total);
    } catch {
      toast.error('Failed to load campaigns');
    } finally {
      setHistoryLoading(false);
    }
  }, [branchId, historyPage]);

  const loadAudience = useCallback(async () => {
    if (!branchId) return;
    setAudienceLoading(true);
    try {
      const res = await listCampaignAudience({
        branchId,
        search: audienceSearch,
        skip: (audiencePage - 1) * audiencePageSize,
        limit: audiencePageSize,
      });
      setAudience(res.items);
      setAudienceTotal(res.total);
    } catch {
      toast.error('Failed to load opted-in customers');
    } finally {
      setAudienceLoading(false);
    }
  }, [branchId, audienceSearch, audiencePage]);

  useEffect(() => {
    loadBalance();
  }, [loadBalance]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    if (activeTab === 'create') {
      loadAudience();
    }
  }, [activeTab, loadAudience]);

  const toggleCustomer = (id: number) => {
    setSelectedCustomerIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleAllVisible = () => {
    const visibleIds = audience.map((c) => c.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedCustomerIds.includes(id));
    if (allSelected) {
      setSelectedCustomerIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedCustomerIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const resetForm = () => {
    setName('');
    setMessage('');
    setAudienceMode('ALL');
    setSelectedCustomerIds([]);
    setAudienceSearch('');
    setAudiencePage(1);
  };

  const handleSubmit = async (sendNow: boolean) => {
    if (!branchId) {
      toast.error('Select a branch first');
      return;
    }
    if (!name.trim() || !message.trim()) {
      toast.error('Campaign name and message are required');
      return;
    }
    if (audienceMode === 'SELECT' && selectedCustomerIds.length === 0) {
      toast.error('Select at least one customer');
      return;
    }
    if (estimatedRecipients === 0) {
      toast.error('No opted-in customers available in this branch');
      return;
    }

    const doSubmit = async () => {
      setIsSaving(true);
      try {
        const res = await createCampaign({
          branch_id: branchId,
          name: name.trim(),
          message: normalizeSmsText(message).trim(),
          send_to_all_opted_in: audienceMode === 'ALL',
          customer_ids: audienceMode === 'SELECT' ? selectedCustomerIds : [],
          send_now: sendNow,
        });
        toast.success(
          sendNow
            ? `Campaign "${res.name}" processed (${res.sent_count} sent, ${res.failed_count} failed)`
            : 'Campaign saved as draft'
        );
        resetForm();
        setActiveTab('history');
        await Promise.all([loadHistory(), loadBalance()]);
      } catch (err: any) {
        toast.error(err?.response?.data?.message || 'Failed to save campaign');
      } finally {
        setIsSaving(false);
      }
    };

    if (sendNow) {
      confirm({
        title: 'Send SMS Campaign?',
        message: `Send "${name.trim()}" to ${estimatedRecipients} customer(s) (~${estimatedUnits} SMS unit(s) via Text.lk)?`,
        confirmLabel: 'Send Now',
        loadingLabel: 'Sending...',
        variant: 'primary',
        successMessage: 'Campaign dispatched.',
        errorMessage: 'Failed to send campaign.',
        onConfirm: doSubmit,
      });
    } else {
      await doSubmit();
    }
  };

  const handleViewDetail = async (id: number) => {
    setDetailLoading(true);
    try {
      const detail = await getCampaignDetail(id);
      setDetailCampaign(detail);
    } catch {
      toast.error('Failed to load campaign details');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleRetrySend = (c: SmsCampaignModel) => {
    confirm({
      title: c.status === 'DRAFT' ? 'Send Draft Campaign?' : 'Retry Failed Recipients?',
      message: `Send pending/failed SMS for "${c.name}" now?`,
      confirmLabel: c.status === 'DRAFT' ? 'Send' : 'Retry',
      loadingLabel: 'Sending...',
      variant: 'primary',
      successMessage: 'Campaign dispatch finished.',
      errorMessage: 'Failed to send campaign.',
      onConfirm: async () => {
        const res = await sendCampaign(c.id);
        setDetailCampaign(res);
        await Promise.all([loadHistory(), loadBalance()]);
      },
    });
  };

  const columns: Column<SmsCampaignModel>[] = useMemo(
    () => [
      {
        key: 'name',
        header: 'Campaign',
        render: (row) => (
          <div>
            <div className="font-bold text-ink">{row.name}</div>
            <div className="text-xs text-ink-muted line-clamp-1 max-w-md">{row.message}</div>
          </div>
        ),
      },
      {
        key: 'recipients',
        header: 'Recipients',
        align: 'right',
        render: (row) => <span className="font-semibold text-ink">{row.recipient_count}</span>,
      },
      {
        key: 'delivery',
        header: 'Sent / Failed',
        align: 'center',
        render: (row) => (
          <span className="text-xs font-bold">
            <span className="text-success">{row.sent_count}</span>
            <span className="text-ink-muted mx-1">/</span>
            <span className={row.failed_count > 0 ? 'text-danger' : 'text-ink-muted'}>
              {row.failed_count}
            </span>
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        align: 'center',
        render: (row) => <Badge variant={statusBadgeVariant(row.status)}>{row.status}</Badge>,
      },
      {
        key: 'created_at',
        header: 'Created',
        render: (row) => (
          <span className="text-xs text-ink-muted">
            {new Date(row.created_at).toLocaleString()}
          </span>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        render: (row) => (
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => handleViewDetail(row.id)}
              className="border border-theme text-xs"
            >
              <EyeIcon className="w-3.5 h-3.5" />
              <span>View</span>
            </Button>
            {(row.status === 'DRAFT' || row.status === 'FAILED' || row.status === 'PARTIAL') && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => handleRetrySend(row)}
                className="text-xs"
              >
                <ArrowPathIcon className="w-3.5 h-3.5" />
                <span>{row.status === 'DRAFT' ? 'Send' : 'Retry'}</span>
              </Button>
            )}
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campaigns & Promos"
        badge={activeBranch?.name}
        subtitle="Send promotional SMS to opted-in customers in the active branch via Text.lk."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <div className="px-3.5 py-2 rounded-xl bg-surface border border-theme text-xs flex items-center gap-2">
              <span className="text-ink-muted font-semibold">SMS Balance:</span>
              <span className="font-extrabold text-primary">
                {balance?.configured
                  ? balance.remaining_units ?? '—'
                  : 'Not Configured'}
              </span>
              {balance?.sender_id && (
                <Badge variant="neutral" size="sm">
                  {balance.sender_id}
                </Badge>
              )}
            </div>
            <Tabs
              activeKey={activeTab}
              onChange={(key) => setActiveTab(key as 'history' | 'create' | 'settings')}
              items={[
                { key: 'history', label: 'History', count: campaignsTotal || undefined, icon: MegaphoneIcon },
                { key: 'create', label: 'New Campaign', icon: PlusIcon },
                { key: 'settings', label: 'SMS Settings', icon: Cog6ToothIcon },
              ]}
            />
          </div>
        }
      />

      {activeTab === 'settings' ? (
        <Card className="max-w-xl p-6 border border-theme bg-surface space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-ink">Text.lk SMS Gateway Settings</h3>
              <p className="text-xs text-ink-muted mt-0.5">
                Configure your restaurant&apos;s own approved Sender ID and Text.lk API token. Your token is encrypted at rest and never exposed.
              </p>
            </div>
            <Badge
              variant={
                smsSettings?.mode === 'tenant'
                  ? 'success'
                  : smsSettings?.mode === 'platform_managed'
                    ? 'primary'
                    : smsSettings?.mode === 'platform_fallback'
                      ? 'warning'
                      : 'danger'
              }
            >
              {smsSettings?.mode === 'tenant'
                ? 'Own Account'
                : smsSettings?.mode === 'platform_managed'
                  ? 'Platform Managed'
                  : smsSettings?.mode === 'platform_fallback'
                    ? 'Platform Fallback'
                    : 'Not Configured'}
            </Badge>
          </div>

          {smsSettings?.sms_mode === 'PLATFORM' ? (
            <div className="p-4 rounded-xl bg-surface-subtle border border-theme space-y-2.5 text-sm">
              <div className="text-ink-muted text-xs">
                Your SMS gateway is managed by the platform administrator. Contact support to change your Sender ID or refill SMS credits.
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-ink-muted text-xs font-semibold">Assigned Sender ID</span>
                <Badge variant="neutral">{smsSettings.sms_sender_id || 'Pending'}</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-muted text-xs font-semibold">Remaining SMS Quota</span>
                <span className="text-lg font-extrabold text-primary">
                  {smsSettings.platform_sms_quota} units
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-muted text-xs font-semibold">Total Used</span>
                <span className="font-bold text-ink text-xs">{smsSettings.platform_sms_used} units</span>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <Input
                label="Approved Sender ID (max 11 chars)"
                placeholder="e.g. PalaceBistro"
                value={settingsSenderId}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSettingsSenderId(e.target.value)}
              />
              <div className="space-y-1.5">
                <Input
                  label="Text.lk API Token"
                  type="password"
                  placeholder={
                    smsSettings?.has_api_token
                      ? `Saved (${smsSettings.masked_api_token}) — leave blank to keep`
                      : 'Paste your Text.lk v3 Bearer token'
                  }
                  value={settingsToken}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSettingsToken(e.target.value)}
                />
                {smsSettings?.has_api_token && (
                  <div className="flex items-center justify-between text-xs text-ink-muted">
                    <span>Stored token: {smsSettings.masked_api_token}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleClearToken}
                      className="text-danger text-xs h-6 px-2"
                    >
                      Remove Token
                    </Button>
                  </div>
                )}
              </div>

              {balance?.error && (
                <div className="text-xs text-danger bg-danger-bg/30 border border-danger-border rounded-xl px-3 py-2">
                  {balance.error}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button type="submit" variant="primary" isLoading={isSavingSettings}>
                  Save & Check Balance
                </Button>
              </div>
            </form>
          )}
        </Card>
      ) : activeTab === 'history' ? (
        <div className="space-y-4">
          <DataTable
            columns={columns}
            data={campaigns}
            keyExtractor={(row) => String(row.id)}
            isLoading={historyLoading}
            emptyMessage="No SMS campaigns created for this branch yet."
          />
          <PaginationBar
            page={historyPage}
            pageSize={historyPageSize}
            total={campaignsTotal}
            onPageChange={setHistoryPage}
            itemLabel="campaigns"
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Campaign Details & Message */}
          <Card className="lg:col-span-5 p-5 border border-theme bg-surface space-y-4">
            <h3 className="text-base font-extrabold text-ink">1. Campaign Message</h3>
            <Input
              label="Campaign Name"
              placeholder="e.g. Weekend Kottu 15% Off"
              value={name}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
            />
            <div className="space-y-1.5">
              <Textarea
                label="SMS Message"
                rows={5}
                value={message}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setMessage(e.target.value)}
                placeholder="Write your promo message here..."
              />
              <div className="flex items-center justify-between text-xs text-ink-muted">
                <span>
                  {smsStats.length} chars ({smsStats.isUnicode ? 'Unicode 70/SMS' : 'Plain 160/SMS'})
                </span>
                <span className="font-bold text-primary">
                  {smsStats.segments} SMS / customer
                </span>
              </div>
              {smsStats.nearLimit && (
                <div className="text-[11px] font-semibold text-warning bg-warning-bg/40 border border-warning-border rounded-lg px-2.5 py-1.5">
                  Close to 1-SMS limit — carrier may bill as 2 SMS. Shorten slightly to be safe.
                </div>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-surface-subtle border border-theme space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-ink-muted">Selected Recipients</span>
                <span className="font-bold text-ink">{estimatedRecipients}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Estimated SMS Units</span>
                <span className="font-extrabold text-primary">{estimatedUnits}</span>
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <Button
                type="button"
                variant="secondary"
                className="flex-1"
                disabled={isSaving}
                onClick={() => handleSubmit(false)}
              >
                Save Draft
              </Button>
              <Button
                type="button"
                variant="primary"
                className="flex-1 inline-flex items-center justify-center gap-1.5"
                isLoading={isSaving}
                onClick={() => handleSubmit(true)}
              >
                <PaperAirplaneIcon className="w-4 h-4" />
                <span>Send Campaign</span>
              </Button>
            </div>
          </Card>

          {/* Right: Audience Selection */}
          <Card className="lg:col-span-7 p-5 border border-theme bg-surface space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-ink">2. Select Customers</h3>
                <p className="text-xs text-ink-muted">
                  Only active, SMS opted-in customers from {activeBranch?.name || 'this branch'} are shown.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  rounded="full"
                  variant={audienceMode === 'ALL' ? 'primary' : 'ghost'}
                  onClick={() => setAudienceMode('ALL')}
                >
                  All Opted-In ({audienceTotal})
                </Button>
                <Button
                  type="button"
                  size="sm"
                  rounded="full"
                  variant={audienceMode === 'SELECT' ? 'primary' : 'ghost'}
                  onClick={() => setAudienceMode('SELECT')}
                >
                  Pick Customers ({selectedCustomerIds.length})
                </Button>
              </div>
            </div>

            {audienceMode === 'ALL' ? (
              <div className="p-8 text-center rounded-xl border border-dashed border-theme bg-surface-subtle text-sm text-ink-muted">
                This campaign will be sent to all <strong className="text-ink">{audienceTotal}</strong> opted-in customers in{' '}
                <strong className="text-ink">{activeBranch?.name}</strong> (duplicate phone numbers are automatically removed).
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <MagnifyingGlassIcon className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
                    <Input
                      type="text"
                      value={audienceSearch}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                        setAudienceSearch(e.target.value);
                        setAudiencePage(1);
                      }}
                      placeholder="Search customer name or phone..."
                      className="pl-9 py-2 text-xs"
                    />
                  </div>
                  <Button type="button" variant="secondary" size="sm" onClick={toggleAllVisible}>
                    Toggle Page
                  </Button>
                </div>

                {audienceLoading ? (
                  <div className="py-8 text-center text-xs text-ink-muted">Loading customers...</div>
                ) : audience.length === 0 ? (
                  <div className="py-8 text-center text-xs text-ink-muted">
                    No opted-in customers found.
                  </div>
                ) : (
                  <div className="divide-y divide-theme border border-theme rounded-xl max-h-80 overflow-y-auto">
                    {audience.map((cust) => {
                      const checked = selectedCustomerIds.includes(cust.id);
                      return (
                        <Button
                          key={cust.id}
                          type="button"
                          variant="ghost"
                          onClick={() => toggleCustomer(cust.id)}
                          className={`w-full flex items-center justify-between px-3.5 py-2.5 text-left rounded-none ${
                            checked ? 'bg-primary/5' : 'hover:bg-surface-hover'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-4 h-4 rounded border flex items-center justify-center text-xs shrink-0 ${
                                checked
                                  ? 'bg-primary border-primary text-primary-contrast'
                                  : 'border-theme bg-surface'
                              }`}
                            >
                              {checked ? '✓' : ''}
                            </span>
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-ink truncate">{cust.name}</div>
                              <div className="text-xs text-ink-muted">{cust.normalized_phone || cust.phone}</div>
                            </div>
                          </div>
                          <Badge variant="success" size="sm">Opted-in</Badge>
                        </Button>
                      );
                    })}
                  </div>
                )}

                <PaginationBar
                  page={audiencePage}
                  pageSize={audiencePageSize}
                  total={audienceTotal}
                  onPageChange={setAudiencePage}
                  itemLabel="customers"
                />
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Campaign Detail Modal */}
      <Modal
        isOpen={Boolean(detailCampaign) || detailLoading}
        onClose={() => setDetailCampaign(null)}
        title={detailCampaign ? detailCampaign.name : 'Loading...'}
        maxWidth="max-w-2xl"
      >
        {detailCampaign && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-surface-subtle border border-theme text-sm text-ink">
              {detailCampaign.message}
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <Badge variant={statusBadgeVariant(detailCampaign.status)}>{detailCampaign.status}</Badge>
              <Badge variant="neutral">Recipients: {detailCampaign.recipient_count}</Badge>
              <Badge variant="success">Sent: {detailCampaign.sent_count}</Badge>
              <Badge variant={detailCampaign.failed_count > 0 ? 'danger' : 'neutral'}>
                Failed: {detailCampaign.failed_count}
              </Badge>
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-theme border border-theme rounded-xl">
              {detailCampaign.recipients.map((r) => (
                <div key={r.id} className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold text-ink">{r.customer_name}</div>
                    <div className="text-ink-muted">{r.phone}</div>
                    {r.error_message && <div className="text-danger">{r.error_message}</div>}
                  </div>
                  <Badge variant={statusBadgeVariant(r.status)} size="sm">
                    {r.status}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      {confirmDialog}
    </div>
  );
};

export default CampaignsPage;
