import { useEffect, useState } from 'react';
import {
  Globe,
  LogOut,
  Shield,
  Store,
  User,
} from 'lucide-react';
import type { BootstrapData, Language, SafeUser } from '../types.ts';
import { getCopy } from '../lib/i18n.ts';
import { ApiError, apiFetch } from '../lib/api.ts';

interface AccountViewProps {
  data: BootstrapData;
  lang: Language;
  user: SafeUser | null;
  onAuthSuccess: (token: string, user: SafeUser) => void;
  onLogout: () => void;
  onToggleLanguage: () => void;
  onOpenSeller: () => void;
  onOpenAdmin: () => void;
}

export function AccountView({
  data,
  lang,
  user,
  onAuthSuccess,
  onLogout,
  onToggleLanguage,
  onOpenSeller,
  onOpenAdmin,
}: AccountViewProps) {
  const t = getCopy(lang);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'seller' | 'contributor'>('seller');
  const [shopName, setShopName] = useState('');
  const [sectionId, setSectionId] = useState(data.sections[0]?.id || '');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [activity, setActivity] = useState<{
    claims: Array<{ id: string; shopName: string; status: string; createdAt: string }>;
    contributions: Array<{ id: string; shopName: string; createdAt: string }>;
  } | null>(null);

  useEffect(() => {
    if (!user) {
      setActivity(null);
      return;
    }
    apiFetch<{
      claims: Array<{ id: string; shopName: string; status: string; createdAt: string }>;
      contributions: Array<{ id: string; shopName: string; createdAt: string }>;
    }>('/api/my/activity')
      .then(setActivity)
      .catch(() => {});
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      if (authMode === 'login') {
        const res = await apiFetch<{ token: string; user: SafeUser }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ phone: phone.trim(), password }),
        });
        onAuthSuccess(res.token, res.user);
      } else {
        const res = await apiFetch<{ token: string; user: SafeUser }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            fullName: fullName.trim(),
            phone: phone.trim(),
            password,
            role,
            language: lang,
            shopName: role === 'seller' && shopName.trim() ? shopName.trim() : undefined,
            sectionId: role === 'seller' ? sectionId : undefined,
          }),
        });
        onAuthSuccess(res.token, res.user);
      }
      setPassword('');
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(lang === 'ha' ? err.messageHa || err.message : err.messageEn || err.message);
      } else {
        setErrorMsg(t.common.offlineHint);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto pb-24 lg:pb-12 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-[#0A3D22]">{t.account.title}</h1>
        <button
          type="button"
          onClick={onToggleLanguage}
          className="min-h-[42px] px-4 rounded-2xl bg-white border border-[#E6E0D3] text-xs font-bold text-[#0E532F] flex items-center gap-1.5 cursor-pointer"
        >
          <Globe className="w-4 h-4" />
          <span>{lang === 'ha' ? 'Hausa → English' : 'English → Hausa'}</span>
        </button>
      </div>

      {user ? (
        <div className="space-y-4">
          <div className="rounded-3xl bg-white border border-[#E6E0D3] p-6 space-y-4">
            <div className="flex items-center gap-4">
              <span className="w-14 h-14 rounded-2xl bg-[#E7F4EC] text-[#0E532F] flex items-center justify-center shrink-0">
                <User className="w-7 h-7" />
              </span>
              <div className="min-w-0">
                <div className="text-xs text-[#5A6760]">{t.account.signedInAs}</div>
                <div className="font-display text-lg font-bold text-[#1B2620] truncate">
                  {user.fullName}
                </div>
                <div className="text-xs text-[#0E532F] font-semibold tabular-nums">
                  {user.phone} · {user.roles.join(', ')}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={onOpenSeller}
                className="min-h-[46px] px-4 rounded-2xl bg-[#0E532F] text-white font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Store className="w-4 h-4" />
                <span>{t.nav.seller}</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="min-h-[46px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-[#1B2620] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>{t.account.logout}</span>
              </button>
            </div>
          </div>

          {activity && (
            <div className="rounded-3xl bg-white border border-[#E6E0D3] p-5 space-y-4">
              <div>
                <h2 className="font-display text-sm font-bold text-[#0A3D22]">
                  {t.account.myClaims}
                </h2>
                {activity.claims.length === 0 ? (
                  <p className="text-xs text-[#6B7870] mt-1">{t.account.noActivity}</p>
                ) : (
                  <div className="mt-2 space-y-2">
                    {activity.claims.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-xl bg-[#F7F5EE] px-3.5 py-2.5 flex items-center justify-between text-xs"
                      >
                        <span className="font-semibold text-[#1B2620]">{c.shopName}</span>
                        <span className="font-semibold text-[#0E532F]">{c.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border-t border-[#EFECE4] pt-3">
                <h2 className="font-display text-sm font-bold text-[#0A3D22]">
                  {t.account.myContributions}
                </h2>
                {activity.contributions.length === 0 ? (
                  <p className="text-xs text-[#6B7870] mt-1">{t.account.noActivity}</p>
                ) : (
                  <div className="mt-2 space-y-2">
                    {activity.contributions.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-xl bg-[#F7F5EE] px-3.5 py-2.5 flex items-center justify-between text-xs"
                      >
                        <span className="font-semibold text-[#1B2620]">{c.shopName}</span>
                        <span className="text-[#5A6760]">{t.directory.unclaimedLabel}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="rounded-3xl bg-white border border-[#E6E0D3] p-6 space-y-4"
        >
          <div className="grid grid-cols-2 gap-1.5 bg-[#F7F5EE] p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setErrorMsg('');
              }}
              className={`min-h-[42px] rounded-xl text-sm font-bold cursor-pointer ${
                authMode === 'login' ? 'bg-[#0E532F] text-white' : 'text-[#4B5A52]'
              }`}
            >
              {t.account.signIn}
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setErrorMsg('');
              }}
              className={`min-h-[42px] rounded-xl text-sm font-bold cursor-pointer ${
                authMode === 'register' ? 'bg-[#0E532F] text-white' : 'text-[#4B5A52]'
              }`}
            >
              {t.account.register}
            </button>
          </div>

          {authMode === 'register' && (
            <>
              <label className="space-y-1.5 block">
                <span className="text-sm font-semibold text-[#1B2620]">{t.account.fullName}</span>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm text-[#1B2620]"
                />
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setRole('seller')}
                  className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                    role === 'seller'
                      ? 'bg-[#E7F4EC] border-[#0E532F] text-[#0A3D22]'
                      : 'bg-[#F7F5EE] border-[#E2DDD0] text-[#4B5A52]'
                  }`}
                >
                  {t.account.roleSeller}
                </button>
                <button
                  type="button"
                  onClick={() => setRole('contributor')}
                  className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                    role === 'contributor'
                      ? 'bg-[#E7F4EC] border-[#0E532F] text-[#0A3D22]'
                      : 'bg-[#F7F5EE] border-[#E2DDD0] text-[#4B5A52]'
                  }`}
                >
                  {t.account.roleContributor}
                </button>
              </div>
            </>
          )}

          <label className="space-y-1.5 block">
            <span className="text-sm font-semibold text-[#1B2620]">{t.account.phone}</span>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="08012345678"
              className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm tabular-nums text-[#1B2620]"
            />
          </label>

          <label className="space-y-1.5 block">
            <span className="text-sm font-semibold text-[#1B2620]">{t.account.password}</span>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm text-[#1B2620]"
            />
          </label>

          {authMode === 'register' && role === 'seller' && (
            <div className="space-y-3 pt-1 border-t border-[#EFECE4]">
              <label className="space-y-1.5 block">
                <span className="text-sm font-semibold text-[#1B2620]">
                  {t.account.shopNameOptional}
                </span>
                <input
                  type="text"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder={lang === 'ha' ? 'Misali: Alhaji Bala Fabrics' : 'Optional'}
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm text-[#1B2620]"
                />
              </label>
              {shopName.trim() && (
                <select
                  value={sectionId}
                  onChange={(e) => setSectionId(e.target.value)}
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm text-[#1B2620]"
                >
                  {data.sections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {lang === 'ha' ? s.nameHa : s.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="rounded-2xl bg-red-50 border border-red-200 p-3 text-sm text-red-800">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[50px] rounded-2xl bg-[#0E532F] hover:bg-[#0A3D22] disabled:opacity-60 text-white font-display font-bold text-base cursor-pointer"
          >
            {submitting
              ? t.common.loading
              : authMode === 'login'
              ? t.account.signIn
              : t.account.register}
          </button>
        </form>
      )}

      {/* Administrator Console Entry */}
      <button
        type="button"
        onClick={onOpenAdmin}
        className="w-full min-h-[52px] px-5 rounded-2xl bg-white border border-[#E6E0D3] hover:border-[#0E532F] text-[#0A3D22] font-display font-bold text-sm flex items-center justify-between cursor-pointer"
      >
        <span className="flex items-center gap-2.5">
          <Shield className="w-5 h-5 text-[#0E532F]" />
          {t.account.adminPanel}
        </span>
        <span className="text-xs text-[#5A6760]">
          {user?.roles.includes('admin') ? 'Active' : '→'}
        </span>
      </button>
    </div>
  );
}
