import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  ClipboardList,
  HelpCircle,
  Home,
  LayoutGrid,
  Plus,
  Settings,
} from 'lucide-react';
import type {
  AppView,
  BootstrapData,
  GuestRequestCredential,
  Language,
  SafeUser,
  ShopDTO,
} from './types.ts';
import { getCopy } from './lib/i18n.ts';
import {
  apiFetch,
  setAuthToken,
  setGuestCredentialsRef,
} from './lib/api.ts';
import { BrandMark } from './components/FabricArtwork.tsx';
import { HomeView } from './components/HomeView.tsx';
import { NewRequestView } from './components/NewRequestView.tsx';
import { MyRequestsView } from './components/MyRequestsView.tsx';
import { RequestResultsView } from './components/RequestResultsView.tsx';
import { DirectoryView } from './components/DirectoryView.tsx';
import { HowItWorksView } from './components/HowItWorksView.tsx';
import { SellerView } from './components/SellerView.tsx';
import { NotificationsView } from './components/NotificationsView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { AccountView } from './components/AccountView.tsx';
import { AdminView } from './components/AdminView.tsx';

export default function App() {
  const [lang, setLang] = useState<Language>(() => {
    try {
      const saved = window.localStorage.getItem('kantinkwari_lang');
      return saved === 'en' ? 'en' : 'ha';
    } catch {
      return 'ha';
    }
  });
  const t = getCopy(lang);

  const [view, setView] = useState<AppView>('home');
  const [data, setData] = useState<BootstrapData | null>(null);
  const [loadError, setLoadError] = useState('');
  const [user, setUser] = useState<SafeUser | null>(null);
  const [guestCreds, setGuestCreds] = useState<GuestRequestCredential[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  // Navigation parameters
  const [reqPresetCatId, setReqPresetCatId] = useState<string | undefined>();
  const [dirPresetQuery, setDirPresetQuery] = useState('');
  const [dirPresetCatId, setDirPresetCatId] = useState('');
  const [dirSelectedShop, setDirSelectedShop] = useState<ShopDTO | null>(null);
  const [activeLookup, setActiveLookup] = useState<{ code: string; token: string } | null>(null);

  const fetchBootstrap = useCallback(async () => {
    try {
      setLoadError('');
      const res = await apiFetch<BootstrapData>('/api/bootstrap');
      setData(res);
      if (res.user) {
        setUser(res.user);
      }
    } catch {
      setLoadError(t.common.offlineHint);
    }
  }, [t.common.offlineHint]);

  useEffect(() => {
    fetchBootstrap();
  }, [fetchBootstrap]);

  useEffect(() => {
    setGuestCredentialsRef(guestCreds);
  }, [guestCreds]);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem('kantinkwari_lang', lang);
    } catch {
      // Ignore storage restrictions
    }
  }, [lang]);

  const toggleLanguage = () => setLang((prev) => (prev === 'ha' ? 'en' : 'ha'));

  const handleAuthSuccess = (token: string, authedUser: SafeUser) => {
    setAuthToken(token);
    setUser(authedUser);
    fetchBootstrap();
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless
    }
    setAuthToken(null);
    setUser(null);
    setView('home');
    fetchBootstrap();
  };

  const handleStartRequest = (opts?: { categoryId?: string; focusPhoto?: boolean }) => {
    setReqPresetCatId(opts?.categoryId);
    setView('new_request');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBrowseDirectory = (opts?: { categoryId?: string; query?: string; shop?: ShopDTO }) => {
    setDirPresetCatId(opts?.categoryId || '');
    setDirPresetQuery(opts?.query || '');
    setDirSelectedShop(opts?.shop || null);
    setView('directory');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenResults = (code: string, token: string) => {
    setActiveLookup({ code, token });
    setView('request_detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRequestCreated = (_req: unknown, cred: GuestRequestCredential) => {
    setGuestCreds((prev) => [cred, ...prev.filter((c) => c.code !== cred.code)]);
    fetchBootstrap();
  };

  if (!data) {
    return (
      <div className="min-h-screen bg-[#F7F5EE] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="font-display text-2xl font-extrabold text-[#0A3D22]">KANTINKWARI</div>
          <p className="text-sm text-[#5A6760]">{loadError || t.common.loading}</p>
          {loadError && (
            <button
              type="button"
              onClick={fetchBootstrap}
              className="min-h-[44px] px-5 rounded-2xl bg-[#0E532F] text-white font-semibold text-sm cursor-pointer"
            >
              {t.results.refresh}
            </button>
          )}
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: AppView; label: string; mobileLabel: string; icon: typeof Home }> = [
    { id: 'home', label: t.nav.home, mobileLabel: t.nav.home, icon: Home },
    { id: 'my_requests', label: t.nav.requests, mobileLabel: t.nav.requests, icon: ClipboardList },
    { id: 'directory', label: t.nav.directory, mobileLabel: t.nav.directory, icon: LayoutGrid },
    { id: 'how_it_works', label: t.nav.howItWorks, mobileLabel: t.nav.howShort, icon: HelpCircle },
    { id: 'settings', label: t.nav.settings, mobileLabel: t.nav.settings, icon: Settings },
  ];

  const isActiveTab = (id: AppView) => {
    if (view === id) return true;
    if (id === 'home' && view === 'new_request') return true;
    if (id === 'my_requests' && view === 'request_detail') return true;
    if (id === 'settings' && (view === 'account' || view === 'seller' || view === 'admin')) return true;
    return false;
  };

  return (
    <div className="min-h-screen bg-[#F7F5EE] text-[#1B2620] flex flex-col">
      {/* Mobile Top Bar — Brand left, Notifications bell up top right */}
      <header className="lg:hidden flex items-center justify-between gap-3 px-4 h-14 bg-white/95 backdrop-blur-md border-b border-[#E6E0D3] sticky top-0 z-30">
        <button
          type="button"
          onClick={() => setView('home')}
          className="flex items-center gap-2 min-w-0 cursor-pointer"
        >
          <BrandMark size={30} />
          <span className="font-display text-lg font-extrabold tracking-tight text-[#0A3D22] whitespace-nowrap truncate">
            {t.brand}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setView('notifications')}
          aria-label={t.nav.notifications}
          className={`relative min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
            view === 'notifications'
              ? 'bg-[#0E532F] text-white'
              : 'bg-[#F7F5EE] text-[#0A3D22] hover:bg-[#E7F4EC]'
          }`}
        >
          <Bell className="w-5 h-5" />
          {unreadCount > 0 && (
            <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#B91C1C] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
              {unreadCount}
            </span>
          )}
        </button>
      </header>

      {/* Desktop Top Bar — Brand, 5 nav links (incl. How It Works & Settings), Notifications + Primary CTA */}
      <header className="hidden lg:flex items-center justify-between gap-8 px-8 h-16 bg-white/95 backdrop-blur-md border-b border-[#E6E0D3] sticky top-0 z-30">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => setView('home')}
          className="font-display text-xl font-extrabold tracking-tight text-[#0A3D22] whitespace-nowrap shrink-0 cursor-pointer"
        >
          {t.brand}
        </button>

        {/* Zone 2: 5 concise single-line navigation links */}
        <nav className="flex items-center gap-6 text-sm font-semibold text-[#4B5A52]">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'directory') setDirSelectedShop(null);
                setView(item.id);
              }}
              className={`whitespace-nowrap shrink-0 py-1 cursor-pointer transition-colors ${
                isActiveTab(item.id)
                  ? 'text-[#0E532F] underline underline-offset-8 decoration-2'
                  : 'hover:text-[#0A3D22]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Notification bell up top + primary CTA */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setView('notifications')}
            aria-label={t.nav.notifications}
            title={t.nav.notifications}
            className={`relative min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
              view === 'notifications'
                ? 'bg-[#E7F4EC] text-[#0E532F] ring-1 ring-[#0E532F]'
                : 'bg-[#F7F5EE] text-[#1B2620] hover:bg-[#E7F4EC] hover:text-[#0E532F]'
            }`}
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#B91C1C] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleStartRequest()}
            className="min-h-[40px] px-4 rounded-xl bg-[#0E532F] hover:bg-[#0A3D22] text-white font-display font-bold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>{t.nav.newRequest}</span>
          </button>
        </div>
      </header>

      {/* Main Responsive Content Container */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6">
        {view === 'home' && (
          <HomeView
            data={data}
            lang={lang}
            onStartRequest={handleStartRequest}
            onBrowseDirectory={(opts) => handleBrowseDirectory(opts)}
            onOpenShop={(shop) => handleBrowseDirectory({ shop })}
            onOpenSeller={() => setView('seller')}
            onToggleLanguage={toggleLanguage}
          />
        )}

        {view === 'new_request' && (
          <NewRequestView
            data={data}
            lang={lang}
            initialCategoryId={reqPresetCatId}
            onBack={() => setView('home')}
            onCreated={handleRequestCreated}
            onOpenResults={handleOpenResults}
          />
        )}

        {view === 'my_requests' && (
          <MyRequestsView
            lang={lang}
            user={user}
            credentials={guestCreds}
            onStartRequest={() => handleStartRequest()}
            onOpenResults={handleOpenResults}
          />
        )}

        {view === 'request_detail' && activeLookup && (
          <RequestResultsView
            lang={lang}
            code={activeLookup.code}
            token={activeLookup.token}
            onBack={() => setView('my_requests')}
          />
        )}

        {view === 'directory' && (
          <DirectoryView
            data={data}
            lang={lang}
            user={user}
            initialQuery={dirPresetQuery}
            initialCategoryId={dirPresetCatId}
            initialSelectedShop={dirSelectedShop}
            onRequireLogin={() => setView('account')}
            onStartRequest={handleStartRequest}
            onRefreshBootstrap={fetchBootstrap}
          />
        )}

        {view === 'how_it_works' && (
          <HowItWorksView
            lang={lang}
            onStartRequest={() => handleStartRequest()}
            onOpenDirectory={() => handleBrowseDirectory()}
          />
        )}

        {view === 'seller' && (
          <SellerView
            lang={lang}
            user={user}
            onRequireLogin={() => setView('account')}
            onOpenDirectory={() => handleBrowseDirectory()}
          />
        )}

        {view === 'notifications' && (
          <NotificationsView
            lang={lang}
            user={user}
            onUnreadCountChange={setUnreadCount}
          />
        )}

        {view === 'settings' && (
          <SettingsView
            lang={lang}
            user={user}
            unreadCount={unreadCount}
            onSetLanguage={(next) => setLang(next)}
            onOpenNotifications={() => setView('notifications')}
            onOpenAccount={() => setView('account')}
            onOpenSeller={() => setView('seller')}
            onOpenAdmin={() => setView('admin')}
          />
        )}

        {view === 'account' && (
          <AccountView
            data={data}
            lang={lang}
            user={user}
            onAuthSuccess={handleAuthSuccess}
            onLogout={handleLogout}
            onToggleLanguage={toggleLanguage}
            onOpenSeller={() => setView('seller')}
            onOpenAdmin={() => setView('admin')}
          />
        )}

        {view === 'admin' && (
          <AdminView
            data={data}
            lang={lang}
            user={user}
            onAdminAuthenticated={handleAuthSuccess}
            onRefreshBootstrap={fetchBootstrap}
          />
        )}
      </main>

      {/* Quiet Desktop Footer */}
      <footer className="hidden lg:flex items-center justify-between max-w-6xl w-full mx-auto px-8 py-6 text-xs text-[#6B7870] border-t border-[#E6E0D3]/80">
        <span>KANTINKWARI · Kwari Market, Kano State, Nigeria</span>
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={() => setView('seller')}
            className="hover:text-[#0E532F] font-medium cursor-pointer"
          >
            {t.nav.seller}
          </button>
          <button
            type="button"
            onClick={toggleLanguage}
            className="hover:text-[#0E532F] font-semibold cursor-pointer"
          >
            {lang === 'ha' ? 'English' : 'Hausa'}
          </button>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar — 5 even thumb targets, compact height */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E6E0D3] pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActiveTab(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'directory') setDirSelectedShop(null);
                  setView(item.id);
                }}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors relative ${
                  active ? 'text-[#0E532F]' : 'text-[#6B7870]'
                }`}
              >
                <span
                  className={`px-3 py-1 rounded-xl flex items-center justify-center relative ${
                    active ? 'bg-[#0E532F] text-white' : ''
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  {item.id === 'notifications' && unreadCount > 0 && !active && (
                    <span className="absolute -top-1 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#B91C1C] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </span>
                <span className={`text-[10px] leading-none truncate max-w-[68px] ${active ? 'font-bold' : 'font-medium'}`}>
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
