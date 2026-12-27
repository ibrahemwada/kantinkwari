import { useState } from 'react';
import { Store } from 'lucide-react';
import type { PatternKey } from '../types.ts';

export const KWARI_HERO_IMAGE = '/src/assets/images/kwari_hero_trader_1798390563385.jpg';
export const KWARI_SHOPFRONT_IMAGE = '/src/assets/images/kwari_shopfront_1798390564145.jpg';

const FABRIC_PHOTO_MAP: Record<PatternKey, { src: string; filterClass?: string; alt: string; fallbackBg: string }> = {
  ankara: {
    src: '/src/assets/images/fabric_ankara_1798390564067.jpg',
    alt: 'Nigerian Ankara wax print cotton fabric',
    fallbackBg: '#0E4D2B',
  },
  damask: {
    src: '/src/assets/images/fabric_damask_1798390564612.jpg',
    alt: 'Swiss Damask jacquard fabric',
    fallbackBg: '#1B3A7A',
  },
  lapa: {
    src: '/src/assets/images/fabric_lapa_1798390564817.jpg',
    alt: 'Embroidered Lace and Lapa wrapper fabric',
    fallbackBg: '#8B1E2D',
  },
  satin: {
    src: '/src/assets/images/fabric_damask_1798390564612.jpg',
    filterClass: 'hue-rotate-[52deg] saturate-[1.25] brightness-[1.06]',
    alt: 'Royal purple satin silk weave fabric',
    fallbackBg: '#5B21B6',
  },
  shadda: {
    src: '/src/assets/images/fabric_shadda_1798390566622.jpg',
    alt: 'Getzner Shadda polished cotton brocade fabric',
    fallbackBg: '#92400E',
  },
  voile: {
    src: '/src/assets/images/fabric_shadda_1798390566622.jpg',
    filterClass: 'hue-rotate-[128deg] saturate-[0.85] brightness-[1.12]',
    alt: 'Lightweight cotton Voile fabric',
    fallbackBg: '#0F766E',
  },
};

/**
 * Real photographic Nigerian textile swatches with resilient fallback styling.
 */
export function FabricSwatch({
  pattern,
  className = 'w-16 h-16 rounded-2xl',
  colorOverride,
}: {
  pattern: PatternKey;
  className?: string;
  colorOverride?: string;
}) {
  const [failed, setFailed] = useState(false);
  const info = FABRIC_PHOTO_MAP[pattern] ?? FABRIC_PHOTO_MAP.ankara;

  return (
    <div
      className={`relative overflow-hidden shrink-0 ${className}`}
      style={{ backgroundColor: colorOverride || info.fallbackBg }}
    >
      {!failed ? (
        <img
          src={info.src}
          alt={info.alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`w-full h-full object-cover ${info.filterClass ?? ''}`}
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-white/80 text-xs font-bold uppercase">
          {pattern.slice(0, 3)}
        </div>
      )}
    </div>
  );
}

export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="shrink-0">
      <rect width="40" height="40" rx="12" fill="#0E532F" />
      <path d="M10 15 C10 11 16 10 22 10 L30 12 L27 28 C21 29 14 29 10 26 Z" fill="#F8DF7B" />
      <path d="M14 14 L25 16 M13 19 L24 21 M13 24 L23 25" stroke="#0E532F" strokeWidth="2" strokeLinecap="round" />
      <circle cx="28.5" cy="19.5" r="5.5" fill="#E7F4EC" stroke="#0E532F" strokeWidth="1.5" />
      <path d="M26 19.5 L28 21.5 L31 17.5" fill="none" stroke="#0E532F" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Real Kwari Market shopfront photograph with crisp cropping per shop category accent.
 */
export function ShopfrontArt({
  pattern,
  src,
  className = 'w-full h-36',
}: {
  pattern: PatternKey;
  src?: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const photoSrc = src || KWARI_SHOPFRONT_IMAGE;
  const fallbackBg = FABRIC_PHOTO_MAP[pattern]?.fallbackBg || '#0E532F';

  return (
    <div
      className={`relative overflow-hidden ${className}`}
      style={{ backgroundColor: fallbackBg }}
    >
      {!failed ? (
        <img
          src={photoSrc}
          alt="Kwari Market Kano textile shop"
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-white/80">
          <Store className="w-8 h-8" />
        </div>
      )}
    </div>
  );
}
