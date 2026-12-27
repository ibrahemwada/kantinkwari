import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  MapPin,
  RefreshCw,
  Shield,
  XCircle,
} from 'lucide-react';
import type { BootstrapData, Language, SafeUser, ShopDTO } from '../types.ts';
import { getCopy } from '../lib/i18n.ts';
import { ApiError, apiFetch } from '../lib/api.ts';

interface AdminViewProps {
  data: BootstrapData;
  lang: Language;
  user: SafeUser | null;
  onAdminAuthenticated: (token: string, user: SafeUser) => void;
  onRefreshBootstrap: () => void;
}

interface AdminAnalytics {
  totalUsers: number;
  totalSellers: number;
  totalContributors: number;
  totalShops: number;
  unclaimedShops: number;
  claimedShops: number;
  verifiedShops: number;
  pendingClaims: number;
  totalRequests: number;
  totalResponses: number;
  avgResponsesPerRequest: number;
  requestsWithNoResponses: number;
  fulfillmentRate: number;
  openReports: number;
  categoryDemand: Array<{
    id: string;
    nameHa: string;
    nameEn: string;
    requestCount: number;
    verifiedShopCount: number;
    unclaimedShopCount: number;
  }>;
  sectionCoverage: Array<{
    id: string;
    nameHa: string;
    totalShops: number;
    verifiedShops: number;
    unclaimedShops: number;
    requestCount: number;
  }>;
}

interface AdminClaim {
  id: string;
  shopId: string;
  shopName: string;
  shopSection: string;
  claimantName: string;
  claimantPhone: string;
  phoneVerified: boolean;
  ownershipNote: string;
  gpsLat?: number;
  gpsLng?: number;
  gpsAccuracyMeters?: number;
  isContributorClaimant: boolean;
  privateEvidenceSignedUrl?: string;
  status: string;
}

export function AdminView({
  data,
  lang,
  user,
  onAdminAuthenticated,
  onRefreshBootstrap,
}: AdminViewProps) {
  const t = getCopy(lang);
  const isAdmin = Boolean(user?.roles.includes('admin'));

  const [tab, setTab] = useState<'overview' | 'claims' | 'shops' | 'requests' | 'logs'>('overview');
  const [passcode, setPasscode] = useState('');
  const [adminName, setAdminName] = useState('Admin KANTINKWARI');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [claims, setClaims] = useState<AdminClaim[]>([]);
  const [shops, setShops] = useState<ShopDTO[]>([]);
  const [requests, setRequests] = useState<
    Array<{
      id: string;
      requestCode: string;
      categoryNameHa: string;
      description: string;
      status: string;
      responseCount: number;
      matchSummary: { verifiedActive: number; claimedUnverified: number; unclaimedCoverage: number };
    }>
  >([]);
  const [deliveryLogs, setDeliveryLogs] = useState<
    Array<{
      id: string;
      channel: string;
      recipientPhone?: string;
      status: string;
      attempts: number;
      lastError?: string;
      titleHa: string;
    }>
  >([]);
  const [feedback, setFeedback] = useState('');

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const [ov, cl, sh, rq, dl] = await Promise.all([
        apiFetch<{ analytics: AdminAnalytics }>('/api/admin/overview'),
        apiFetch<{ claims: AdminClaim[] }>('/api/admin/claims'),
        apiFetch<{ shops: ShopDTO[] }>('/api/admin/shops'),
        apiFetch<{
          requests: Array<{
            id: string;
            requestCode: string;
            categoryNameHa: string;
            description: string;
            status: string;
            responseCount: number;
            matchSummary: { verifiedActive: number; claimedUnverified: number; unclaimedCoverage: number };
          }>;
        }>('/api/admin/requests'),
        apiFetch<{
          logs: Array<{
            id: string;
            channel: string;
            recipientPhone?: string;
            status: string;
            attempts: number;
            lastError?: string;
            titleHa: string;
          }>;
        }>('/api/admin/delivery-logs'),
      ]);
      setAnalytics(ov.analytics);
      setClaims(cl.claims);
      setShops(sh.shops);
      setRequests(rq.requests);
      setDeliveryLogs(dl.logs);
    } catch {
      // Quiet
    }
  }, [isAdmin]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleAdminSetupOrLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const endpoint = data.adminSetupAvailable ? '/api/admin/bootstrap' : '/api/admin/login';
      const res = await apiFetch<{ token: string; user: SafeUser }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ fullName: adminName, password: passcode }),
      });
      setPasscode('');
      onAdminAuthenticated(res.token, res.user);
      onRefreshBootstrap();
    } catch (err) {
      if (err instanceof ApiError) {
        setAuthError(lang === 'ha' ? err.messageHa || err.message : err.messageEn || err.message);
      } else {
        setAuthError(t.common.offlineHint);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const reviewClaim = async (claimId: string, decision: 'approved' | 'rejected' | 'needs_info') => {
    try {
      await apiFetch(`/api/admin/claims/${claimId}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      setFeedback(`Claim ${decision}`);
      await loadAdminData();
      onRefreshBootstrap();
    } catch (err) {
      if (err instanceof ApiError) setFeedback(err.message);
    }
  };

  const updateShopStatus = async (shopId: string, verificationStatus: string) => {
    try {
      await apiFetch(`/api/admin/shops/${shopId}/status`, {
        method: 'POST',
        body: JSON.stringify({ verificationStatus }),
      });
      setFeedback(`Updated shop status: ${verificationStatus}`);
      await loadAdminData();
      onRefreshBootstrap();
    } catch (err) {
      if (err instanceof ApiError) setFeedback(err.message);
    }
  };

  const retryLog = async (logId: string) => {
    try {
      await apiFetch(`/api/admin/delivery-logs/${logId}/retry`, { method: 'POST' });
      await loadAdminData();
    } catch {
      // Ignore
    }
  };

  if (!isAdmin) {
    return (
      <div className="max-w-md mx-auto pb-24 lg:pb-12">
        <form
          onSubmit={handleAdminSetupOrLogin}
          className="rounded-3xl bg-white border border-[#E6E0D3] p-6 space-y-4"
        >
          <span className="w-12 h-12 rounded-2xl bg-[#E7F4EC] text-[#0E532F] flex items-center justify-center">
            <Shield className="w-6 h-6" />
          </span>
          <h1 className="font-display text-xl font-bold text-[#0A3D22]">
            {data.adminSetupAvailable ? t.admin.setupTitle : t.admin.loginTitle}
          </h1>
          <p className="text-xs text-[#5A6760] leading-relaxed">
            {data.adminSetupAvailable
              ? t.admin.setupHint
              : lang === 'ha'
              ? 'Shigar da kalmar sirrin mai gudanarwa.'
              : 'Enter the administrator passcode to continue.'}
          </p>

          {data.adminSetupAvailable && (
            <label className="space-y-1 block">
              <span className="text-xs font-semibold text-[#1B2620]">{t.account.fullName}</span>
              <input
                type="text"
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                className="w-full min-h-[46px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm"
              />
            </label>
          )}

          <label className="space-y-1 block">
            <span className="text-xs font-semibold text-[#1B2620]">{t.admin.passcodeLabel}</span>
            <input
              type="password"
              required
              minLength={data.adminSetupAvailable ? 8 : 1}
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              className="w-full min-h-[46px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm"
            />
          </label>

          {authError && <p className="text-xs font-semibold text-red-700">{authError}</p>}

          <button
            type="submit"
            disabled={authLoading}
            className="w-full min-h-[48px] rounded-2xl bg-[#0E532F] text-white font-display font-bold text-sm cursor-pointer"
          >
            {authLoading
              ? t.common.loading
              : data.adminSetupAvailable
              ? t.admin.setupBtn
              : t.admin.loginBtn}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-24 lg:pb-12">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Shield className="w-6 h-6 text-[#0E532F]" />
          <h1 className="font-display text-2xl font-bold text-[#0A3D22]">{t.admin.title}</h1>
        </div>
        <button
          type="button"
          onClick={loadAdminData}
          className="min-h-[40px] px-3.5 rounded-xl bg-white border border-[#E6E0D3] text-xs font-semibold text-[#0E532F] flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          <span>{t.results.refresh}</span>
        </button>
      </div>

      {feedback && (
        <div className="rounded-2xl bg-[#E7F4EC] border border-[#C6E4D1] p-3.5 text-sm font-semibold text-[#0A3D22]">
          {feedback}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5 bg-white p-1.5 rounded-2xl border border-[#E6E0D3]">
        {(
          [
            { id: 'overview', label: t.admin.tabOverview },
            { id: 'claims', label: `${t.admin.tabClaims} (${analytics?.pendingClaims ?? 0})` },
            { id: 'shops', label: t.admin.tabShops },
            { id: 'requests', label: t.admin.tabRequests },
            { id: 'logs', label: t.admin.tabLogs },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap ${
              tab === item.id ? 'bg-[#0E532F] text-white' : 'text-[#4B5A52] hover:bg-[#F7F5EE]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && analytics && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            {[
              { label: lang === 'ha' ? 'Jimillar Shaguna' : 'Total Shops', value: analytics.totalShops },
              { label: t.directory.verifiedLabel, value: analytics.verifiedShops },
              { label: t.directory.unclaimedLabel, value: analytics.unclaimedShops },
              { label: lang === 'ha' ? 'Bukatu' : 'Requests', value: analytics.totalRequests },
              { label: lang === 'ha' ? 'Amsoshi' : 'Responses', value: analytics.totalResponses },
              { label: lang === 'ha' ? 'Matsakaicin Amsa' : 'Avg Offers/Req', value: analytics.avgResponsesPerRequest },
              { label: lang === 'ha' ? 'Neman Mallaka' : 'Pending Claims', value: analytics.pendingClaims },
              { label: lang === 'ha' ? 'Kammala (%)' : 'Fulfillment %', value: `${analytics.fulfillmentRate}%` },
            ].map((kpi) => (
              <div key={kpi.label} className="rounded-2xl bg-white border border-[#E6E0D3] p-4">
                <div className="font-display text-2xl font-bold text-[#0A3D22] tabular-nums">
                  {kpi.value}
                </div>
                <div className="text-xs text-[#5A6760] mt-0.5">{kpi.label}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-3xl bg-white border border-[#E6E0D3] p-5 space-y-3">
              <h2 className="font-display text-base font-bold text-[#0A3D22]">
                {lang === 'ha' ? 'Bukata ta Rukunin Auduga' : 'Demand by Category'}
              </h2>
              <div className="divide-y divide-[#EFECE4]">
                {analytics.categoryDemand.map((row) => (
                  <div key={row.id} className="py-2.5 flex items-center justify-between text-xs gap-2">
                    <span className="font-semibold text-[#1B2620]">
                      {lang === 'ha' ? row.nameHa : row.nameEn}
                    </span>
                    <span className="text-[#5A6760] tabular-nums">
                      {row.requestCount} req · {row.verifiedShopCount} verified · {row.unclaimedShopCount} unclaimed
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-3xl bg-white border border-[#E6E0D3] p-5 space-y-3">
              <h2 className="font-display text-base font-bold text-[#0A3D22]">
                {lang === 'ha' ? 'Layukan da ke Bukatar Shaguna' : 'Section Coverage'}
              </h2>
              <div className="divide-y divide-[#EFECE4]">
                {analytics.sectionCoverage.map((row) => (
                  <div key={row.id} className="py-2.5 flex items-center justify-between text-xs gap-2">
                    <span className="font-semibold text-[#1B2620]">{row.nameHa}</span>
                    <span className="text-[#5A6760] tabular-nums">
                      {row.verifiedShops} verified · {row.unclaimedShops} unclaimed
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'claims' && (
        <div className="space-y-3">
          {claims.map((claim) => (
            <div key={claim.id} className="rounded-3xl bg-white border border-[#E6E0D3] p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-display font-bold text-base text-[#1B2620]">
                    {claim.shopName}
                  </h3>
                  <div className="text-xs text-[#5A6760]">
                    {claim.claimantName} · {claim.claimantPhone} · {claim.shopSection}
                  </div>
                </div>
                <span className="text-xs font-bold text-[#0E532F] uppercase">{claim.status}</span>
              </div>

              <p className="text-sm text-[#36423B]">{claim.ownershipNote}</p>

              <div className="flex flex-wrap gap-3 text-xs text-[#5A6760]">
                <span>Phone verified: {claim.phoneVerified ? 'Yes' : 'No'}</span>
                {claim.gpsLat !== undefined && claim.gpsLng !== undefined && (
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <MapPin className="w-3.5 h-3.5 text-[#0E532F]" />
                    GPS: {claim.gpsLat}, {claim.gpsLng}
                  </span>
                )}
                {claim.isContributorClaimant && (
                  <span className="text-[#92400E] font-semibold">
                    Contributor also claiming
                  </span>
                )}
                {claim.privateEvidenceSignedUrl && (
                  <a
                    href={claim.privateEvidenceSignedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#0E532F] font-semibold underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    {t.admin.viewEvidence}
                  </a>
                )}
              </div>

              {claim.status === 'pending' && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => reviewClaim(claim.id, 'approved')}
                    className="min-h-[40px] px-4 rounded-xl bg-[#0E532F] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {t.admin.approve}
                  </button>
                  <button
                    type="button"
                    onClick={() => reviewClaim(claim.id, 'needs_info')}
                    className="min-h-[40px] px-4 rounded-xl bg-[#FDF3C4] text-[#7A5800] text-xs font-bold cursor-pointer"
                  >
                    {t.admin.needsInfo}
                  </button>
                  <button
                    type="button"
                    onClick={() => reviewClaim(claim.id, 'rejected')}
                    className="min-h-[40px] px-4 rounded-xl bg-red-50 text-red-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" />
                    {t.admin.reject}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'shops' && (
        <div className="rounded-3xl bg-white border border-[#E6E0D3] divide-y divide-[#EFECE4]">
          {shops.map((shop) => (
            <div key={shop.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-display font-bold text-sm text-[#1B2620]">
                  {shop.name}{' '}
                  <span className="text-xs font-normal text-[#6B7870] tabular-nums">
                    ({shop.shopCode})
                  </span>
                </div>
                <div className="text-xs text-[#5A6760] mt-0.5">
                  {shop.sectionName} · {shop.ownershipStatus} · {shop.verificationStatus}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {shop.verificationStatus !== 'verified' && shop.ownershipStatus === 'claimed' && (
                  <button
                    type="button"
                    onClick={() => updateShopStatus(shop.id, 'verified')}
                    className="min-h-[36px] px-3 rounded-xl bg-[#E7F4EC] text-[#0A3D22] text-xs font-bold cursor-pointer"
                  >
                    {t.admin.verify}
                  </button>
                )}
                {shop.verificationStatus !== 'suspended' ? (
                  <button
                    type="button"
                    onClick={() => updateShopStatus(shop.id, 'suspended')}
                    className="min-h-[36px] px-3 rounded-xl bg-red-50 text-red-800 text-xs font-bold cursor-pointer"
                  >
                    {t.admin.suspend}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => updateShopStatus(shop.id, shop.ownershipStatus === 'claimed' ? 'verified' : 'listed')}
                    className="min-h-[36px] px-3 rounded-xl bg-[#F7F5EE] text-[#1B2620] text-xs font-bold cursor-pointer"
                  >
                    {t.admin.restore}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'requests' && (
        <div className="rounded-3xl bg-white border border-[#E6E0D3] divide-y divide-[#EFECE4]">
          {requests.map((r) => (
            <div key={r.id} className="p-4 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-bold text-sm text-[#0A3D22]">
                  {r.requestCode} · {r.categoryNameHa}
                </span>
                <span className="text-xs font-semibold text-[#5A6760]">{r.status}</span>
              </div>
              <p className="text-xs text-[#36423B]">{r.description}</p>
              <div className="text-xs text-[#0E532F] tabular-nums">
                Verified matched: {r.matchSummary.verifiedActive} · Claimed unverified:{' '}
                {r.matchSummary.claimedUnverified} · Unclaimed coverage:{' '}
                {r.matchSummary.unclaimedCoverage} · Offers: {r.responseCount}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'logs' && (
        <div className="rounded-3xl bg-white border border-[#E6E0D3] divide-y divide-[#EFECE4]">
          {deliveryLogs.map((l) => (
            <div key={l.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#1B2620]">
                  {l.channel.toUpperCase()} · {l.status} · {l.titleHa}
                </div>
                {l.lastError && <div className="text-[11px] text-[#92400E]">{l.lastError}</div>}
                <div className="text-[11px] text-[#6B7870] tabular-nums">
                  Attempts: {l.attempts}
                  {l.recipientPhone ? ` · ${l.recipientPhone}` : ''}
                </div>
              </div>
              {l.channel === 'whatsapp' && l.status !== 'delivered' && (
                <button
                  type="button"
                  onClick={() => retryLog(l.id)}
                  className="min-h-[34px] px-3 rounded-xl bg-[#F7F5EE] border border-[#E2DDD0] text-xs font-semibold text-[#1B2620] cursor-pointer shrink-0"
                >
                  {t.admin.retry}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
