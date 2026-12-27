import { useState } from 'react';
import {
  Camera,
  CheckCircle2,
  MapPin,
  MessageCircle,
  Send,
  ShieldCheck,
  Store,
  Users,
} from 'lucide-react';
import type { Language } from '../types.ts';
import { getCopy } from '../lib/i18n.ts';

interface HowItWorksViewProps {
  lang: Language;
  onStartRequest: () => void;
  onOpenDirectory: () => void;
}

export function HowItWorksView({
  lang,
  onStartRequest,
  onOpenDirectory,
}: HowItWorksViewProps) {
  const t = getCopy(lang);
  const [audience, setAudience] = useState<'buyers' | 'sellers' | 'contributors'>('buyers');

  const buyerIcons = [Camera, Send, CheckCircle2, MessageCircle];
  const sellerIcons = [Store, MapPin, Send];
  const contributorIcons = [Users, ShieldCheck];

  const steps =
    audience === 'buyers'
      ? t.guide.buyerSteps.map((s, i) => ({ ...s, Icon: buyerIcons[i] ?? CheckCircle2 }))
      : audience === 'sellers'
      ? t.guide.sellerSteps.map((s, i) => ({ ...s, Icon: sellerIcons[i] ?? CheckCircle2 }))
      : t.guide.contributorSteps.map((s, i) => ({ ...s, Icon: contributorIcons[i] ?? CheckCircle2 }));

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-24 lg:pb-12">
      <div className="rounded-3xl bg-[#0E532F] text-white p-6 sm:p-8 space-y-2">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight [text-wrap:balance]">
          {t.guide.title}
        </h1>
        <p className="text-sm sm:text-base text-[#E7F4EC]/90 max-w-xl leading-relaxed">
          {t.guide.subtitle}
        </p>
      </div>

      {/* Role Segmented Switch */}
      <div className="grid grid-cols-3 gap-1.5 bg-white p-1.5 rounded-2xl border border-[#E6E0D3]">
        {(
          [
            { id: 'buyers', label: t.guide.forBuyers },
            { id: 'sellers', label: t.guide.forSellers },
            { id: 'contributors', label: t.guide.forContributors },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setAudience(tab.id)}
            className={`min-h-[44px] px-2 sm:px-3 rounded-xl text-xs sm:text-sm font-bold cursor-pointer transition-colors whitespace-nowrap truncate ${
              audience === tab.id
                ? 'bg-[#0E532F] text-white'
                : 'text-[#4B5A52] hover:bg-[#F7F5EE]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Clear Visual Step Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {steps.map((step, idx) => {
          const Icon = step.Icon;
          return (
            <div
              key={step.title}
              className="rounded-3xl bg-white border border-[#E6E0D3] p-5 flex items-start gap-4"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#E7F4EC] text-[#0E532F] flex items-center justify-center shrink-0">
                <Icon className="w-6 h-6" />
              </div>
              <div className="space-y-1 min-w-0">
                <div className="text-xs font-bold text-[#0E532F] tabular-nums">
                  {idx + 1}.
                </div>
                <h2 className="font-display text-base font-bold text-[#1B2620] leading-snug">
                  {step.title}
                </h2>
                <p className="text-xs sm:text-sm text-[#4B5A52] leading-relaxed">
                  {step.desc}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Privacy Reassurance Card */}
      <div className="rounded-3xl bg-[#FDF3C4] border border-[#EED983] p-5 flex items-start gap-3.5">
        <span className="w-11 h-11 rounded-2xl bg-[#F8DF7B] text-[#7A5800] flex items-center justify-center shrink-0">
          <ShieldCheck className="w-6 h-6" />
        </span>
        <div className="space-y-1">
          <h3 className="font-display text-base font-bold text-[#1B2620]">
            {t.guide.privacyTitle}
          </h3>
          <p className="text-sm text-[#4A3B0D] leading-relaxed">{t.guide.privacyDesc}</p>
        </div>
      </div>

      {/* Clear Action Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onStartRequest}
          className="min-h-[50px] px-5 rounded-2xl bg-[#0E532F] hover:bg-[#0A3D22] text-white font-display font-bold text-sm cursor-pointer transition-colors"
        >
          {t.guide.startCta}
        </button>
        <button
          type="button"
          onClick={onOpenDirectory}
          className="min-h-[50px] px-5 rounded-2xl bg-white hover:bg-[#E7F4EC]/60 border border-[#E2DDD0] text-[#0A3D22] font-display font-bold text-sm cursor-pointer transition-colors"
        >
          {t.guide.browseCta}
        </button>
      </div>
    </div>
  );
}
