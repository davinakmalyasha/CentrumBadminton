import { MessageCircle, Star } from "lucide-react";
import HeroSlideshow from "@/components/landing/HeroSlideshow";
import { VENUE, waLink } from "@/lib/constants";
import { formatIDR, type PricingInfo } from "@/lib/availability";
import type { Dict } from "@/lib/i18n";
import Shuttlecock from "@/components/icons/Shuttlecock";
import type { RatingData } from "@/lib/rating";

function Stars({ score }: { score: number }) {
  return (
    <span className="relative inline-block leading-none">
      <span className="flex gap-0.5">
        {Array.from({ length: 5 }).map((_, i) => (
          <Star key={i} className="h-4 w-4 text-navy-800/15" />
        ))}
      </span>
      <span
        className="absolute inset-0 flex gap-0.5 overflow-hidden whitespace-nowrap"
        style={{ width: `${(score / 5) * 100}%` }}
      >
        {Array.from({ length: 5 }).map((_, i) => (
          <Star
            key={i}
            className="h-4 w-4 flex-shrink-0 fill-amber-400 text-amber-400"
          />
        ))}
      </span>
    </span>
  );
}

export default function Hero({
  rating,
  openNow,
  pricing,
  t,
}: {
  rating: RatingData;
  openNow: boolean;
  pricing: PricingInfo;
  t: Dict;
}) {

  return (
    <section id="top" className="relative overflow-hidden bg-white">
      {/* soft sky backdrop */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-32 h-[420px] bg-gradient-to-b from-ice-200 via-ice-100 to-transparent"
      />
      <Star
        aria-hidden
        className="pointer-events-none absolute -right-10 -bottom-14 h-40 w-40 fill-current text-navy-900 opacity-[0.04] md:h-64 md:w-64"
        strokeWidth={1}
      />
      <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-14 md:grid-cols-2 md:pb-24 md:pt-20">
        <div>
          <div className="landing-enter mb-5 inline-flex items-center gap-2 rounded-full border border-sky-brand-200 bg-white px-3 py-1.5 text-xs font-semibold text-navy-700 shadow-sm">
            <span
              className={`h-2 w-2 rounded-full ${
                openNow ? "animate-pulse bg-emerald-500" : "bg-navy-800/30"
              }`}
            />
            {openNow ? t.hero.openNow : t.hero.closedNow}
          </div>

          <h1 className="landing-enter landing-delay-1 text-3xl font-black leading-[1.1] tracking-tight text-navy-900 sm:text-4xl md:text-6xl">
            {t.hero.titleA}{" "}
            <span className="bg-gradient-to-r from-sky-brand-400 to-sky-brand-600 bg-clip-text text-transparent">
              {t.hero.titleB}
            </span>
          </h1>

          <p className="landing-enter landing-delay-2 mt-4 max-w-md text-base leading-relaxed text-navy-700/80 md:text-lg">
            {t.hero.subtitle}
          </p>

          <div className="landing-enter landing-delay-3 mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <a
              href="#jadwal"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent-500 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-accent-500/25 transition hover:bg-accent-600 active:scale-[0.98] motion-reduce:transition-none"
            >
              <Shuttlecock className="h-4 w-4" />
              {t.hero.ctaBook}
            </a>
            <a
              href={waLink(t.hero.waIntro)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-sky-brand-300 bg-white px-6 py-3.5 text-sm font-bold text-navy-800 transition hover:bg-ice-100 active:scale-[0.98] motion-reduce:transition-none"
            >
              <MessageCircle className="h-4 w-4" />
              {t.hero.ctaWa}
            </a>
          </div>

          <div className="landing-enter landing-delay-4 mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <div className="flex items-center gap-2">
              <Stars score={rating.score} />
              <span className="text-sm font-bold text-navy-800">
                {rating.score.toFixed(1)}
              </span>
              <span className="text-sm text-navy-700/60">
                · {rating.total} {t.hero.ratingLabel}
              </span>
            </div>
            <span className="hidden h-4 w-px bg-sky-brand-200 sm:block" />
            <span className="flex items-center gap-1.5 text-sm font-medium text-navy-700/70">
              <Shuttlecock className="h-3.5 w-3.5 text-sky-brand-500" />
              2 {t.hero.courtsLabel}
            </span>
          </div>
        </div>

        {/* Venue photos — from the Google Maps listing, self-hosted as
            optimized WebPs instead of hotlinking Google's CDN. Rotates
            every ~2s (see HeroSlideshow); first slide is the LCP. */}
        <div className="landing-enter landing-delay-2 relative mx-auto w-full max-w-md md:max-w-none">
          <div className="relative aspect-[4/3] overflow-hidden rounded-3xl border border-sky-brand-200 bg-ice-100 shadow-2xl shadow-navy-800/10">
            <HeroSlideshow
              dotLabel={t.hero.slideshowLabel}
              slides={[
                { src: "/images/hero-lapangan.webp", alt: t.hero.imageAlt },
                { src: "/images/hero-sideline.webp", alt: t.hero.imageAlt2 },
                { src: "/images/hero-street.webp", alt: t.hero.imageAlt3 },
                { src: "/images/hero-main.webp", alt: t.hero.imageAlt4 },
                { src: "/images/hero-facade.webp", alt: t.hero.imageAlt5 },
              ]}
            >
            <div
              aria-hidden
              className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-navy-900/45 to-transparent"
            />
            {/* Brand badge, kept small now that the photo is the visual */}
            <div className="absolute left-4 top-4 h-11 w-11 overflow-hidden rounded-full shadow-lg ring-2 ring-white/80">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/centrumLOGO-badge.avif" alt="" aria-hidden width={256} height={256} className="h-full w-full object-cover" />
            </div>
            <div className="absolute inset-x-0 bottom-[4.25rem] text-center">
              <p className="text-lg font-extrabold tracking-wide text-white drop-shadow-[0_2px_8px_rgba(7,26,51,0.55)]">
                {VENUE.name}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-widest text-white/85 drop-shadow-[0_1px_6px_rgba(7,26,51,0.55)]">
                {t.hero.visualTag}
              </p>
            </div>
            <div className="absolute bottom-4 left-4 rounded-2xl border border-sky-brand-200 bg-white/90 px-4 py-2.5 shadow-md backdrop-blur">
              {/* Rates mirror the live pricing rule, not hardcoded copy */}
              <p className="text-[11px] font-medium text-navy-700/60">
                {String(pricing.openHour).padStart(2, "0")}–
                {String(pricing.dayEndHour).padStart(2, "0")}
              </p>
              <p className="text-lg font-black leading-none text-navy-800">
                {formatIDR(pricing.priceDay)}
              </p>
            </div>
            <div className="absolute bottom-4 right-4 rounded-2xl border border-accent-400/40 bg-accent-500/95 px-4 py-2.5 shadow-md">
              <p className="text-[11px] font-medium text-white/75">
                {String(pricing.dayEndHour).padStart(2, "0")}–
                {String(pricing.closeHour).padStart(2, "0")}
              </p>
              <p className="text-lg font-black leading-none text-white">
                {formatIDR(pricing.priceEvening)}
              </p>
            </div>
            </HeroSlideshow>
          </div>
        </div>
      </div>
    </section>
  );
}
