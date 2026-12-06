import { createClient } from "@/lib/proxy/client";
import {
  todayISO,
  wibNowMinutes,
  type BusyInterval,
  type PricingInfo,
  type PricingRule,
} from "@/lib/availability";
import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { headers } from "next/headers";
import { VENUE } from "@/lib/constants";
import { getGoogleRating } from "@/lib/rating";
import { getDict } from "@/lib/i18n";
import { getLang } from "@/lib/lang-server";
import Navbar from "@/components/landing/Navbar";
import Hero from "@/components/landing/Hero";
import AvailabilityBoard from "@/components/landing/AvailabilityBoard";
import PricingSection from "@/components/landing/PricingSection";
import FacilitiesSection from "@/components/landing/FacilitiesSection";
import LocationSection from "@/components/landing/LocationSection";
import SocialSection from "@/components/landing/SocialSection";
import Footer from "@/components/landing/Footer";
import ChatWidgetLoader from "@/components/landing/ChatWidgetLoader";

// Static metadata (ID): reading the language cookie here would block
// the landing route's PPR shell. Page content still localizes per
// request inside the Suspense hole; only unfurls stay ID-first.
export const metadata: Metadata = {
  title: "Centrum Badminton Arena — Booking Lapangan Badminton Cirebon",
  description:
    "2 lapangan badminton indoor vinyl interlock di Cirebon. Buka setiap hari 07.00–23.00 WIB. Rp40rb/jam siang, Rp50rb/jam malam. Booking mudah via WhatsApp.",
};

// PPR (cacheComponents): the page component is a static shell; all
// live proxy data (courts/pricing/busy/rating) loads inside
// LandingContent's Suspense hole at request time.

const FALLBACK_PRICING: PricingInfo = {
  openHour: 7,
  closeHour: 23,
  dayEndHour: 17,
  priceDay: 40000,
  priceEvening: 50000,
};

/** Static shell fallback while the live data hole resolves — sized to
 *  roughly match the hero + board so the swap doesn't shift layout. */
function LandingSkeleton() {
  const block = "rounded-lg bg-sky-brand-200/50 motion-safe:animate-pulse";
  return (
    <div aria-busy="true">
      <span role="status" className="sr-only">
        Memuat…
      </span>
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-14 md:grid-cols-2 md:pb-24 md:pt-20">
        <div className="space-y-4" aria-hidden="true">
          <div className={`${block} h-7 w-36 rounded-full`} />
          <div className={`${block} h-12 w-4/5`} />
          <div className={`${block} h-12 w-3/5`} />
          <div className={`${block} h-5 w-full max-w-md`} />
          <div className="flex gap-3 pt-3">
            <div className={`${block} h-12 w-44 rounded-xl`} />
            <div className={`${block} h-12 w-40 rounded-xl`} />
          </div>
        </div>
        <div className={`${block} aspect-[4/3] w-full rounded-3xl`} aria-hidden="true" />
      </div>
      <div className="mx-auto max-w-6xl px-4 pb-16" aria-hidden="true">
        <div className="flex gap-2 overflow-hidden">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className={`${block} h-16 w-20 shrink-0 rounded-2xl`} />
          ))}
        </div>
        <div className={`${block} mt-4 h-40 w-full rounded-3xl`} />
      </div>
    </div>
  );
}

export default function LandingPage() {
  return (
    <Suspense fallback={<LandingSkeleton />}>
      <LandingContent />
    </Suspense>
  );
}

async function LandingContent() {
  await connection();
  const today = todayISO();
  const lang = await getLang();
  const t = getDict(lang);
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  const supabase = await createClient();
  const [courtsRes, pricingRes, busyRes, rating] = await Promise.all([
    supabase
      .from("courts")
      .select("id,name")
      .eq("is_active", true)
      .eq("type", "badminton")
      .order("sort_order"),
    supabase.rpc<PricingRule[]>("get_pricing_for", { p_date: today }),
    supabase.rpc("get_day_busy", { p_date: today }),
    getGoogleRating(),
  ]);

  const courts = (courtsRes.data ?? []) as Array<{ id: string; name: string }>;

  const p = pricingRes.data?.[0];
  const pricing: PricingInfo = p
    ? {
        openHour: Number(p.open_time.slice(0, 2)),
        closeHour: Number(p.close_time.slice(0, 2)),
        dayEndHour: Number(p.day_end.slice(0, 2)),
        priceDay: Number(p.price_day),
        priceEvening: Number(p.price_evening),
      }
    : FALLBACK_PRICING;

  const busy = (busyRes.data ?? []) as BusyInterval[];
  const nowMin = wibNowMinutes();
  const openNow =
    nowMin >= pricing.openHour * 60 && nowMin < pricing.closeHour * 60;

  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "SportsActivityLocation",
    name: VENUE.name,
    address: VENUE.address,
    openingHours: "Mo-Su 07:00-23:00",
    telephone: `+${VENUE.whatsappNumber}`,
    priceRange: "Rp40.000 - Rp50.000",
  };
  // Only claim a rating in structured data when it's a live Google value —
  // the offline fallback constant must not be published as fact.
  if (rating.live && rating.total > 0) {
    jsonLd.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: rating.score,
      reviewCount: rating.total,
    };
  }

  return (
    <>
      <script
        nonce={nonce}
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          // Escape "<" so a future value containing "</script>" cannot
          // break out of the JSON-LD block.
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <Navbar lang={lang} />
      <main>
        <Hero rating={rating} openNow={openNow} pricing={pricing} t={t} />
        <AvailabilityBoard
          courts={courts}
          pricing={pricing}
          initialBusy={busy}
          todayStr={today}
          lang={lang}
        />
        <PricingSection t={t} pricing={pricing} />
        <FacilitiesSection t={t} lang={lang} />
        <LocationSection t={t} lang={lang} />
        <SocialSection rating={rating} t={t} />
      </main>
      <Footer t={t} />
      <ChatWidgetLoader />
    </>
  );
}
