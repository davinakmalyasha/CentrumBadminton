"use client";

import Image from "next/image";
import { useEffect, useState, type ReactNode } from "react";

const ROTATE_MS = 4500;

export type HeroSlide = { src: string; alt: string };

/**
 * Auto-rotating hero photos (crossfade, ~4.5s per slide).
 *
 * - First slide is the LCP candidate: `priority` (fetchpriority=high).
 *   Later slides load at low priority so they never compete with LCP,
 *   but early enough to be ready for their rotation slot.
 * - Pauses on hover/focus and when the tab is hidden (interval only runs
 *   while visible via the pause state toggled on visibilitychange).
 * - `prefers-reduced-motion`: no rotation at all — first photo stays.
 * - Dots are real buttons so touch/keyboard users can jump to a photo.
 */
export default function HeroSlideshow({
  slides,
  dotLabel,
  children,
}: {
  slides: HeroSlide[];
  dotLabel: string;
  children?: ReactNode;
}) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || slides.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(
      () => setActive((a) => (a + 1) % slides.length),
      ROTATE_MS,
    );
    return () => clearInterval(id);
  }, [paused, slides.length]);

  useEffect(() => {
    const onVisibility = () => setPaused(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  return (
    <div
      className="absolute inset-0"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {slides.map((slide, i) => (
        <Image
          key={slide.src}
          src={slide.src}
          alt={i === active ? slide.alt : ""}
          aria-hidden={i !== active}
          fill
          priority={i === 0}
          fetchPriority={i === 0 ? undefined : "low"}
          sizes="(max-width: 768px) 100vw, 560px"
          className={`object-cover transition-opacity duration-1000 ease-out ${
            i === active ? "opacity-100" : "opacity-0"
          }`}
        />
      ))}

      {children}

      {slides.length > 1 && (
        <div
          className="absolute right-4 top-4 z-20 flex items-center gap-1.5"
          role="group"
          aria-label={dotLabel}
        >
          {slides.map((slide, i) => (
            <button
              key={slide.src}
              type="button"
              onClick={() => setActive(i)}
              aria-label={`${dotLabel} ${i + 1}`}
              aria-current={i === active ? "true" : undefined}
              className={`h-2.5 rounded-full shadow transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                i === active ? "w-6 bg-white" : "w-2.5 bg-white/55 hover:bg-white/85"
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
