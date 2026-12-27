import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  Inbox,
  MapPin,
  MessageCircle,
  Phone,
  Send,
  ShieldAlert,
  ShieldCheck,
  Store,
} from 'lucide-react';
import type { Language, RequestDTO, SafeUser, ShopDTO } from '../types.ts';
import { formatRelativeTime, getCopy } from '../lib/i18n.ts';
import { ApiError, apiFetch, compressImageFile, makeIdempotencyKey } from '../lib/api.ts';
import { FabricSwatch, ShopfrontArt } from './FabricArtwork.tsx';

interface SellerMatchedRequest extends RequestDTO {
  myResponse: {
    id: string;
    matchType: 'exact' | 'alternative';
    priceNgn: number;
    priceUnit: string;
    availableQty: number;
    qtyUnit: string;
    description: string;
    additionalMessage?: string;
    productImageUrl?: string;
    status: string;
  } | null;
  isSelectedForMe: boolean;
  expired: boolean;
}

interface SellerDashboardData {
  shops: ShopDTO[];
  verifiedShopIds: string[];
  matchedRequests: SellerMatchedRequest[];
  stats: {
    requestsMatched: number;
    responsesSent: number;
    selectedCount: number;
    shopViews: number;
  };
}

interface SellerViewProps {
  lang: Language;
  user: SafeUser | null;
  onRequireLogin: () => void;
  onOpenDirectory: () => void;
}

export function SellerView({
  lang,
  user,
  onRequireLogin,
  onOpenDirectory,
}: SellerViewProps) {
  const t = getCopy(lang);
  const [dashboard, setDashboard] = useState<SellerDashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeRequest, setActiveRequest] = useState<SellerMatchedRequest | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [feedback, setFeedback] = useState('');
  const [revealedBuyer, setRevealedBuyer] = useState<Record<string, { buyerName: string; phone?: string; whatsappUrl?: string | null }>>({});

  // Response form state
  const [matchType, setMatchType] = useState<'exact' | 'alternative'>('exact');
  const [priceNgn, setPriceNgn] = useState('3500');
  const [priceUnit, setPriceUnit] = useState('yard');
  const [availableQty, setAvailableQty] = useState('30');
  const [message, setMessage] = useState('');
  const [productImageUrl, setProductImageUrl] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await apiFetch<SellerDashboardData>('/api/seller/dashboard');
      setDashboard(res);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(lang === 'ha' ? err.messageHa || err.message : err.messageEn || err.message);
      } else {
        setErrorMsg(t.common.offlineHint);
      }
    } finally {
      setLoading(false);
    }
  }, [user, lang, t.common.offlineHint]);

  useEffect(() => {
    load();
  }, [load]);

  const openRespondForm = (req: SellerMatchedRequest) => {
    setActiveRequest(req);
    setMatchType(req.myResponse?.matchType || 'exact');
    setPriceNgn(req.myResponse ? String(req.myResponse.priceNgn) : '3500');
    setPriceUnit(req.myResponse?.priceUnit || 'yard');
    setAvailableQty(req.myResponse ? String(req.myResponse.availableQty) : String(req.quantity));
    setMessage(req.myResponse?.additionalMessage || '');
    setProductImageUrl(req.myResponse?.productImageUrl);
    setErrorMsg('');
    setFeedback('');
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const compressed = await compressImageFile(file, 960, 0.78);
      const res = await apiFetch<{ url: string }>('/api/uploads/public', {
        method: 'POST',
        body: JSON.stringify({ dataUrl: compressed }),
      });
      setProductImageUrl(res.url);
    } catch {
      setErrorMsg(t.common.offlineHint);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRequest || !dashboard) return;
    const shopId = dashboard.verifiedShopIds[0];
    if (!shopId) {
      setErrorMsg(t.seller.pendingNotice);
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      if (activeRequest.myResponse) {
        await apiFetch(`/api/seller/responses/${activeRequest.myResponse.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            matchType,
            priceNgn: Number(priceNgn),
            availableQty: Number(availableQty),
            additionalMessage: message.trim() || undefined,
          }),
        });
      } else {
        await apiFetch('/api/seller/responses', {
          method: 'POST',
          idempotencyKey: makeIdempotencyKey(),
          body: JSON.stringify({
            requestId: activeRequest.id,
            shopId,
            matchType,
            priceNgn: Number(priceNgn),
            priceUnit,
            availableQty: Number(availableQty),
            qtyUnit: activeRequest.unit,
            description:
              message.trim() ||
              (matchType === 'exact' ? 'Ainihin irin wannan audugar ne.' : 'Makamanciyar auduga mai kyau.'),
            additionalMessage: message.trim() || undefined,
            productImageUrl,
          }),
        });
      }
      setFeedback(t.seller.offerSent);
      setActiveRequest(null);
      await load();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(lang === 'ha' ? err.messageHa || err.message : err.messageEn || err.message);
      } else {
        setErrorMsg(t.common.errorGeneric);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdraw = async (responseId: string) => {
    try {
      await apiFetch(`/api/seller/responses/${responseId}`, {
        method: 'PATCH',
        body: JSON.stringify({ withdraw: true }),
      });
      setFeedback(t.seller.withdrawConfirm);
      await load();
    } catch {
      setErrorMsg(t.common.errorGeneric);
    }
  };

  const handleRevealBuyer = async (requestId: string) => {
    try {
      const info = await apiFetch<{ buyerName: string; phone?: string; whatsappUrl?: string | null }>(
        `/api/seller/requests/${requestId}/buyer-contact`,
        { method: 'POST' }
      );
      setRevealedBuyer((prev) => ({ ...prev, [requestId]: info }));
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(lang === 'ha' ? err.messageHa || err.message : err.messageEn || err.message);
      } else {
        setErrorMsg(t.common.errorGeneric);
      }
    }
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto pb-24 lg:pb-12">
        <div className="rounded-3xl bg-white border border-[#E6E0D3] p-8 text-center space-y-4">
          <span className="w-16 h-16 rounded-2xl bg-[#E7F4EC] text-[#0E532F] flex items-center justify-center mx-auto">
            <Store className="w-8 h-8" />
          </span>
          <h1 className="font-display text-2xl font-bold text-[#0A3D22]">
            {t.seller.title}
          </h1>
          <p className="text-sm text-[#5A6760]">{t.seller.loginRequired}</p>
          <button
            type="button"
            onClick={onRequireLogin}
            className="w-full min-h-[48px] rounded-2xl bg-[#0E532F] hover:bg-[#0A3D22] text-white font-display font-bold text-sm cursor-pointer"
          >
            {t.account.signIn} / {t.account.register}
          </button>
        </div>
      </div>
    );
  }

  // ---------------- RESPOND FORM (modeled on screenshot 6) ----------------
  if (activeRequest) {
    return (
      <div className="max-w-2xl mx-auto pb-24 lg:pb-12 space-y-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setActiveRequest(null)}
            className="min-w-[44px] min-h-[44px] rounded-2xl bg-white border border-[#E6E0D3] flex items-center justify-center text-[#1B2620] cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="font-display text-xl font-bold text-[#0A3D22]">
            {t.seller.respondTitle}
          </h1>
        </div>

        <div className="rounded-2xl bg-[#E7F4EC] p-4 flex items-center gap-3.5">
          <FabricSwatch pattern={activeRequest.patternKey} className="w-16 h-16 rounded-2xl" />
          <div className="min-w-0">
            <div className="font-display font-bold text-sm text-[#0A3D22]">
              {lang === 'ha' ? activeRequest.categoryNameHa : activeRequest.categoryNameEn}
            </div>
            <div className="text-xs text-[#36423B] mt-0.5">{activeRequest.description}</div>
            <div className="text-xs font-semibold text-[#0E532F] mt-1 tabular-nums">
              {activeRequest.quantity} {activeRequest.unit} · {activeRequest.requestCode}
            </div>
          </div>
        </div>

        <form
          onSubmit={handleSubmitOffer}
          className="rounded-3xl bg-white border border-[#E6E0D3] p-5 sm:p-6 space-y-5"
        >
          {/* Exact vs Alternative Segmented Toggle */}
          <div className="space-y-2">
            <div className="text-sm font-semibold text-[#1B2620]">{t.seller.matchTypeLabel}</div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setMatchType('exact')}
                className={`min-h-[48px] rounded-2xl font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  matchType === 'exact'
                    ? 'bg-[#0E532F] text-white'
                    : 'bg-[#F7F5EE] text-[#4B5A52] border border-[#E2DDD0]'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{t.seller.exact}</span>
              </button>
              <button
                type="button"
                onClick={() => setMatchType('alternative')}
                className={`min-h-[48px] rounded-2xl font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  matchType === 'alternative'
                    ? 'bg-[#0E532F] text-white'
                    : 'bg-[#F7F5EE] text-[#4B5A52] border border-[#E2DDD0]'
                }`}
              >
                <span>{t.seller.alternative}</span>
              </button>
            </div>
          </div>

          {/* Product Photo Upload */}
          <div className="space-y-2">
            <div className="text-sm font-semibold text-[#1B2620]">{t.seller.productPhoto}</div>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handlePhotoUpload}
              className="hidden"
            />
            {productImageUrl ? (
              <img
                src={productImageUrl}
                alt="Product"
                className="w-full h-44 object-cover rounded-2xl border border-[#E6E0D3]"
              />
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="w-full min-h-[96px] rounded-2xl border-2 border-dashed border-[#CBD4CE] bg-[#F7F5EE] flex flex-col items-center justify-center gap-1.5 text-sm font-semibold text-[#1B2620] cursor-pointer"
              >
                <Camera className="w-6 h-6 text-[#0E532F]" />
                <span>{uploading ? t.request.photoUploading : t.request.photoHint}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <label className="space-y-1.5 block">
              <span className="text-sm font-semibold text-[#1B2620]">{t.seller.priceLabel} *</span>
              <input
                type="number"
                min="1"
                required
                value={priceNgn}
                onChange={(e) => setPriceNgn(e.target.value)}
                className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm font-bold tabular-nums text-[#1B2620]"
              />
            </label>
            <label className="space-y-1.5 block">
              <span className="text-sm font-semibold text-[#1B2620]">{t.request.unitLabel}</span>
              <select
                value={priceUnit}
                onChange={(e) => setPriceUnit(e.target.value)}
                className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm text-[#1B2620]"
              >
                <option value="yard">{t.common.yard}</option>
                <option value="meter">Meter</option>
                <option value="piece">{t.common.pieces}</option>
              </select>
            </label>
          </div>

          <label className="space-y-1.5 block">
            <span className="text-sm font-semibold text-[#1B2620]">{t.seller.qtyLabel} *</span>
            <input
              type="number"
              min="1"
              required
              value={availableQty}
              onChange={(e) => setAvailableQty(e.target.value)}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm font-semibold tabular-nums text-[#1B2620]"
            />
          </label>

          <label className="space-y-1.5 block">
            <span className="text-sm font-semibold text-[#1B2620]">{t.seller.messageLabel}</span>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value.slice(0, 200))}
              rows={2}
              placeholder={t.seller.messagePlaceholder}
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
            disabled={submitting || uploading}
            className="w-full min-h-[52px] rounded-2xl bg-[#0E532F] hover:bg-[#0A3D22] disabled:opacity-60 text-white font-display font-bold text-base flex items-center justify-center gap-2 cursor-pointer"
          >
            <Send className="w-5 h-5" />
            <span>{submitting ? t.common.loading : t.seller.sendOffer}</span>
          </button>
        </form>
      </div>
    );
  }

  // ---------------- SELLER DASHBOARD (modeled on screenshot 5) ----------------
  const primaryShop = dashboard?.shops[0];
  const isVerifiedSeller = (dashboard?.verifiedShopIds.length ?? 0) > 0;

  return (
    <div className="space-y-6 pb-24 lg:pb-12 max-w-4xl mx-auto">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-[#0A3D22]">{t.seller.title}</h1>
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

      {loading ? (
        <div className="rounded-3xl bg-white border border-[#E6E0D3] p-8 text-center text-sm text-[#5A6760]">
          {t.common.loading}
        </div>
      ) : !primaryShop ? (
        <div className="rounded-3xl bg-white border border-[#E6E0D3] p-8 text-center space-y-4">
          <p className="text-sm text-[#5A6760] max-w-md mx-auto">{t.seller.noShopNotice}</p>
          <button
            type="button"
            onClick={onOpenDirectory}
            className="min-h-[46px] px-6 rounded-2xl bg-[#0E532F] text-white font-display font-bold text-sm cursor-pointer"
          >
            {t.directory.title}
          </button>
        </div>
      ) : (
        <>
          {/* Shop Identity Card */}
          <div className="rounded-3xl bg-white border border-[#E6E0D3] overflow-hidden grid grid-cols-1 sm:grid-cols-12">
            <div className="sm:col-span-4">
              <ShopfrontArt pattern={primaryShop.patternKey} src={primaryShop.shopPhotoUrl} className="w-full h-full min-h-[140px]" />
            </div>
            <div className="sm:col-span-8 p-5 flex flex-col justify-center space-y-1.5">
              <h2 className="font-display text-xl font-bold text-[#1B2620]">{primaryShop.name}</h2>
              <div className="text-xs font-bold flex items-center gap-1.5">
                {isVerifiedSeller ? (
                  <span className="inline-flex items-center gap-1 text-[#0E532F]">
                    <CheckCircle2 className="w-4 h-4" />
                    {t.directory.verifiedLabel}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[#92400E]">
                    <Clock className="w-4 h-4" />
                    {t.directory.pendingLabel}
                  </span>
                )}
              </div>
              <div className="text-sm text-[#5A6760] flex items-center gap-1">
                <MapPin className="w-4 h-4 shrink-0" />
                <span>
                  {primaryShop.sectionName} · {primaryShop.marketName}
                </span>
              </div>
            </div>
          </div>

          {!isVerifiedSeller && (
            <div className="rounded-2xl bg-[#FDF3C4] border border-[#EED983] p-4 flex items-start gap-2.5 text-sm text-[#1B2620]">
              <ShieldAlert className="w-5 h-5 text-[#92400E] shrink-0 mt-0.5" />
              <span>{t.seller.pendingNotice}</span>
            </div>
          )}

          {/* 4 Metric Tiles */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <div className="rounded-2xl bg-[#E7F4EC] p-4 text-center space-y-1">
              <Inbox className="w-5 h-5 text-[#0E532F] mx-auto" />
              <div className="font-display text-2xl font-bold text-[#0A3D22] tabular-nums">
                {dashboard?.stats.requestsMatched ?? 0}
              </div>
              <div className="text-xs font-medium text-[#36423B]">{t.seller.metricRequests}</div>
            </div>
            <div className="rounded-2xl bg-[#DBEAFE]/60 p-4 text-center space-y-1">
              <Send className="w-5 h-5 text-[#1D4ED8] mx-auto" />
              <div className="font-display text-2xl font-bold text-[#1E3A8A] tabular-nums">
                {dashboard?.stats.responsesSent ?? 0}
              </div>
              <div className="text-xs font-medium text-[#1E3A8A]">{t.seller.metricResponses}</div>
            </div>
            <div className="rounded-2xl bg-[#E7F4EC] p-4 text-center space-y-1">
              <CheckCircle2 className="w-5 h-5 text-[#0E532F] mx-auto" />
              <div className="font-display text-2xl font-bold text-[#0A3D22] tabular-nums">
                {dashboard?.stats.selectedCount ?? 0}
              </div>
              <div className="text-xs font-medium text-[#36423B]">{t.seller.metricSelected}</div>
            </div>
            <div className="rounded-2xl bg-[#E0E7FF]/60 p-4 text-center space-y-1">
              <Eye className="w-5 h-5 text-[#3730A3] mx-auto" />
              <div className="font-display text-2xl font-bold text-[#312E81] tabular-nums">
                {dashboard?.stats.shopViews ?? 0}
              </div>
              <div className="text-xs font-medium text-[#312E81]">{t.seller.metricViews}</div>
            </div>
          </div>

          {/* Anonymous Buyer Notice */}
          <div className="text-xs text-[#5A6760] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#0E532F] shrink-0" />
            <span>{t.seller.buyerAnonymous}</span>
          </div>

          {/* Matched Requests */}
          <section className="space-y-3">
            <h2 className="font-display text-lg font-bold text-[#0A3D22]">
              {t.seller.newRequests}
            </h2>
            {(dashboard?.matchedRequests.length ?? 0) === 0 ? (
              <div className="rounded-3xl bg-white border border-[#E6E0D3] p-8 text-center text-sm text-[#5A6760]">
                {t.seller.noRequestsYet}
              </div>
            ) : (
              <div className="space-y-3">
                {dashboard?.matchedRequests.map((req) => {
                  const revealed = revealedBuyer[req.id];
                  return (
                    <div
                      key={req.id}
                      className="rounded-3xl bg-white border border-[#E6E0D3] p-5 space-y-3.5"
                    >
                      <div className="flex items-start gap-3.5">
                        {req.referenceImageUrl ? (
                          <img
                            src={req.referenceImageUrl}
                            alt={req.description}
                            className="w-16 h-16 rounded-2xl object-cover shrink-0"
                          />
                        ) : (
                          <FabricSwatch pattern={req.patternKey} className="w-16 h-16 rounded-2xl" />
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="font-display font-bold text-sm text-[#0A3D22]">
                            {lang === 'ha' ? req.categoryNameHa : req.categoryNameEn} ·{' '}
                            <span className="tabular-nums text-[#5A6760] font-normal">
                              {req.requestCode}
                            </span>
                          </div>
                          <p className="text-sm text-[#1B2620]">{req.description}</p>
                          <div className="text-xs text-[#5A6760] tabular-nums">
                            {req.quantity} {req.unit} · {req.marketName} ·{' '}
                            {formatRelativeTime(req.createdAt, lang)}
                          </div>
                        </div>
                      </div>

                      {req.isSelectedForMe ? (
                        <div className="rounded-2xl bg-[#E7F4EC] p-4 space-y-2">
                          <div className="font-display font-bold text-sm text-[#0A3D22]">
                            {t.results.selected}!
                          </div>
                          {revealed ? (
                            <div className="flex flex-wrap gap-2.5">
                              {revealed.whatsappUrl && (
                                <a
                                  href={revealed.whatsappUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="min-h-[42px] px-4 rounded-xl bg-[#0E532F] text-white text-xs font-bold flex items-center gap-1.5"
                                >
                                  <MessageCircle className="w-4 h-4" />
                                  <span>{t.results.chatWhatsapp}</span>
                                </a>
                              )}
                              {revealed.phone && (
                                <a
                                  href={`tel:${revealed.phone}`}
                                  className="min-h-[42px] px-4 rounded-xl bg-white text-[#1B2620] text-xs font-bold flex items-center gap-1.5 tabular-nums"
                                >
                                  <Phone className="w-4 h-4" />
                                  <span>{revealed.phone}</span>
                                </a>
                              )}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleRevealBuyer(req.id)}
                              className="min-h-[42px] px-4 rounded-xl bg-[#0E532F] text-white text-xs font-bold cursor-pointer"
                            >
                              {t.seller.viewBuyerContact}
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2.5">
                          <button
                            type="button"
                            onClick={() => openRespondForm(req)}
                            disabled={req.expired}
                            className="flex-1 min-h-[46px] px-4 rounded-2xl bg-[#0E532F] hover:bg-[#0A3D22] disabled:opacity-50 text-white font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <Send className="w-4 h-4" />
                            <span>
                              {req.myResponse ? t.seller.updateBtn : t.seller.respondBtn}
                            </span>
                          </button>
                          {req.myResponse && (
                            <button
                              type="button"
                              onClick={() => handleWithdraw(req.myResponse!.id)}
                              className="min-h-[46px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-[#5A6760] hover:text-red-700 font-semibold text-sm cursor-pointer"
                            >
                              {t.seller.withdrawBtn}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
