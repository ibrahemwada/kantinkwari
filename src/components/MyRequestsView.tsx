import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Circle,
  ClipboardList,
  Plus,
  Search,
  Star,
} from 'lucide-react';
import type {
  GuestRequestCredential,
  Language,
  RequestDTO,
  SafeUser,
} from '../types.ts';
import { formatRelativeTime, getCopy } from '../lib/i18n.ts';
import { apiFetch } from '../lib/api.ts';
import { FabricSwatch } from './FabricArtwork.tsx';

interface MyRequestsViewProps {
  lang: Language;
  user: SafeUser | null;
  credentials: GuestRequestCredential[];
  onStartRequest: () => void;
  onOpenResults: (code: string, token: string) => void;
}

export function MyRequestsView({
  lang,
  user,
  credentials,
  onStartRequest,
  onOpenResults,
}: MyRequestsViewProps) {
  const t = getCopy(lang);
  const [requests, setRequests] = useState<RequestDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [lookupCode, setLookupCode] = useState('');
  const [lookupToken, setLookupToken] = useState('');
  const [lookupError, setLookupError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (credentials.length === 0 && !user) {
        setRequests([]);
        return;
      }
      setLoading(true);
      try {
        const res = await apiFetch<{ requests: RequestDTO[] }>('/api/requests/my-list', {
          method: 'POST',
          body: JSON.stringify({
            items: credentials.map((c) => ({ code: c.code, token: c.token })),
          }),
        });
        if (active) setRequests(res.requests);
      } catch {
        // Keep current state
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [credentials, user]);

  const latest = requests[0];
  const latestCred = latest
    ? credentials.find((c) => c.code === latest.requestCode)
    : undefined;

  const getStepDone = (req: RequestDTO | undefined, step: number) => {
    if (!req) return step === 1;
    if (step === 1) return true;
    if (step === 2) return req.responseCount > 0 || req.status === 'seller_selected' || req.status === 'fulfilled';
    if (step === 3) return req.status === 'seller_selected' || req.status === 'fulfilled';
    return req.status === 'fulfilled';
  };

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError('');
    if (!lookupCode.trim() || !lookupToken.trim()) {
      setLookupError(
        lang === 'ha'
          ? 'Shigar da lambar bukata (KKW) da maɓallin sirri.'
          : 'Enter both your KKW request code and access key.'
      );
      return;
    }
    onOpenResults(lookupCode.trim().toUpperCase(), lookupToken.trim());
  };

  return (
    <div className="space-y-6 pb-24 lg:pb-12 max-w-4xl mx-auto">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0A3D22]">
            {t.myRequests.title}
          </h1>
          <p className="text-sm text-[#5A6760]">{user ? user.fullName : t.myRequests.welcome}</p>
        </div>
        <button
          type="button"
          onClick={onStartRequest}
          className="min-h-[44px] px-4 rounded-2xl bg-[#0E532F] hover:bg-[#0A3D22] text-white font-display font-bold text-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>{t.nav.newRequest}</span>
        </button>
      </div>

      {/* Deep Green Summary Card (like screenshot 4) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 rounded-3xl bg-[#0E532F] text-white p-6 flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-sm text-[#E7F4EC]/90 font-medium">
                {t.myRequests.summaryLabel}
              </div>
              <div className="font-display text-5xl font-bold tabular-nums mt-1">
                {requests.length}
              </div>
            </div>
            <span className="w-14 h-14 rounded-2xl bg-[#F8DF7B] text-[#0A3D22] flex items-center justify-center shrink-0">
              <ClipboardList className="w-7 h-7" />
            </span>
          </div>

          {latest && latestCred && (
            <button
              type="button"
              onClick={() => onOpenResults(latestCred.code, latestCred.token)}
              className="self-start min-h-[40px] px-4 rounded-xl bg-[#FDF3C4] text-[#0A3D22] font-display font-bold text-xs flex items-center gap-1 cursor-pointer"
            >
              <span>{t.results.title}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Status Timeline */}
        <div className="lg:col-span-6 rounded-3xl bg-white border border-[#E6E0D3] p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-[#0A3D22]">
            {t.myRequests.statusTimeline}
          </h2>
          <div className="space-y-3">
            {[
              { step: 1, label: t.myRequests.stepSent },
              {
                step: 2,
                label: latest
                  ? `${t.myRequests.stepAnswered} (${latest.responseCount})`
                  : t.myRequests.stepAnswered,
              },
              { step: 3, label: t.myRequests.stepSelected },
              { step: 4, label: t.myRequests.stepDone },
            ].map((item) => {
              const done = getStepDone(latest, item.step);
              return (
                <div key={item.step} className="flex items-center gap-3">
                  {done ? (
                    <CheckCircle2 className="w-5 h-5 text-[#0E532F] shrink-0" />
                  ) : (
                    <Circle className="w-5 h-5 text-[#CBD4CE] shrink-0" />
                  )}
                  <span
                    className={`text-sm ${
                      done ? 'font-semibold text-[#1B2620]' : 'text-[#6B7870]'
                    }`}
                  >
                    {item.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Gold Tip Box */}
      <div className="rounded-3xl bg-[#FDF3C4] border border-[#EED983] p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-2xl bg-[#F8DF7B] text-[#7A5800] flex items-center justify-center shrink-0">
            <Star className="w-5 h-5" />
          </span>
          <p className="text-sm font-medium text-[#1B2620]">{t.myRequests.tipText}</p>
        </div>
        <button
          type="button"
          onClick={
            latest && latestCred
              ? () => onOpenResults(latestCred.code, latestCred.token)
              : onStartRequest
          }
          className="min-h-[44px] px-5 rounded-2xl bg-[#0E532F] hover:bg-[#0A3D22] text-white font-display font-bold text-sm whitespace-nowrap cursor-pointer"
        >
          {latest ? t.results.title : t.nav.newRequest}
        </button>
      </div>

      {/* Submitted Requests List */}
      <section className="space-y-3">
        {loading ? (
          <div className="rounded-2xl bg-white border border-[#E6E0D3] p-6 text-center text-sm text-[#5A6760]">
            {t.common.loading}
          </div>
        ) : requests.length === 0 ? (
          <div className="rounded-3xl bg-white border border-[#E6E0D3] p-8 text-center space-y-2">
            <h3 className="font-display text-lg font-bold text-[#0A3D22]">
              {t.myRequests.emptyTitle}
            </h3>
            <p className="text-sm text-[#5A6760] max-w-md mx-auto">{t.myRequests.emptyBody}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {requests.map((req) => {
              const cred = credentials.find((c) => c.code === req.requestCode);
              return (
                <button
                  key={req.id}
                  type="button"
                  onClick={() => onOpenResults(req.requestCode, cred?.token || '')}
                  className="w-full text-left rounded-2xl bg-white border border-[#E6E0D3] hover:border-[#0E532F] p-4 flex items-center gap-4 transition-colors cursor-pointer"
                >
                  {req.referenceImageUrl ? (
                    <img
                      src={req.referenceImageUrl}
                      alt={req.description}
                      className="w-16 h-16 rounded-2xl object-cover shrink-0"
                    />
                  ) : (
                    <FabricSwatch pattern={req.patternKey} className="w-16 h-16 rounded-2xl" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-sm text-[#0A3D22] truncate">
                        {lang === 'ha' ? req.categoryNameHa : req.categoryNameEn}
                      </span>
                      <span className="text-xs font-semibold text-[#5A6760] tabular-nums shrink-0">
                        {req.requestCode}
                      </span>
                    </div>
                    <p className="text-xs text-[#4B5A52] truncate mt-0.5">{req.description}</p>
                    <div className="text-xs text-[#0E532F] font-semibold mt-1 tabular-nums">
                      {req.quantity} {req.unit} · {req.responseCount}{' '}
                      {lang === 'ha' ? 'amsoshi' : 'offers'} · {formatRelativeTime(req.createdAt, lang)}
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#5A6760] shrink-0" />
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Guest Lookup Form */}
      <form
        onSubmit={handleLookup}
        className="rounded-3xl bg-white border border-[#E6E0D3] p-5 sm:p-6 space-y-4"
      >
        <div>
          <h2 className="font-display text-base font-bold text-[#0A3D22]">
            {t.myRequests.lookupTitle}
          </h2>
          <p className="text-xs text-[#5A6760] mt-0.5">{t.myRequests.lookupHint}</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            value={lookupCode}
            onChange={(e) => setLookupCode(e.target.value)}
            placeholder={t.myRequests.codePlaceholder}
            className="min-h-[46px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm font-medium text-[#1B2620] focus:outline-none focus:ring-2 focus:ring-[#0E532F]"
          />
          <input
            type="text"
            value={lookupToken}
            onChange={(e) => setLookupToken(e.target.value)}
            placeholder={t.myRequests.tokenPlaceholder}
            className="min-h-[46px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm text-[#1B2620] focus:outline-none focus:ring-2 focus:ring-[#0E532F]"
          />
        </div>
        {lookupError && <p className="text-xs font-medium text-red-700">{lookupError}</p>}
        <button
          type="submit"
          className="min-h-[46px] px-5 rounded-2xl bg-[#F7F5EE] hover:bg-[#EAE5D8] border border-[#DCD6C6] text-[#0A3D22] font-display font-bold text-sm flex items-center gap-2 cursor-pointer"
        >
          <Search className="w-4 h-4" />
          <span>{t.myRequests.lookupBtn}</span>
        </button>
      </form>
    </div>
  );
}
