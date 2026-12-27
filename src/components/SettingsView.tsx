import { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  ChevronRight,
  Globe,
  Shield,
  Store,
  User,
} from 'lucide-react';
import type { Language, SafeUser } from '../types.ts';
import { getCopy } from '../lib/i18n.ts';
import { apiFetch } from '../lib/api.ts';

interface SettingsViewProps {
  lang: Language;
  user: SafeUser | null;
  unreadCount: number;
  onSetLanguage: (next: Language) => void;
  onOpenNotifications: () => void;
  onOpenAccount: () => void;
  onOpenSeller: () => void;
  onOpenAdmin: () => void;
}

export function SettingsView({
  lang,
  user,
  unreadCount,
  onSetLanguage,
  onOpenNotifications,
  onOpenAccount,
  onOpenSeller,
  onOpenAdmin,
}: SettingsViewProps) {
  const t = getCopy(lang);
  const [inAppEnabled, setInAppEnabled] = useState(true);
  const [whatsappEnabled, setWhatsappEnabled] = useState(true);
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    if (!user) return;
    apiFetch<{ preferences: { inAppEnabled: boolean; whatsappEnabled: boolean } }>('/api/notifications')
      .then((res) => {
        setInAppEnabled(res.preferences.inAppEnabled);
        setWhatsappEnabled(res.preferences.whatsappEnabled);
      })
      .catch(() => {});
  }, [user]);

  const handleSavePrefs = async (nextInApp: boolean, nextWa: boolean) => {
    setInAppEnabled(nextInApp);
    setWhatsappEnabled(nextWa);
    if (!user) {
      setSavedNotice(t.settings.saved);
      setTimeout(() => setSavedNotice(''), 2000);
      return;
    }
    try {
      await apiFetch('/api/notifications/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ inAppEnabled: nextInApp, whatsappEnabled: nextWa }),
      });
      setSavedNotice(t.settings.saved);
      setTimeout(() => setSavedNotice(''), 2000);
    } catch {
      // Quiet fallback
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5 pb-24 lg:pb-12">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0A3D22]">
          {t.settings.title}
        </h1>
        <p className="text-sm text-[#5A6760] mt-0.5">{t.settings.subtitle}</p>
      </div>

      {/* Prominent Language Switcher (Hausa default <-> English) */}
      <section className="rounded-3xl bg-white border border-[#E6E0D3] p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <span className="w-11 h-11 rounded-2xl bg-[#E7F4EC] text-[#0E532F] flex items-center justify-center shrink-0">
            <Globe className="w-5 h-5" />
          </span>
          <div>
            <h2 className="font-display text-base font-bold text-[#1B2620]">
              {t.settings.languageTitle}
            </h2>
            <p className="text-xs text-[#5A6760] mt-0.5">{t.settings.languageHint}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onSetLanguage('ha')}
            className={`min-h-[68px] p-4 rounded-2xl border text-left flex items-center justify-between gap-3 cursor-pointer transition-colors ${
              lang === 'ha'
                ? 'bg-[#E7F4EC] border-[#0E532F] ring-1 ring-[#0E532F]'
                : 'bg-[#F7F5EE] border-[#E2DDD0] hover:border-[#0E532F]/50'
            }`}
          >
            <div>
              <div className="font-display font-bold text-base text-[#0A3D22]">Hausa</div>
              <div className="text-xs text-[#4B5A52]">{t.settings.hausaDesc}</div>
            </div>
            {lang === 'ha' && <CheckCircle2 className="w-6 h-6 text-[#0E532F] shrink-0" />}
          </button>

          <button
            type="button"
            onClick={() => onSetLanguage('en')}
            className={`min-h-[68px] p-4 rounded-2xl border text-left flex items-center justify-between gap-3 cursor-pointer transition-colors ${
              lang === 'en'
                ? 'bg-[#E7F4EC] border-[#0E532F] ring-1 ring-[#0E532F]'
                : 'bg-[#F7F5EE] border-[#E2DDD0] hover:border-[#0E532F]/50'
            }`}
          >
            <div>
              <div className="font-display font-bold text-base text-[#0A3D22]">English</div>
              <div className="text-xs text-[#4B5A52]">{t.settings.englishDesc}</div>
            </div>
            {lang === 'en' && <CheckCircle2 className="w-6 h-6 text-[#0E532F] shrink-0" />}
          </button>
        </div>
      </section>

      {/* Notification Preferences */}
      <section className="rounded-3xl bg-white border border-[#E6E0D3] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5 text-[#0E532F]" />
            <h2 className="font-display text-base font-bold text-[#1B2620]">
              {t.settings.notificationsTitle}
            </h2>
          </div>
          {savedNotice && (
            <span className="text-xs font-bold text-[#0E532F]">{savedNotice}</span>
          )}
        </div>

        <label className="min-h-[48px] flex items-center justify-between gap-4 cursor-pointer">
          <span className="text-sm font-medium text-[#1B2620]">
            {t.notifications.inAppLabel}
          </span>
          <input
            type="checkbox"
            checked={inAppEnabled}
            onChange={(e) => handleSavePrefs(e.target.checked, whatsappEnabled)}
            className="w-5 h-5 accent-[#0E532F]"
          />
        </label>

        <label className="min-h-[48px] flex items-center justify-between gap-4 cursor-pointer border-t border-[#EFECE4] pt-2">
          <span className="text-sm font-medium text-[#1B2620]">
            {t.notifications.whatsappLabel}
          </span>
          <input
            type="checkbox"
            checked={whatsappEnabled}
            onChange={(e) => handleSavePrefs(inAppEnabled, e.target.checked)}
            className="w-5 h-5 accent-[#0E532F]"
          />
        </label>

        <button
          type="button"
          onClick={onOpenNotifications}
          className="w-full min-h-[46px] px-4 rounded-2xl bg-[#F7F5EE] hover:bg-[#EAE5D8] border border-[#E2DDD0] text-sm font-semibold text-[#0A3D22] flex items-center justify-between cursor-pointer"
        >
          <span>
            {t.settings.openNotifications}
            {unreadCount > 0 ? ` (${unreadCount})` : ''}
          </span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </section>

      {/* Account, Seller & Admin Links */}
      <section className="rounded-3xl bg-white border border-[#E6E0D3] overflow-hidden divide-y divide-[#EFECE4]">
        <div className="p-5">
          <h2 className="font-display text-base font-bold text-[#1B2620]">
            {t.settings.accountTitle}
          </h2>
          <p className="text-xs text-[#5A6760] mt-0.5">
            {user ? `${t.account.signedInAs}: ${user.fullName} (${user.phone})` : t.settings.accountHint}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenAccount}
          className="w-full min-h-[56px] px-5 flex items-center justify-between gap-3 hover:bg-[#F7F5EE] text-left cursor-pointer"
        >
          <span className="flex items-center gap-3 text-sm font-semibold text-[#1B2620]">
            <User className="w-5 h-5 text-[#0E532F]" />
            <span>{user ? t.settings.manageAccount : `${t.account.signIn} / ${t.account.register}`}</span>
          </span>
          <ChevronRight className="w-4 h-4 text-[#5A6760]" />
        </button>

        <button
          type="button"
          onClick={onOpenSeller}
          className="w-full min-h-[56px] px-5 flex items-center justify-between gap-3 hover:bg-[#F7F5EE] text-left cursor-pointer"
        >
          <span className="flex items-center gap-3 text-sm font-semibold text-[#1B2620]">
            <Store className="w-5 h-5 text-[#0E532F]" />
            <span>{t.settings.sellerWorkspace}</span>
          </span>
          <ChevronRight className="w-4 h-4 text-[#5A6760]" />
        </button>

        <button
          type="button"
          onClick={onOpenAdmin}
          className="w-full min-h-[56px] px-5 flex items-center justify-between gap-3 hover:bg-[#F7F5EE] text-left cursor-pointer"
        >
          <span className="flex items-center gap-3 text-sm font-semibold text-[#1B2620]">
            <Shield className="w-5 h-5 text-[#0E532F]" />
            <span>{t.settings.adminConsole}</span>
          </span>
          <ChevronRight className="w-4 h-4 text-[#5A6760]" />
        </button>
      </section>
    </div>
  );
}
