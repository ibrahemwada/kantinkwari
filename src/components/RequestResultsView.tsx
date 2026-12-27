import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { Language, RequestDTO, SellerResponseDTO } from '../types.ts';
import { getCopy } from '../lib/i18n.ts';
import { ApiError, apiFetch } from '../lib/api.ts';
import { FabricSwatch } from './FabricArtwork.tsx';

interface RequestResultsViewProps {
  lang: Language;
  code: string;
  token: string;
  onBack: () => void;
}

export function RequestResultsView({
  lang,
  code,
  token,
  onBack,
}: RequestResultsViewProps) {
  const t = getCopy(lang);
  const [requestRow, setRequestRow] = useState<RequestDTO | null>(null);
  const [responses, setResponses] = useState<SellerResponseDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [shareConsent, setShareConsent] = useState(true);
  const [selectingId, setSelectingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await apiFetch<{
        request: RequestDTO;
        responses: SellerResponseDTO[];
      }>(`/api/requests/lookup?code=${encodeURIComponent(code)}`, {
        headers: token ? { 'X-Guest-Token': token } : undefined,
      });
      setRequestRow(res.request);
      setResponses(res.responses);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(lang === 'ha' ? err.messageHa || err.message : err.messageEn || err.message);
      } else {
        setErrorMsg(t.common.offlineHint);
      }
    } finally {
      setLoading(false);
    }
  }, [code, token, lang, t.common.offlineHint]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSelect = async (responseId: string) => {
    if (!requestRow) return;
    setSelectingId(responseId);
    setFeedback('');
    try {
      await apiFetch(`/api/requests/${requestRow.id}/select-seller`, {
        method: 'POST',
        headers: token ? { 'X-Guest-Token': token } : undefined,
        body: JSON.stringify({
          responseId,
          guestToken: token,
          shareBuyerContact: shareConsent,
        }),
      });
      setFeedback(
        lang === 'ha'
          ? 'An zaɓi mai sayarwa! Yanzu za ka iya tuntuɓarsa ta WhatsApp.'
          : 'Seller selected! You can now contact them directly on WhatsApp.'
      );
      await load();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(lang === 'ha' ? err.messageHa || err.message : err.messageEn || err.message);
      } else {
        setErrorMsg(t.common.offlineHint);
      }
    } finally {
      setSelectingId(null);
    }
  };

  const handleUpdateStatus = async (nextStatus: 'fulfilled' | 'cancelled') => {
    if (!requestRow) return;
    try {
      await apiFetch(`/api/requests/${requestRow.id}/status`, {
        method: 'POST',
        headers: token ? { 'X-Guest-Token': token } : undefined,
        body: JSON.stringify({ status: nextStatus, guestToken: token }),
      });
      await load();
    } catch {
      setErrorMsg(t.common.errorGeneric);
    }
  };

  return (
    <div className="max-w-3xl mx-auto pb-24 lg:pb-12 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-w-[44px] min-h-[44px] rounded-2xl bg-white border border-[#E6E0D3] flex items-center justify-center text-[#1B2620] shrink-0 cursor-pointer"
            aria-label={t.results.back}
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-xl font-bold text-[#0A3D22] truncate">
              {t.results.title}
            </h1>
            <div className="text-xs text-[#5A6760] tabular-nums">{code}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={load}
          className="min-h-[42px] px-3.5 rounded-2xl bg-white border border-[#E6E0D3] text-xs font-semibold text-[#0E532F] flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <RefreshCw className="w-4 h-4" />
          <span>{t.results.refresh}</span>
        </button>
      </div>

      {loading ? (
        <div className="rounded-3xl bg-white border border-[#E6E0D3] p-8 text-center text-sm text-[#5A6760]">
          {t.common.loading}
        </div>
      ) : errorMsg ? (
        <div className="rounded-3xl bg-red-50 border border-red-200 p-6 text-sm font-medium text-red-800">
          {errorMsg}
        </div>
      ) : (
        requestRow && (
          <>
            {/* Green Summary Banner (like screenshot 3) */}
            <div className="rounded-2xl bg-[#E7F4EC] border border-[#C6E4D1] p-4 flex items-center gap-3">
              <span className="w-9 h-9 rounded-full bg-[#0E532F] text-white flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <div className="font-display font-bold text-sm text-[#0A3D22] tabular-nums">
                  {t.results.responsesFrom} {responses.length}
                </div>
                <div className="text-xs text-[#4B5A52] truncate mt-0.5">
                  {requestRow.description} · {requestRow.quantity} {requestRow.unit}
                </div>
              </div>
            </div>

            {feedback && (
              <div className="rounded-2xl bg-[#FDF3C4] border border-[#EED983] p-4 text-sm font-semibold text-[#1B2620]">
                {feedback}
              </div>
            )}

            {/* Privacy Consent Toggle before choosing a seller */}
            {!requestRow.selectedResponseId && responses.length > 0 && (
              <label className="rounded-2xl bg-white border border-[#E6E0D3] p-4 flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={shareConsent}
                  onChange={(e) => setShareConsent(e.target.checked)}
                  className="mt-0.5 w-5 h-5 accent-[#0E532F] shrink-0"
                />
                <div className="text-xs space-y-0.5">
                  <div className="font-semibold text-[#1B2620]">
                    {t.results.sharePhoneConsent}
                  </div>
                  <div className="text-[#5A6760] flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#0E532F] shrink-0" />
                    <span>{t.results.privacyNote}</span>
                  </div>
                </div>
              </label>
            )}

            {/* Responses List */}
            {responses.length === 0 ? (
              <div className="rounded-3xl bg-white border border-[#E6E0D3] p-8 text-center space-y-2">
                <h2 className="font-display text-lg font-bold text-[#0A3D22]">
                  {t.results.noResponsesTitle}
                </h2>
                <p className="text-sm text-[#5A6760] max-w-md mx-auto">
                  {t.results.noResponsesBody}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {responses.map((resp) => (
                  <div
                    key={resp.id}
                    className={`rounded-3xl bg-white border p-5 space-y-4 ${
                      resp.isSelected
                        ? 'border-[#0E532F] ring-2 ring-[#0E532F]/15'
                        : 'border-[#E6E0D3]'
                    }`}
                  >
                    <div className="flex items-start gap-4">
                      {resp.productImageUrl ? (
                        <img
                          src={resp.productImageUrl}
                          alt={resp.description}
                          className="w-24 h-24 rounded-2xl object-cover shrink-0 border border-[#E6E0D3]"
                        />
                      ) : (
                        <FabricSwatch
                          pattern={resp.shop?.patternKey ?? requestRow.patternKey}
                          className="w-24 h-24 rounded-2xl"
                        />
                      )}

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <h3 className="font-display font-bold text-base text-[#1B2620]">
                            {resp.shop?.name ?? 'Kwari Trader'}
                          </h3>
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0E532F]">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            {t.results.verified}
                          </span>
                        </div>

                        <div className="font-display text-xl font-bold text-[#B91C1C] tabular-nums">
                          ₦{resp.priceNgn.toLocaleString('en-NG')}{' '}
                          <span className="text-xs font-medium text-[#5A6760]">
                            / {resp.priceUnit}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#4B5A52]">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Package className="w-3.5 h-3.5 text-[#5A6760]" />
                            {t.results.available}: {resp.availableQty} {resp.qtyUnit}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-[#5A6760]" />
                            {resp.shop?.sectionName || 'Kwari Market'}
                          </span>
                          <span className="font-semibold text-[#0E532F]">
                            {resp.matchType === 'exact'
                              ? t.results.exactMatch
                              : t.results.alternativeMatch}
                          </span>
                        </div>
                      </div>
                    </div>

                    <p className="text-sm text-[#36423B] leading-relaxed">{resp.description}</p>
                    {resp.additionalMessage && (
                      <p className="text-xs text-[#5A6760] italic">{resp.additionalMessage}</p>
                    )}

                    {/* Action Area */}
                    {resp.isSelected ? (
                      <div className="space-y-3 pt-1">
                        <div className="text-xs font-bold text-[#0E532F] flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{t.results.selected}</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {resp.contact?.whatsappUrl && (
                            <a
                              href={resp.contact.whatsappUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[48px] px-4 rounded-2xl bg-[#0E532F] hover:bg-[#0A3D22] text-white font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors"
                            >
                              <MessageCircle className="w-5 h-5" />
                              <span>{t.results.chatWhatsapp}</span>
                            </a>
                          )}
                          {resp.contact?.phone && (
                            <a
                              href={`tel:${resp.contact.phone}`}
                              className="min-h-[48px] px-4 rounded-2xl bg-[#F7F5EE] hover:bg-[#EAE5D8] border border-[#DCD6C6] text-[#1B2620] font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors"
                            >
                              <Phone className="w-4 h-4" />
                              <span className="tabular-nums">{resp.contact.phone}</span>
                            </a>
                          )}
                        </div>
                      </div>
                    ) : !requestRow.selectedResponseId ? (
                      <button
                        type="button"
                        disabled={selectingId === resp.id}
                        onClick={() => handleSelect(resp.id)}
                        className="w-full min-h-[48px] rounded-2xl bg-[#0E532F] hover:bg-[#0A3D22] disabled:opacity-60 text-white font-display font-bold text-sm transition-colors cursor-pointer"
                      >
                        {selectingId === resp.id ? t.common.loading : t.results.chooseThis}
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            )}

            {/* Complete / Cancel Controls */}
            {requestRow.status !== 'fulfilled' && requestRow.status !== 'cancelled' && (
              <div className="flex flex-wrap gap-3 pt-2">
                {requestRow.status === 'seller_selected' && (
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus('fulfilled')}
                    className="min-h-[44px] px-5 rounded-2xl bg-[#E7F4EC] text-[#0A3D22] font-semibold text-sm cursor-pointer"
                  >
                    {t.results.markFulfilled}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleUpdateStatus('cancelled')}
                  className="min-h-[44px] px-5 rounded-2xl bg-white border border-[#E6E0D3] text-[#5A6760] hover:text-red-700 font-semibold text-sm cursor-pointer"
                >
                  {t.results.cancelRequest}
                </button>
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}
