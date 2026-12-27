import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Info,
  Megaphone,
  Store,
} from 'lucide-react';
import type { AppNotificationDTO, Language, SafeUser } from '../types.ts';
import { formatRelativeTime, getCopy } from '../lib/i18n.ts';
import { apiFetch } from '../lib/api.ts';

interface NotificationsViewProps {
  lang: Language;
  user: SafeUser | null;
  onUnreadCountChange: (count: number) => void;
}

export function NotificationsView({
  lang,
  user,
  onUnreadCountChange,
}: NotificationsViewProps) {
  const t = getCopy(lang);
  const [tab, setTab] = useState<'all' | 'request' | 'response' | 'settings'>('all');
  const [items, setItems] = useState<AppNotificationDTO[]>([]);
  const [inAppEnabled, setInAppEnabled] = useState(true);
  const [whatsappEnabled, setWhatsappEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [savedNotice, setSavedNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        notifications: AppNotificationDTO[];
        preferences: { inAppEnabled: boolean; whatsappEnabled: boolean };
      }>('/api/notifications');
      setItems(res.notifications);
      setInAppEnabled(res.preferences.inAppEnabled);
      setWhatsappEnabled(res.preferences.whatsappEnabled);
      onUnreadCountChange(res.notifications.filter((n) => !n.isRead).length);
    } catch {
      // Quiet fallback
    } finally {
      setLoading(false);
    }
  }, [onUnreadCountChange]);

  useEffect(() => {
    load();
  }, [load]);

  const handleMarkRead = async (id: string) => {
    try {
      await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
      setItems((prev) => {
        const next = prev.map((n) => (n.id === id ? { ...n, isRead: true } : n));
        onUnreadCountChange(next.filter((n) => !n.isRead).length);
        return next;
      });
    } catch {
      // Guest read toggle fallback in UI
    }
  };

  const handleSavePrefs = async () => {
    if (!user) return;
    try {
      await apiFetch('/api/notifications/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ inAppEnabled, whatsappEnabled }),
      });
      setSavedNotice(t.notifications.saved);
      setTimeout(() => setSavedNotice(''), 2500);
    } catch {
      // Ignore
    }
  };

  const filtered = items.filter((n) => {
    if (tab === 'all') return true;
    return n.category === tab;
  });

  const renderIcon = (cat: AppNotificationDTO['category']) => {
    if (cat === 'request') {
      return (
        <span className="w-11 h-11 rounded-2xl bg-[#DBEAFE] text-[#1D4ED8] flex items-center justify-center shrink-0">
          <Megaphone className="w-5 h-5" />
        </span>
      );
    }
    if (cat === 'response') {
      return (
        <span className="w-11 h-11 rounded-2xl bg-[#E7F4EC] text-[#0E532F] flex items-center justify-center shrink-0">
          <CheckCircle2 className="w-5 h-5" />
        </span>
      );
    }
    if (cat === 'claim') {
      return (
        <span className="w-11 h-11 rounded-2xl bg-[#FEF3C7] text-[#B45309] flex items-center justify-center shrink-0">
          <Store className="w-5 h-5" />
        </span>
      );
    }
    return (
      <span className="w-11 h-11 rounded-2xl bg-[#EDE9FE] text-[#6D28D9] flex items-center justify-center shrink-0">
        <Info className="w-5 h-5" />
      </span>
    );
  };

  return (
    <div className="max-w-2xl mx-auto pb-24 lg:pb-12 space-y-5">
      <div className="flex items-center gap-2.5">
        <Bell className="w-6 h-6 text-[#0E532F]" />
        <h1 className="font-display text-2xl font-bold text-[#0A3D22]">
          {t.notifications.title}
        </h1>
      </div>

      {/* Filter Tabs (like screenshot 8) */}
      <div className="flex flex-wrap gap-1.5 bg-white p-1.5 rounded-2xl border border-[#E6E0D3]">
        {(
          [
            { id: 'all', label: t.notifications.all },
            { id: 'request', label: t.notifications.request },
            { id: 'response', label: t.notifications.response },
            { id: 'settings', label: t.notifications.settings },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`flex-1 min-h-[40px] px-3 rounded-xl text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
              tab === item.id
                ? 'bg-[#0E532F] text-white'
                : 'text-[#4B5A52] hover:bg-[#F7F5EE]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'settings' ? (
        <div className="rounded-3xl bg-white border border-[#E6E0D3] p-6 space-y-5">
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <span className="text-sm font-semibold text-[#1B2620]">
              {t.notifications.inAppLabel}
            </span>
            <input
              type="checkbox"
              checked={inAppEnabled}
              onChange={(e) => setInAppEnabled(e.target.checked)}
              className="w-5 h-5 accent-[#0E532F]"
            />
          </label>
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <span className="text-sm font-semibold text-[#1B2620]">
              {t.notifications.whatsappLabel}
            </span>
            <input
              type="checkbox"
              checked={whatsappEnabled}
              onChange={(e) => setWhatsappEnabled(e.target.checked)}
              className="w-5 h-5 accent-[#0E532F]"
            />
          </label>
          <p className="text-xs text-[#5A6760] rounded-2xl bg-[#F7F5EE] p-3.5">
            {t.notifications.whatsappNote}
          </p>
          {user && (
            <button
              type="button"
              onClick={handleSavePrefs}
              className="min-h-[46px] px-5 rounded-2xl bg-[#0E532F] text-white font-display font-bold text-sm cursor-pointer"
            >
              {t.common.save}
            </button>
          )}
          {savedNotice && (
            <div className="text-xs font-semibold text-[#0E532F]">{savedNotice}</div>
          )}
        </div>
      ) : loading ? (
        <div className="rounded-3xl bg-white border border-[#E6E0D3] p-8 text-center text-sm text-[#5A6760]">
          {t.common.loading}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl bg-white border border-[#E6E0D3] p-8 text-center text-sm text-[#5A6760]">
          {t.notifications.empty}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => handleMarkRead(n.id)}
              className={`w-full text-left rounded-2xl border p-4 flex items-start gap-3.5 transition-colors cursor-pointer ${
                n.isRead
                  ? 'bg-white border-[#E6E0D3]'
                  : 'bg-[#E7F4EC]/50 border-[#C6E4D1]'
              }`}
            >
              {renderIcon(n.category)}
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="font-display font-bold text-sm text-[#1B2620]">
                  {lang === 'ha' ? n.titleHa : n.titleEn}
                </div>
                <div className="text-xs text-[#4B5A52] leading-relaxed">
                  {lang === 'ha' ? n.bodyHa : n.bodyEn}
                </div>
                <div className="text-[11px] text-[#6B7870] pt-1">
                  {formatRelativeTime(n.createdAt, lang)}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
