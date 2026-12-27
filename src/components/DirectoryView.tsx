import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  Flag,
  LocateFixed,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  Store,
} from 'lucide-react';
import type { BootstrapData, Language, SafeUser, ShopDTO } from '../types.ts';
import { getCopy } from '../lib/i18n.ts';
import { ApiError, apiFetch, compressImageFile } from '../lib/api.ts';
import { ShopfrontArt } from './FabricArtwork.tsx';

interface DirectoryViewProps {
  data: BootstrapData;
  lang: Language;
  user: SafeUser | null;
  initialQuery?: string;
  initialCategoryId?: string;
  initialSelectedShop?: ShopDTO | null;
  onRequireLogin: () => void;
  onStartRequest: (opts?: { categoryId?: string }) => void;
  onRefreshBootstrap: () => void;
}

export function DirectoryView({
  data,
  lang,
  user,
  initialQuery = '',
  initialCategoryId = '',
  initialSelectedShop = null,
  onRequireLogin,
  onStartRequest,
  onRefreshBootstrap,
}: DirectoryViewProps) {
  const t = getCopy(lang);
  const isInitialClaimable = Boolean(
    initialSelectedShop &&
      !(initialSelectedShop.ownershipStatus === 'claimed' && initialSelectedShop.verificationStatus === 'verified')
  );
  const [query, setQuery] = useState(
    initialQuery || (!isInitialClaimable && initialSelectedShop ? initialSelectedShop.name : '')
  );
  const [categoryId, setCategoryId] = useState(initialCategoryId);
  const [sectionId, setSectionId] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'verified' | 'unclaimed' | 'pending'>('all');
  const [shops, setShops] = useState<ShopDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const [mode, setMode] = useState<'list' | 'add' | 'claim'>(isInitialClaimable ? 'claim' : 'list');
  const [claimShop, setClaimShop] = useState<ShopDTO | null>(isInitialClaimable ? initialSelectedShop : null);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Contributor Add Shop state
  const [addName, setAddName] = useState('');
  const [addSectionId, setAddSectionId] = useState(data.sections[0]?.id || '');
  const [addStreet, setAddStreet] = useState('');
  const [addCategories, setAddCategories] = useState<string[]>([data.categories[0]?.id || '']);
  const [addContributorName, setAddContributorName] = useState(user?.fullName || '');
  const [addNote, setAddNote] = useState('');
  const [savingShop, setSavingShop] = useState(false);

  // Claim Shop state
  const [claimPhone, setClaimPhone] = useState(user?.phone || '');
  const [claimNote, setClaimNote] = useState('');
  const [phoneConfirmed, setPhoneConfirmed] = useState(false);
  const [gps, setGps] = useState<{ lat: number; lng: number; acc: number } | null>(null);
  const [gpsError, setGpsError] = useState('');
  const [privateFileId, setPrivateFileId] = useState<string | undefined>();
  const [uploadingEvidence, setUploadingEvidence] = useState(false);
  const [submittingClaim, setSubmittingClaim] = useState(false);
  const evidenceRef = useRef<HTMLInputElement | null>(null);

  const fetchShops = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (categoryId) params.set('categoryId', categoryId);
      if (sectionId) params.set('sectionId', sectionId);
      if (statusFilter !== 'all') params.set('status', statusFilter);
      params.set('limit', '30');
      const res = await apiFetch<{ shops: ShopDTO[] }>(`/api/shops?${params.toString()}`);
      setShops(res.shops);
    } catch {
      setErrorMsg(t.common.offlineHint);
    } finally {
      setLoading(false);
    }
  }, [query, categoryId, sectionId, statusFilter, t.common.offlineHint]);

  useEffect(() => {
    fetchShops();
  }, [fetchShops]);

  const handleToggleAddCategory = (catId: string) => {
    setAddCategories((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    );
  };

  const handleAddShop = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setFeedback('');
    setSavingShop(true);
    try {
      await apiFetch('/api/shops/contribute', {
        method: 'POST',
        body: JSON.stringify({
          name: addName.trim(),
          sectionId: addSectionId,
          streetAddress: addStreet.trim(),
          categoryIds: addCategories,
          contributorName: addContributorName.trim() || undefined,
          note: addNote.trim() || undefined,
        }),
      });
      setFeedback(t.directory.shopAdded);
      setAddName('');
      setAddStreet('');
      setAddNote('');
      setMode('list');
      await fetchShops();
      onRefreshBootstrap();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(lang === 'ha' ? err.messageHa || err.message : err.messageEn || err.message);
      } else {
        setErrorMsg(t.common.errorGeneric);
      }
    } finally {
      setSavingShop(false);
    }
  };

  const handleCaptureGps = () => {
    setGpsError('');
    if (!navigator.geolocation) {
      setGpsError(t.directory.gpsUnavailable);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGps({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          acc: Math.round(pos.coords.accuracy),
        });
      },
      () => setGpsError(t.directory.gpsUnavailable),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleEvidenceUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!user) {
      onRequireLogin();
      return;
    }
    setUploadingEvidence(true);
    setErrorMsg('');
    try {
      const compressed = await compressImageFile(file, 960, 0.78);
      const res = await apiFetch<{ fileId: string }>('/api/uploads/private', {
        method: 'POST',
        body: JSON.stringify({ dataUrl: compressed }),
      });
      setPrivateFileId(res.fileId);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(lang === 'ha' ? err.messageHa || err.message : err.messageEn || err.message);
      } else {
        setErrorMsg(t.common.offlineHint);
      }
    } finally {
      setUploadingEvidence(false);
    }
  };

  const handleSubmitClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!claimShop) return;
    if (!user) {
      onRequireLogin();
      return;
    }
    setErrorMsg('');
    setFeedback('');
    setSubmittingClaim(true);
    try {
      await apiFetch(`/api/shops/${claimShop.id}/claim`, {
        method: 'POST',
        body: JSON.stringify({
          claimantPhone: claimPhone.trim() || user.phone,
          phoneVerified: phoneConfirmed,
          ownershipNote: claimNote.trim(),
          gpsLat: gps?.lat,
          gpsLng: gps?.lng,
          gpsAccuracyMeters: gps?.acc,
          privateEvidenceFileId: privateFileId,
        }),
      });
      setFeedback(t.directory.claimSuccess);
      setClaimNote('');
      setGps(null);
      setPrivateFileId(undefined);
      setMode('list');
      setClaimShop(null);
      await fetchShops();
      onRefreshBootstrap();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(lang === 'ha' ? err.messageHa || err.message : err.messageEn || err.message);
      } else {
        setErrorMsg(t.common.errorGeneric);
      }
    } finally {
      setSubmittingClaim(false);
    }
  };

  const handleReportShop = async (shop: ShopDTO) => {
    try {
      await apiFetch('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'shop',
          targetId: shop.id,
          reason: lang === 'ha' ? `Rahoto akan shagon ${shop.name}` : `Flagged listing ${shop.name}`,
        }),
      });
      setFeedback(
        lang === 'ha'
          ? 'An aika rahoto ga mai gudanarwa.'
          : 'Report sent to administrators.'
      );
    } catch {
      setErrorMsg(t.common.errorGeneric);
    }
  };

  // ---------------- CLAIM SHOP SCREEN (modeled on screenshot 7) ----------------
  if (mode === 'claim' && claimShop) {
    return (
      <div className="max-w-2xl mx-auto pb-24 lg:pb-12 space-y-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setMode('list');
              setClaimShop(null);
              setErrorMsg('');
            }}
            className="min-w-[44px] min-h-[44px] rounded-2xl bg-white border border-[#E6E0D3] flex items-center justify-center text-[#1B2620] cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="font-display text-xl font-bold text-[#0A3D22]">
            {t.directory.claimTitle}
          </h1>
        </div>

        <div className="rounded-3xl bg-white border border-[#E6E0D3] overflow-hidden">
          <ShopfrontArt pattern={claimShop.patternKey} src={claimShop.shopPhotoUrl} className="w-full h-44" />
          <div className="p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-xl font-bold text-[#1B2620]">
                  {claimShop.name}
                </h2>
                <div className="text-sm text-[#5A6760] flex items-center gap-1 mt-0.5">
                  <MapPin className="w-4 h-4 shrink-0" />
                  <span>
                    {claimShop.sectionName} · {claimShop.marketName}
                  </span>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#92400E] bg-[#FDF3C4] px-3 py-1.5 rounded-xl">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                {claimShop.ownershipStatus === 'unclaimed'
                  ? t.directory.unclaimedLabel
                  : t.directory.pendingLabel}
              </span>
            </div>

            <div className="rounded-2xl bg-[#FDF3C4] p-4 text-sm text-[#1B2620] leading-relaxed">
              {t.directory.claimIntro}
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex items-center gap-2.5 font-medium text-[#1B2620]">
                <CheckCircle2 className="w-5 h-5 text-[#0E532F] shrink-0" />
                <span>{t.directory.claimStep1}</span>
              </div>
              <div className="flex items-center gap-2.5 font-medium text-[#1B2620]">
                <CheckCircle2 className="w-5 h-5 text-[#0E532F] shrink-0" />
                <span>{t.directory.claimStep2}</span>
              </div>
              <div className="flex items-center gap-2.5 font-medium text-[#1B2620]">
                <CheckCircle2 className="w-5 h-5 text-[#0E532F] shrink-0" />
                <span>{t.directory.claimStep3}</span>
              </div>
            </div>

            {!user ? (
              <div className="space-y-3 pt-2">
                <p className="text-sm text-[#5A6760]">{t.directory.signInToClaim}</p>
                <button
                  type="button"
                  onClick={onRequireLogin}
                  className="w-full min-h-[48px] rounded-2xl bg-[#0E532F] hover:bg-[#0A3D22] text-white font-display font-bold text-sm cursor-pointer"
                >
                  {t.account.signIn} / {t.account.register}
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitClaim} className="space-y-4 pt-2 border-t border-[#EFECE4]">
                <label className="space-y-1.5 block">
                  <span className="text-sm font-semibold text-[#1B2620]">{t.account.phone}</span>
                  <input
                    type="tel"
                    value={claimPhone}
                    onChange={(e) => setClaimPhone(e.target.value)}
                    placeholder="08012345678"
                    required
                    className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm tabular-nums text-[#1B2620]"
                  />
                </label>

                <label className="flex items-center gap-2.5 text-sm text-[#1B2620] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={phoneConfirmed}
                    onChange={(e) => setPhoneConfirmed(e.target.checked)}
                    className="w-5 h-5 accent-[#0E532F]"
                  />
                  <span>
                    {lang === 'ha'
                      ? 'Na tabbatar wannan lambar tana da WhatsApp na kasuwanci na.'
                      : 'I confirm this is my active business phone number.'}
                  </span>
                </label>

                <label className="space-y-1.5 block">
                  <span className="text-sm font-semibold text-[#1B2620]">
                    {t.directory.ownershipNoteLabel} *
                  </span>
                  <textarea
                    value={claimNote}
                    onChange={(e) => setClaimNote(e.target.value)}
                    rows={3}
                    required
                    placeholder={t.directory.ownershipNotePlaceholder}
                    className="w-full p-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm text-[#1B2620]"
                  />
                </label>

                {/* Real Browser GPS Evidence */}
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleCaptureGps}
                    className="min-h-[44px] px-4 rounded-2xl bg-[#E7F4EC] text-[#0A3D22] font-semibold text-sm flex items-center gap-2 cursor-pointer"
                  >
                    <LocateFixed className="w-4 h-4" />
                    <span>{t.directory.captureGps}</span>
                  </button>
                  {gps && (
                    <span className="text-xs font-semibold text-[#0E532F] tabular-nums">
                      {t.directory.gpsCaptured}: {gps.lat}, {gps.lng} (±{gps.acc}m)
                    </span>
                  )}
                  {gpsError && <span className="text-xs text-[#92400E]">{gpsError}</span>}
                </div>

                {/* Private Evidence Upload */}
                <div>
                  <input
                    ref={evidenceRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleEvidenceUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => evidenceRef.current?.click()}
                    disabled={uploadingEvidence}
                    className="min-h-[44px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-[#1B2620] font-semibold text-sm flex items-center gap-2 cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-[#0E532F]" />
                    <span>
                      {uploadingEvidence
                        ? t.request.photoUploading
                        : privateFileId
                        ? t.request.photoReady
                        : t.directory.evidenceLabel}
                    </span>
                  </button>
                </div>

                {errorMsg && (
                  <div className="rounded-2xl bg-red-50 border border-red-200 p-3 text-sm text-red-800">
                    {errorMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submittingClaim}
                  className="w-full min-h-[50px] rounded-2xl bg-[#0E532F] hover:bg-[#0A3D22] disabled:opacity-60 text-white font-display font-bold text-base flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ShieldCheck className="w-5 h-5" />
                  <span>{submittingClaim ? t.common.loading : t.directory.submitClaim}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ---------------- CONTRIBUTOR ADD SHOP FORM ----------------
  if (mode === 'add') {
    return (
      <div className="max-w-2xl mx-auto pb-24 lg:pb-12 space-y-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setMode('list');
              setErrorMsg('');
            }}
            className="min-w-[44px] min-h-[44px] rounded-2xl bg-white border border-[#E6E0D3] flex items-center justify-center text-[#1B2620] cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="font-display text-xl font-bold text-[#0A3D22]">
            {t.directory.addShopTitle}
          </h1>
        </div>

        <div className="rounded-2xl bg-[#FDF3C4] border border-[#EED983] p-4 flex items-start gap-2.5 text-sm text-[#1B2620]">
          <AlertTriangle className="w-5 h-5 text-[#92400E] shrink-0 mt-0.5" />
          <span>{t.directory.addShopWarning}</span>
        </div>

        <form
          onSubmit={handleAddShop}
          className="rounded-3xl bg-white border border-[#E6E0D3] p-5 sm:p-6 space-y-4"
        >
          <label className="space-y-1.5 block">
            <span className="text-sm font-semibold text-[#1B2620]">{t.directory.shopName} *</span>
            <input
              type="text"
              required
              value={addName}
              onChange={(e) => setAddName(e.target.value)}
              placeholder={lang === 'ha' ? 'Misali: Shagon Alhaji Garba' : 'Example: Alhaji Garba Textiles'}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm text-[#1B2620]"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5 block">
              <span className="text-sm font-semibold text-[#1B2620]">{t.directory.section} *</span>
              <select
                value={addSectionId}
                onChange={(e) => setAddSectionId(e.target.value)}
                className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm text-[#1B2620]"
              >
                {data.sections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {lang === 'ha' ? s.nameHa : s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5 block">
              <span className="text-sm font-semibold text-[#1B2620]">{t.directory.street}</span>
              <input
                type="text"
                value={addStreet}
                onChange={(e) => setAddStreet(e.target.value)}
                placeholder={lang === 'ha' ? 'Lamba 12' : 'Shop #12'}
                className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm text-[#1B2620]"
              />
            </label>
          </div>

          <div className="space-y-2">
            <div className="text-sm font-semibold text-[#1B2620]">{t.directory.categories} *</div>
            <div className="flex flex-wrap gap-2">
              {data.categories.map((cat) => {
                const active = addCategories.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleToggleAddCategory(cat.id)}
                    className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                      active
                        ? 'bg-[#0E532F] border-[#0E532F] text-white'
                        : 'bg-[#F7F5EE] border-[#E2DDD0] text-[#1B2620]'
                    }`}
                  >
                    {lang === 'ha' ? cat.nameHa.split('/')[0].trim() : cat.nameEn.split('/')[0].trim()}
                  </button>
                );
              })}
            </div>
          </div>

          {!user && (
            <label className="space-y-1.5 block">
              <span className="text-sm font-semibold text-[#1B2620]">
                {t.directory.contributorName}
              </span>
              <input
                type="text"
                value={addContributorName}
                onChange={(e) => setAddContributorName(e.target.value)}
                className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm text-[#1B2620]"
              />
            </label>
          )}

          <label className="space-y-1.5 block">
            <span className="text-sm font-semibold text-[#1B2620]">{t.directory.note}</span>
            <textarea
              value={addNote}
              onChange={(e) => setAddNote(e.target.value)}
              rows={2}
              className="w-full p-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm text-[#1B2620]"
            />
          </label>

          {errorMsg && (
            <div className="rounded-2xl bg-red-50 border border-red-200 p-3 text-sm text-red-800">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={savingShop || addCategories.length === 0}
            className="w-full min-h-[50px] rounded-2xl bg-[#0E532F] hover:bg-[#0A3D22] disabled:opacity-60 text-white font-display font-bold text-base cursor-pointer"
          >
            {savingShop ? t.common.loading : t.directory.saveShop}
          </button>
        </form>
      </div>
    );
  }

  // ---------------- SHOP DIRECTORY LIST ----------------
  return (
    <div className="space-y-5 pb-24 lg:pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0A3D22]">
            {t.directory.title}
          </h1>
          <p className="text-sm text-[#5A6760]">{t.directory.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => setMode('add')}
          className="self-start sm:self-auto min-h-[44px] px-4 rounded-2xl bg-[#0E532F] hover:bg-[#0A3D22] text-white font-display font-bold text-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>{t.directory.addShopBtn}</span>
        </button>
      </div>

      {feedback && (
        <div className="rounded-2xl bg-[#E7F4EC] border border-[#C6E4D1] p-4 text-sm font-semibold text-[#0A3D22]">
          {feedback}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-4 text-sm font-medium text-red-800">
          {errorMsg}
        </div>
      )}

      {/* Search & Filters */}
      <div className="rounded-3xl bg-white border border-[#E6E0D3] p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <label className="md:col-span-6 relative block">
            <Search className="w-4 h-4 text-[#5A6760] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.directory.searchPlaceholder}
              className="w-full min-h-[44px] pl-10 pr-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm text-[#1B2620]"
            />
          </label>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="md:col-span-3 min-h-[44px] px-3 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm text-[#1B2620]"
          >
            <option value="">{t.request.categoryLabel}</option>
            {data.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {lang === 'ha' ? c.nameHa : c.nameEn}
              </option>
            ))}
          </select>
          <select
            value={sectionId}
            onChange={(e) => setSectionId(e.target.value)}
            className="md:col-span-3 min-h-[44px] px-3 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm text-[#1B2620]"
          >
            <option value="">{t.directory.section}</option>
            {data.sections.map((s) => (
              <option key={s.id} value={s.id}>
                {lang === 'ha' ? s.nameHa : s.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: t.directory.filterAll },
              { id: 'verified', label: t.directory.filterVerified },
              { id: 'unclaimed', label: t.directory.filterUnclaimed },
              { id: 'pending', label: t.directory.filterPending },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                statusFilter === tab.id
                  ? 'bg-[#0E532F] text-white'
                  : 'bg-[#F7F5EE] text-[#4B5A52] hover:bg-[#EAE5D8]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Shops Grid */}
      {loading ? (
        <div className="rounded-3xl bg-white border border-[#E6E0D3] p-8 text-center text-sm text-[#5A6760]">
          {t.common.loading}
        </div>
      ) : shops.length === 0 ? (
        <div className="rounded-3xl bg-white border border-[#E6E0D3] p-8 text-center text-sm text-[#5A6760]">
          {t.directory.empty}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {shops.map((shop) => {
            const isVerified =
              shop.ownershipStatus === 'claimed' && shop.verificationStatus === 'verified';
            const isPending = shop.verificationStatus === 'pending_verification';
            return (
              <div
                key={shop.id}
                className="rounded-3xl bg-white border border-[#E6E0D3] overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <ShopfrontArt pattern={shop.patternKey} src={shop.shopPhotoUrl} className="w-full h-32" />
                  <div className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display font-bold text-base text-[#1B2620] leading-snug">
                        {shop.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() => handleReportShop(shop)}
                        className="p-1.5 text-[#8A958E] hover:text-red-700 cursor-pointer shrink-0"
                        title="Report"
                        aria-label="Report"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="text-xs text-[#5A6760] flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {shop.sectionName} · {shop.streetAddress}
                      </span>
                    </div>

                    <div className="text-xs font-semibold flex items-center gap-1.5">
                      {isVerified ? (
                        <span className="inline-flex items-center gap-1 text-[#0E532F]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {t.directory.verifiedLabel}
                        </span>
                      ) : isPending ? (
                        <span className="inline-flex items-center gap-1 text-[#92400E]">
                          <Clock className="w-3.5 h-3.5" />
                          {t.directory.pendingLabel}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#92400E]">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {t.directory.unclaimedLabel}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-[#4B5A52] line-clamp-2 leading-relaxed">
                      {lang === 'ha' ? shop.descriptionHa : shop.descriptionEn}
                    </p>
                  </div>
                </div>

                <div className="px-4 pb-4 pt-2 flex gap-2">
                  {isVerified ? (
                    <button
                      type="button"
                      onClick={() =>
                        onStartRequest({ categoryId: shop.categoryIds[0] })
                      }
                      className="flex-1 min-h-[42px] rounded-xl bg-[#E7F4EC] hover:bg-[#D5ECDD] text-[#0A3D22] font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Store className="w-4 h-4" />
                      <span>{t.nav.newRequest}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={shop.hasPendingClaim && isPending}
                      onClick={() => {
                        setClaimShop(shop);
                        setMode('claim');
                        setErrorMsg('');
                      }}
                      className="flex-1 min-h-[42px] rounded-xl bg-[#0E532F] hover:bg-[#0A3D22] disabled:bg-[#E2DDD0] disabled:text-[#5A6760] text-white font-semibold text-xs cursor-pointer"
                    >
                      {shop.hasPendingClaim && isPending
                        ? t.directory.claimAlreadyPending
                        : t.directory.claimShopBtn}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
