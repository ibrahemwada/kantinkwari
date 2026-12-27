import { useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  MapPin,
  Phone,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  BootstrapData,
  GuestRequestCredential,
  Language,
  RequestDTO,
} from '../types.ts';
import { getCopy } from '../lib/i18n.ts';
import { ApiError, apiFetch, compressImageFile, makeIdempotencyKey } from '../lib/api.ts';

const COLOR_OPTIONS = [
  { id: 'blue', labelHa: 'Shudi', labelEn: 'Blue', hex: '#1D4ED8' },
  { id: 'purple', labelHa: 'Shunayya', labelEn: 'Purple', hex: '#7E22CE' },
  { id: 'red', labelHa: 'Ja', labelEn: 'Red', hex: '#B91C1C' },
  { id: 'green', labelHa: 'Kore', labelEn: 'Green', hex: '#0E532F' },
  { id: 'gold', labelHa: 'Zinariya', labelEn: 'Gold', hex: '#D97706' },
  { id: 'white', labelHa: 'Fari', labelEn: 'White', hex: '#F5F5F0' },
  { id: 'black', labelHa: 'Baƙi', labelEn: 'Black', hex: '#1C1917' },
];

interface NewRequestViewProps {
  data: BootstrapData;
  lang: Language;
  initialCategoryId?: string;
  autoFocusPhoto?: boolean;
  onBack: () => void;
  onCreated: (req: RequestDTO, cred: GuestRequestCredential) => void;
  onOpenResults: (code: string, token: string) => void;
}

export function NewRequestView({
  data,
  lang,
  initialCategoryId,
  onBack,
  onCreated,
  onOpenResults,
}: NewRequestViewProps) {
  const t = getCopy(lang);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const idemKeyRef = useRef<string>(makeIdempotencyKey());

  const [categoryId, setCategoryId] = useState(
    initialCategoryId || data.categories[0]?.id || ''
  );
  const [subcategoryId, setSubcategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [quantity, setQuantity] = useState('20');
  const [unit, setUnit] = useState('yards');
  const [sectionId, setSectionId] = useState('');
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [referenceImageUrl, setReferenceImageUrl] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedField, setCopiedField] = useState<'code' | 'token' | null>(null);

  const [successResult, setSuccessResult] = useState<{
    request: RequestDTO;
    guestToken: string;
    matchSummary: {
      totalMatched: number;
      verifiedActive: number;
      claimedUnverified: number;
      unclaimedCoverage: number;
    };
  } | null>(null);

  const subcategories = data.subcategories.filter((s) => s.categoryId === categoryId);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setUploading(true);
    try {
      const compressed = await compressImageFile(file, 960, 0.78);
      const uploaded = await apiFetch<{ url: string }>('/api/uploads/public', {
        method: 'POST',
        body: JSON.stringify({ dataUrl: compressed }),
      });
      setReferenceImageUrl(uploaded.url);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(lang === 'ha' ? err.messageHa || err.message : err.messageEn || err.message);
      } else {
        setErrorMsg(t.common.offlineHint);
      }
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!categoryId || description.trim().length < 4) {
      setErrorMsg(
        lang === 'ha'
          ? 'Rubuta ɗan bayani game da audugar da kake so.'
          : 'Please describe the fabric you need.'
      );
      return;
    }
    const qtyNum = Number(quantity);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setErrorMsg(
        lang === 'ha'
          ? 'Shigar da yawan da kake so.'
          : 'Please enter a valid quantity.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{
        request: RequestDTO;
        guestToken: string;
        matchSummary: {
          totalMatched: number;
          verifiedActive: number;
          claimedUnverified: number;
          unclaimedCoverage: number;
        };
      }>('/api/requests', {
        method: 'POST',
        idempotencyKey: idemKeyRef.current,
        body: JSON.stringify({
          categoryId,
          subcategoryId: subcategoryId || undefined,
          description: description.trim(),
          color: selectedColor || undefined,
          quantity: qtyNum,
          unit,
          marketId: data.markets[0]?.id,
          sectionId: sectionId || undefined,
          whatsappPhone: whatsappPhone.trim() || undefined,
          buyerName: buyerName.trim() || undefined,
          referenceImageUrl,
        }),
      });
      setSuccessResult(res);
      onCreated(res.request, {
        code: res.request.requestCode,
        token: res.guestToken,
        createdAt: res.request.createdAt,
      });
      idemKeyRef.current = makeIdempotencyKey();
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

  const handleCopy = (value: string, field: 'code' | 'token') => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1800);
  };

  if (successResult) {
    return (
      <div className="max-w-xl mx-auto pb-24 lg:pb-12 space-y-5">
        <div className="rounded-3xl bg-white border border-[#E6E0D3] p-6 sm:p-8 text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-[#E7F4EC] text-[#0E532F] flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <h2 className="font-display text-2xl font-bold text-[#0A3D22]">
            {t.request.successTitle}
          </h2>
          <p className="text-sm text-[#5A6760] max-w-md mx-auto">
            {t.request.successBody}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left pt-2">
            <div className="rounded-2xl bg-[#F7F5EE] p-4 space-y-1.5">
              <div className="text-xs font-medium text-[#5A6760]">{t.request.trackingCode}</div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-lg font-bold text-[#0A3D22] tabular-nums">
                  {successResult.request.requestCode}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(successResult.request.requestCode, 'code')}
                  className="p-2 rounded-xl bg-white border border-[#E2DDD0] text-[#0E532F] cursor-pointer"
                  aria-label={t.request.copy}
                >
                  {copiedField === 'code' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div className="rounded-2xl bg-[#F7F5EE] p-4 space-y-1.5">
              <div className="text-xs font-medium text-[#5A6760]">{t.request.accessKey}</div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-[#1B2620] truncate">
                  {successResult.guestToken}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(successResult.guestToken, 'token')}
                  className="p-2 rounded-xl bg-white border border-[#E2DDD0] text-[#0E532F] shrink-0 cursor-pointer"
                  aria-label={t.request.copy}
                >
                  {copiedField === 'token' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-[#E7F4EC] p-4 text-left space-y-1.5">
            <div className="font-display font-bold text-sm text-[#0A3D22]">
              {t.request.matchedSummary}: {successResult.matchSummary.totalMatched}
            </div>
            <div className="text-xs text-[#0E532F] tabular-nums">
              {successResult.matchSummary.verifiedActive} — {t.request.verifiedNotified}
            </div>
            <div className="text-xs text-[#4B5A52] tabular-nums">
              {successResult.matchSummary.unclaimedCoverage} — {t.request.unclaimedCovered}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={() =>
                onOpenResults(successResult.request.requestCode, successResult.guestToken)
              }
              className="flex-1 min-h-[48px] rounded-2xl bg-[#0E532F] hover:bg-[#0A3D22] text-white font-display font-bold text-sm cursor-pointer transition-colors"
            >
              {t.request.viewMyRequest}
            </button>
            <button
              type="button"
              onClick={() => {
                setSuccessResult(null);
                setDescription('');
                setReferenceImageUrl(undefined);
              }}
              className="min-h-[48px] px-5 rounded-2xl bg-[#F7F5EE] hover:bg-[#EAE5D8] text-[#1B2620] font-semibold text-sm cursor-pointer transition-colors"
            >
              {t.request.sendAnother}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto pb-24 lg:pb-12 space-y-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-w-[44px] min-h-[44px] rounded-2xl bg-white border border-[#E6E0D3] flex items-center justify-center text-[#1B2620] cursor-pointer"
          aria-label={t.results.back}
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0A3D22]">
            {t.request.title}
          </h1>
          <p className="text-xs sm:text-sm text-[#5A6760]">{t.request.subtitle}</p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-3xl bg-white border border-[#E6E0D3] p-5 sm:p-7 space-y-5"
      >
        {/* Photo Upload Zone */}
        <div className="space-y-2">
          <div className="text-sm font-semibold text-[#1B2620]">{t.request.photoLabel}</div>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="hidden"
          />
          {referenceImageUrl ? (
            <div className="relative rounded-2xl overflow-hidden border border-[#E6E0D3] bg-[#F7F5EE]">
              <img
                src={referenceImageUrl}
                alt={t.request.photoLabel}
                className="w-full h-52 object-cover"
              />
              <button
                type="button"
                onClick={() => setReferenceImageUrl(undefined)}
                className="absolute top-3 right-3 min-h-[36px] px-3 rounded-xl bg-[#1B2620]/80 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
                {t.request.photoRemove}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="w-full rounded-2xl border-2 border-dashed border-[#CBD4CE] hover:border-[#0E532F] bg-[#F7F5EE] hover:bg-[#E7F4EC]/50 p-6 flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer min-h-[120px]"
            >
              <span className="w-12 h-12 rounded-2xl bg-white border border-[#E2DDD0] text-[#0E532F] flex items-center justify-center">
                <Camera className="w-6 h-6" />
              </span>
              <span className="text-sm font-semibold text-[#1B2620]">
                {uploading ? t.request.photoUploading : t.request.photoHint}
              </span>
            </button>
          )}
        </div>

        {/* Category & Subcategory */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="space-y-1.5 block">
            <span className="text-sm font-semibold text-[#1B2620]">
              {t.request.categoryLabel} *
            </span>
            <select
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setSubcategoryId('');
              }}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm font-medium text-[#1B2620] focus:outline-none focus:ring-2 focus:ring-[#0E532F]"
            >
              {data.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {lang === 'ha' ? c.nameHa : c.nameEn}
                </option>
              ))}
            </select>
          </label>

          {subcategories.length > 0 && (
            <label className="space-y-1.5 block">
              <span className="text-sm font-semibold text-[#1B2620]">
                {t.request.subcategoryLabel}
              </span>
              <select
                value={subcategoryId}
                onChange={(e) => setSubcategoryId(e.target.value)}
                className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm font-medium text-[#1B2620] focus:outline-none focus:ring-2 focus:ring-[#0E532F]"
              >
                <option value="">—</option>
                {subcategories.map((s) => (
                  <option key={s.id} value={s.id}>
                    {lang === 'ha' ? s.nameHa : s.nameEn}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {/* Description */}
        <label className="space-y-1.5 block">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-[#1B2620]">
              {t.request.descriptionLabel} *
            </span>
            <span className="text-xs text-[#6B7870] tabular-nums">{description.length}/200</span>
          </div>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value.slice(0, 200))}
            rows={3}
            required
            placeholder={t.request.descriptionPlaceholder}
            className="w-full p-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm text-[#1B2620] placeholder:text-[#6B7870] focus:outline-none focus:ring-2 focus:ring-[#0E532F] resize-none"
          />
        </label>

        {/* Color Swatches */}
        <div className="space-y-2">
          <div className="text-sm font-semibold text-[#1B2620]">
            {t.request.colorLabel}
            {selectedColor ? ` · ${selectedColor}` : ''}
          </div>
          <div className="flex flex-wrap gap-2.5">
            {COLOR_OPTIONS.map((c) => {
              const label = lang === 'ha' ? c.labelHa : c.labelEn;
              const active = selectedColor === label;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedColor(active ? '' : label)}
                  className={`min-h-[44px] px-3 rounded-2xl border flex items-center gap-2 text-xs font-semibold cursor-pointer transition-colors ${
                    active
                      ? 'border-[#0E532F] bg-[#E7F4EC] text-[#0A3D22]'
                      : 'border-[#E2DDD0] bg-[#F7F5EE] text-[#1B2620]'
                  }`}
                >
                  <span
                    className="w-5 h-5 rounded-full border border-black/15 shrink-0"
                    style={{ backgroundColor: c.hex }}
                  />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Quantity & Unit */}
        <div className="grid grid-cols-2 gap-4">
          <label className="space-y-1.5 block">
            <span className="text-sm font-semibold text-[#1B2620]">{t.request.qtyLabel} *</span>
            <input
              type="number"
              min="1"
              max="100000"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              required
              className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm font-semibold tabular-nums text-[#1B2620] focus:outline-none focus:ring-2 focus:ring-[#0E532F]"
            />
          </label>
          <label className="space-y-1.5 block">
            <span className="text-sm font-semibold text-[#1B2620]">{t.request.unitLabel}</span>
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm font-medium text-[#1B2620] focus:outline-none focus:ring-2 focus:ring-[#0E532F]"
            >
              <option value="yards">{t.common.yards}</option>
              <option value="meters">{t.common.meters}</option>
              <option value="pieces">{t.common.pieces}</option>
              <option value="bundles">{t.common.bundles}</option>
            </select>
          </label>
        </div>

        {/* Market Section */}
        <label className="space-y-1.5 block">
          <span className="text-sm font-semibold text-[#1B2620] flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-[#0E532F]" />
            {t.request.locationLabel} *
          </span>
          <select
            value={sectionId}
            onChange={(e) => setSectionId(e.target.value)}
            className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm font-medium text-[#1B2620] focus:outline-none focus:ring-2 focus:ring-[#0E532F]"
          >
            <option value="">{t.request.allSections}</option>
            {data.sections.map((s) => (
              <option key={s.id} value={s.id}>
                {lang === 'ha' ? s.nameHa : s.name}
              </option>
            ))}
          </select>
        </label>

        {/* Optional Phone & Name with Explicit Privacy Notice */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="space-y-1.5 block">
            <span className="text-sm font-semibold text-[#1B2620] flex items-center gap-1.5">
              <Phone className="w-4 h-4 text-[#0E532F]" />
              {t.request.phoneLabel}
            </span>
            <input
              type="tel"
              value={whatsappPhone}
              onChange={(e) => setWhatsappPhone(e.target.value)}
              placeholder="08012345678"
              className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm tabular-nums text-[#1B2620] focus:outline-none focus:ring-2 focus:ring-[#0E532F]"
            />
          </label>
          <label className="space-y-1.5 block">
            <span className="text-sm font-semibold text-[#1B2620]">{t.request.nameLabel}</span>
            <input
              type="text"
              value={buyerName}
              onChange={(e) => setBuyerName(e.target.value)}
              placeholder={lang === 'ha' ? 'Misali: Aisha' : 'Optional'}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F7F5EE] border border-[#E2DDD0] text-sm text-[#1B2620] focus:outline-none focus:ring-2 focus:ring-[#0E532F]"
            />
          </label>
        </div>

        <div className="rounded-2xl bg-[#E7F4EC] p-3.5 flex items-start gap-2.5 text-xs text-[#0A3D22]">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#0E532F]" />
          <span>{t.request.phonePrivacy}</span>
        </div>

        {errorMsg && (
          <div className="rounded-2xl bg-red-50 border border-red-200 p-3.5 text-sm text-red-800 font-medium">
            {errorMsg}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || uploading}
          className="w-full min-h-[52px] rounded-2xl bg-[#0E532F] hover:bg-[#0A3D22] disabled:opacity-60 text-white font-display font-bold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Send className="w-5 h-5" />
          <span>{submitting ? t.request.submitting : t.request.submit}</span>
        </button>
      </form>
    </div>
  );
}
