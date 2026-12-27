import { useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ChevronRight,
  Lightbulb,
  MapPin,
  PenSquare,
  Search,
  Store,
  X,
} from 'lucide-react';
import type { BootstrapData, Language, ShopDTO, TextileCategory } from '../types.ts';
import { formatRelativeTime, getCopy } from '../lib/i18n.ts';
import { FabricSwatch, KWARI_HERO_IMAGE } from './FabricArtwork.tsx';

interface HomeViewProps {
  data: BootstrapData;
  lang: Language;
  onStartRequest: (opts?: { categoryId?: string; focusPhoto?: boolean; description?: string }) => void;
  onBrowseDirectory: (opts?: { categoryId?: string; query?: string }) => void;
  onOpenShop: (shop: ShopDTO) => void;
  onOpenSeller: () => void;
  onToggleLanguage: () => void;
}

export function HomeView({
  data,
  lang,
  onStartRequest,
  onBrowseDirectory,
  onOpenShop,
  onOpenSeller,
  onToggleLanguage,
}: HomeViewProps) {
  const t = getCopy(lang);
  const [searchQuery, setSearchQuery] = useState('');
  const [showGuide, setShowGuide] = useState(false);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      onBrowseDirectory();
      return;
    }
    onBrowseDirectory({ query: q });
  };

  return (
    <div className="space-y-6 pb-24 lg:pb-12">
      {/* Hero Split — Real Kwari Market trader photograph with contrast scrim */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 relative overflow-hidden rounded-3xl bg-[#0A3D22] text-white p-6 sm:p-8 flex flex-col justify-between min-h-[280px] sm:min-h-[310px]">
          <img
            src={KWARI_HERO_IMAGE}
            alt="Hausa textile trader in Kwari Market Kano holding folded Ankara fabrics"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-right sm:object-center"
          />
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#0A3D22]/95 via-[#0E532F]/75 to-[#0A3D22]/20 pointer-events-none"
            aria-hidden="true"
          />

          <div className="relative z-10 space-y-4">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FCECA6]">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span>{t.marketLabel}</span>
            </div>

            <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight leading-tight max-w-xl [text-wrap:balance]">
              {t.home.heroTitle}
            </h1>
            <p className="text-sm sm:text-base text-[#E7F4EC]/90 max-w-lg leading-relaxed">
              {t.home.heroSubtitle}
            </p>
          </div>

          <form onSubmit={handleSearch} className="relative z-10 mt-6 flex flex-col sm:flex-row gap-2.5">
            <label className="relative flex-1 block">
              <Search className="w-5 h-5 text-[#5A6760] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.home.searchPlaceholder}
                className="w-full min-h-[48px] pl-11 pr-4 rounded-2xl bg-white text-[#1B2620] placeholder:text-[#6B7870] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#F8DF7B]"
              />
            </label>
            <button
              type="submit"
              className="min-h-[48px] px-6 rounded-2xl bg-[#F8DF7B] hover:bg-[#F5D455] text-[#0A3D22] font-display font-bold text-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              {t.home.searchCta}
            </button>
          </form>
        </div>

        {/* Two Big Easy-to-Understand Quick Action Tiles */}
        <div className="lg:col-span-5 grid grid-cols-2 lg:grid-cols-1 gap-3.5">
          <button
            type="button"
            onClick={() => onStartRequest({ focusPhoto: true })}
            className="group rounded-3xl bg-white hover:bg-[#E7F4EC]/60 border border-[#E6E0D3] p-5 flex flex-col lg:flex-row items-center lg:items-center text-center lg:text-left gap-3.5 transition-colors cursor-pointer min-h-[124px]"
          >
            <span className="w-14 h-14 rounded-2xl bg-[#E7F4EC] text-[#0E532F] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <Camera className="w-7 h-7" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-display font-bold text-sm sm:text-base text-[#0A3D22] leading-snug">
                {t.home.actionPhotoTitle}
              </div>
              <div className="text-xs text-[#5A6760] mt-1 leading-snug">
                {t.home.actionPhotoHint}
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-[#5A6760] hidden lg:block shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => onStartRequest({ focusPhoto: false })}
            className="group rounded-3xl bg-white hover:bg-[#FDF3C4]/50 border border-[#E6E0D3] p-5 flex flex-col lg:flex-row items-center lg:items-center text-center lg:text-left gap-3.5 transition-colors cursor-pointer min-h-[124px]"
          >
            <span className="w-14 h-14 rounded-2xl bg-[#FDF3C4] text-[#7A5800] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <PenSquare className="w-7 h-7" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-display font-bold text-sm sm:text-base text-[#0A3D22] leading-snug">
                {t.home.actionWriteTitle}
              </div>
              <div className="text-xs text-[#5A6760] mt-1 leading-snug">
                {t.home.actionWriteHint}
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-[#5A6760] hidden lg:block shrink-0" />
          </button>
        </div>
      </div>

      {/* Market Stats Strip (4 columns below hero split) */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white border border-[#E6E0D3] p-4">
          <div className="font-display text-2xl sm:text-3xl font-bold text-[#0E532F] tabular-nums">
            {data.stats.verifiedShops}
          </div>
          <div className="text-xs text-[#5A6760] mt-0.5 leading-snug">{t.home.statsVerified}</div>
        </div>
        <div className="rounded-2xl bg-white border border-[#E6E0D3] p-4">
          <div className="font-display text-2xl sm:text-3xl font-bold text-[#1B2620] tabular-nums">
            {data.stats.totalShops}
          </div>
          <div className="text-xs text-[#5A6760] mt-0.5 leading-snug">{t.home.statsUnclaimed}</div>
        </div>
        <div className="rounded-2xl bg-white border border-[#E6E0D3] p-4">
          <div className="font-display text-2xl sm:text-3xl font-bold text-[#8B5E00] tabular-nums">
            {data.stats.totalResponses}
          </div>
          <div className="text-xs text-[#5A6760] mt-0.5 leading-snug">{t.home.statsResponses}</div>
        </div>
      </div>

      {/* Textile Categories (Circular Swatches like screenshot) */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#0A3D22]">
            {t.home.categoriesTitle}
          </h2>
          <button
            type="button"
            onClick={() => onBrowseDirectory()}
            className="text-xs sm:text-sm font-semibold text-[#0E532F] hover:underline flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
          >
            {t.home.seeAll}
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
          {data.categories.map((cat: TextileCategory) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onStartRequest({ categoryId: cat.id })}
              className="group flex flex-col items-center gap-2 p-3 rounded-2xl bg-white border border-[#E6E0D3] hover:border-[#0E532F] transition-colors cursor-pointer"
            >
              <FabricSwatch
                pattern={cat.patternKey}
                className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-full ring-2 ring-[#E6E0D3] group-hover:ring-[#0E532F] transition-all"
              />
              <span className="text-xs font-semibold text-[#1B2620] text-center leading-tight">
                {lang === 'ha' ? cat.nameHa.split('/')[0].trim() : cat.nameEn.split('/')[0].trim()}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Gold How-It-Works Card */}
      <section className="rounded-3xl bg-[#FDF3C4] border border-[#EED983] overflow-hidden">
        <button
          type="button"
          onClick={() => setShowGuide((prev) => !prev)}
          className="w-full p-5 flex items-center justify-between gap-4 text-left cursor-pointer"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="w-11 h-11 rounded-2xl bg-[#F8DF7B] text-[#7A5800] flex items-center justify-center shrink-0">
              <Lightbulb className="w-6 h-6" />
            </span>
            <div className="min-w-0">
              <div className="font-display font-bold text-base text-[#1B2620]">
                {t.home.howItWorksTitle}
              </div>
              <div className="text-xs text-[#5E4A10] mt-0.5">{t.home.howItWorksHint}</div>
            </div>
          </div>
          {showGuide ? (
            <X className="w-5 h-5 text-[#5E4A10] shrink-0" />
          ) : (
            <ChevronRight className="w-5 h-5 text-[#5E4A10] shrink-0" />
          )}
        </button>

        {showGuide && (
          <div className="px-5 pb-5 grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-2xl bg-white/85 p-4 space-y-1">
              <div className="font-display font-bold text-sm text-[#0E532F]">{t.home.step1Title}</div>
              <p className="text-xs text-[#4B5A52] leading-relaxed">{t.home.step1Desc}</p>
            </div>
            <div className="rounded-2xl bg-white/85 p-4 space-y-1">
              <div className="font-display font-bold text-sm text-[#0E532F]">{t.home.step2Title}</div>
              <p className="text-xs text-[#4B5A52] leading-relaxed">{t.home.step2Desc}</p>
            </div>
            <div className="rounded-2xl bg-white/85 p-4 space-y-1">
              <div className="font-display font-bold text-sm text-[#0E532F]">{t.home.step3Title}</div>
              <p className="text-xs text-[#4B5A52] leading-relaxed">{t.home.step3Desc}</p>
            </div>
          </div>
        )}
      </section>

      {/* Verified Shops + Live Demand 2-Column Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#0A3D22]">
              {t.home.featuredShopsTitle}
            </h2>
            <button
              type="button"
              onClick={() => onBrowseDirectory()}
              className="text-xs font-semibold text-[#0E532F] hover:underline flex items-center gap-0.5 cursor-pointer"
            >
              {t.home.seeAll}
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {data.featuredShops.slice(0, 4).map((shop) => (
              <button
                key={shop.id}
                type="button"
                onClick={() => onOpenShop(shop)}
                className="text-left rounded-2xl bg-white border border-[#E6E0D3] hover:border-[#0E532F] p-4 flex items-center gap-3.5 transition-colors cursor-pointer"
              >
                <FabricSwatch pattern={shop.patternKey} className="w-14 h-14 rounded-2xl" />
                <div className="min-w-0 flex-1">
                  <div className="font-display font-bold text-sm text-[#1B2620] truncate">
                    {shop.name}
                  </div>
                  <div className="text-xs text-[#5A6760] truncate mt-0.5">
                    {shop.sectionName}
                  </div>
                  <div className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E532F] mt-1">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.directory.verifiedLabel}</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#0A3D22]">
              {t.home.activeDemandTitle}
            </h2>
            <button
              type="button"
              onClick={onOpenSeller}
              className="text-xs font-semibold text-[#0E532F] hover:underline flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Store className="w-3.5 h-3.5" />
              {t.nav.seller}
            </button>
          </div>
          <div className="rounded-2xl bg-white border border-[#E6E0D3] divide-y divide-[#EFECE4]">
            {data.publicDemand.slice(0, 3).map((req) => (
              <div key={req.id} className="p-4 flex items-center gap-3">
                <FabricSwatch pattern={req.patternKey} className="w-12 h-12 rounded-xl" />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-sm text-[#1B2620] truncate">
                    {lang === 'ha' ? req.categoryNameHa : req.categoryNameEn}
                  </div>
                  <div className="text-xs text-[#5A6760] mt-0.5 tabular-nums truncate">
                    {req.quantity} {req.unit} · {req.responseCount}{' '}
                    {lang === 'ha' ? 'amsoshi' : 'offers'} · {formatRelativeTime(req.createdAt, lang)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
