import React, { useEffect, useState } from 'react';
import {
  adminGetSmsSettings,
  adminUpdateSmsSettings,
  adminRefillSmsQuota,
  type RestaurantSmsSettingsModel,
} from '@/app/data/http/campaigns/campaigns.api';
import { Modal } from '@/atomic/obj.modal';
import { Input } from '@/atomic/atm.input';
import { Button } from '@/atomic/atm.button';
import { Badge } from '@/atomic/atm.badge';
import toast from 'react-hot-toast';

export interface AdminSmsSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  restaurantId: number | null;
  restaurantName: string;
}

export const AdminSmsSettingsModal: React.FC<AdminSmsSettingsModalProps> = ({
  isOpen,
  onClose,
  restaurantId,
  restaurantName,
}) => {
  const [settings, setSettings] = useState<RestaurantSmsSettingsModel | null>(null);
  const [smsMode, setSmsMode] = useState<'TENANT' | 'PLATFORM'>('TENANT');
  const [senderId, setSenderId] = useState('');
  const [allowFallback, setAllowFallback] = useState(false);
  const [refillUnits, setRefillUnits] = useState('500');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isRefilling, setIsRefilling] = useState(false);

  useEffect(() => {
    if (!isOpen || !restaurantId) return;
    let active = true;
    setIsLoading(true);
    adminGetSmsSettings(restaurantId)
      .then((data) => {
        if (!active) return;
        setSettings(data);
        setSmsMode(data.sms_mode === 'PLATFORM' ? 'PLATFORM' : 'TENANT');
        setSenderId(data.sms_sender_id || '');
        setAllowFallback(Boolean(data.allow_platform_sms_fallback));
      })
      .catch(() => {
        if (active) toast.error('Failed to load restaurant SMS settings');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, restaurantId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurantId) return;
    setIsSaving(true);
    try {
      const updated = await adminUpdateSmsSettings(restaurantId, {
        sms_mode: smsMode,
        sms_sender_id: senderId.trim(),
        allow_platform_sms_fallback: allowFallback,
      });
      setSettings(updated);
      toast.success('SMS gateway settings updated');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to save SMS settings');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRefill = async () => {
    if (!restaurantId) return;
    const units = Number(refillUnits);
    if (!units || units <= 0) {
      toast.error('Enter a valid number of SMS units');
      return;
    }
    setIsRefilling(true);
    try {
      const updated = await adminRefillSmsQuota(restaurantId, units);
      setSettings(updated);
      toast.success(`Refilled +${units} SMS units`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to refill SMS quota');
    } finally {
      setIsRefilling(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`SMS Gateway: ${restaurantName}`}>
      {isLoading ? (
        <div className="py-8 text-center text-sm text-ink-muted">Loading SMS settings...</div>
      ) : (
        <div className="space-y-5">
          <form onSubmit={handleSave} className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                Current Mode
              </span>
              <Badge
                variant={
                  settings?.mode === 'platform_managed'
                    ? 'primary'
                    : settings?.mode === 'tenant'
                      ? 'success'
                      : 'warning'
                }
              >
                {settings?.mode === 'platform_managed'
                  ? 'Platform Managed'
                  : settings?.mode === 'tenant'
                    ? 'Own Account'
                    : 'Not Configured'}
              </Badge>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-bold uppercase tracking-wider text-ink-muted">
                SMS Billing Mode
              </span>
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-subtle border border-theme">
                <Button
                  type="button"
                  size="sm"
                  variant={smsMode === 'TENANT' ? 'primary' : 'ghost'}
                  className="w-full justify-center"
                  onClick={() => setSmsMode('TENANT')}
                >
                  Tenant Own Account
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={smsMode === 'PLATFORM' ? 'primary' : 'ghost'}
                  className="w-full justify-center"
                  onClick={() => setSmsMode('PLATFORM')}
                >
                  Platform Managed
                </Button>
              </div>
              <p className="text-xs text-ink-muted">
                {smsMode === 'TENANT'
                  ? 'Restaurant uses their own Text.lk API token and Sender ID.'
                  : 'Restaurant sends via the platform master Text.lk account using the Sender ID and quota below.'}
              </p>
            </div>

            <Input
              label="Approved Sender ID (max 11 chars)"
              placeholder="e.g. PalaceBistro"
              value={senderId}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSenderId(e.target.value)}
            />

            {smsMode === 'TENANT' && settings?.has_api_token && (
              <div className="text-xs text-ink-muted bg-surface-subtle border border-theme rounded-xl px-3 py-2">
                Tenant has saved their own API token: <strong>{settings.masked_api_token}</strong>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button type="submit" variant="primary" isLoading={isSaving}>
                Save Mode & Sender ID
              </Button>
            </div>
          </form>

          {smsMode === 'PLATFORM' && (
            <div className="p-4 rounded-xl bg-surface-subtle border border-theme space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-ink-muted font-semibold">Remaining SMS Quota</span>
                <span className="text-lg font-extrabold text-primary">
                  {settings?.platform_sms_quota ?? 0} units
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-ink-muted">Total Used (Lifetime)</span>
                <span className="font-bold text-ink">{settings?.platform_sms_used ?? 0} units</span>
              </div>
              <div className="flex items-end gap-2 pt-1">
                <div className="flex-1">
                  <Input
                    label="Refill Units"
                    type="number"
                    min="1"
                    value={refillUnits}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setRefillUnits(e.target.value)}
                  />
                </div>
                <Button
                  type="button"
                  variant="primary"
                  isLoading={isRefilling}
                  onClick={handleRefill}
                >
                  + Refill
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
};
