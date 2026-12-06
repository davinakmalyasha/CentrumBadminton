import type { ReactNode } from "react";

/**
 * Page-content skeletons for the manager.
 *
 * The shell (sidebar, header, bottom nav) is part of the protected layout,
 * so it paints instantly on every navigation — only the page data is ever
 * in flight. A skeleton that mirrors the destination page's real layout
 * therefore replaces the old full-area "MEMUAT…" spinner: the design is
 * already there, only the numbers/names are loading. Each variant matches
 * the shape of the pages that use it (see the per-route loading.tsx files).
 */

export type PageSkeletonVariant =
  | "dashboard"
  | "timeline"
  | "list"
  | "form"
  | "stats"
  | "grid"
  | "chat";

const block = "rounded-lg bg-zinc-200/80 motion-safe:animate-pulse dark:bg-zinc-800";

/**
 * A single data value's placeholder — a number or a line of text — for
 * in-page Suspense fallbacks. The frame around it (card, real label, icon)
 * is the actual UI rendered by the page, so only the value itself pulses:
 * headings and labels are never skeletonized.
 */
export function ValueBar({
  className = "h-5 w-24",
  tone = "light",
}: {
  className?: string;
  /** "dark" = the bar sits on a dark surface (zinc-800/900 cards). */
  tone?: "light" | "dark";
}) {
  const bg =
    tone === "dark"
      ? "bg-zinc-700"
      : "bg-zinc-200/80 dark:bg-zinc-800";
  return (
    <span
      aria-hidden="true"
      className={`inline-block rounded-md align-middle motion-safe:animate-pulse ${bg} ${className}`}
    />
  );
}
const card =
  "rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900";

/**
 * Route heading area. When the loading file passes the page's real
 * heading/subtitle JSX, it renders verbatim — headings are static UI, so
 * only values below skeletonize. Without props (dynamic headings we
 * cannot know without the URL), grey bars stand in.
 */
function TitleRow({
  title,
  subtitle,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
}) {
  if (title || subtitle) {
    return (
      <div className="space-y-2">
        {title}
        {subtitle}
      </div>
    );
  }
  return (
    <div className="space-y-2" aria-hidden="true">
      <div className={`${block} h-6 w-44 max-w-full`} />
      <div className={`${block} h-3.5 w-64 max-w-full`} />
    </div>
  );
}

type TitleProps = { title?: ReactNode; subtitle?: ReactNode };

function DashboardSkeleton({ title, subtitle }: TitleProps) {
  return (
    <div className="space-y-5" aria-hidden="true">
      <TitleRow title={title} subtitle={subtitle} />
      {/* Pendapatan hero card */}
      <div className={`${card} space-y-3 p-4 sm:p-5`}>
        <div className={`${block} h-3.5 w-28`} />
        <div className={`${block} h-8 w-24`} />
        <div className={`${block} h-3.5 w-52 max-w-full`} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
        <div className={`${card} space-y-3 p-4 sm:p-5`}>
          <div className={`${block} h-3.5 w-32`} />
          <div className={`${block} h-7 w-10`} />
          <div className={`${block} h-3.5 w-36`} />
        </div>
        <div className={`${card} space-y-3 p-4 sm:p-5`}>
          <div className="flex gap-4">
            <div className="flex-1 space-y-3">
              <div className={`${block} h-3.5 w-32 max-w-full`} />
              <div className={`${block} h-7 w-14`} />
              <div className={`${block} h-3.5 w-28 max-w-full`} />
            </div>
            <div className="flex-1 space-y-3">
              <div className={`${block} h-3.5 w-28 max-w-full`} />
              <div className={`${block} h-3.5 w-44 max-w-full`} />
            </div>
          </div>
        </div>
      </div>
      {/* Closing-report nudge */}
      <div className={`${card} flex items-center gap-3 p-4`}>
        <div className={`${block} h-9 w-9 shrink-0 rounded-xl`} />
        <div className="flex-1 space-y-2">
          <div className={`${block} h-4 w-48 max-w-full`} />
          <div className={`${block} h-3.5 w-64 max-w-full`} />
        </div>
        <div className={`${block} h-9 w-16 shrink-0 rounded-xl`} />
      </div>
    </div>
  );
}

function TimelineSkeleton({ title, subtitle }: TitleProps) {
  return (
    <div className="space-y-4" aria-hidden="true">
      <TitleRow title={title} subtitle={subtitle} />
      {/* Date stepper + legend */}
      <div className="flex flex-wrap items-center gap-2">
        <div className={`${block} h-9 w-9 rounded-xl`} />
        <div className={`${block} h-9 w-44 rounded-xl`} />
        <div className={`${block} h-9 w-9 rounded-xl`} />
        <div className={`${block} ml-auto h-5 w-40 max-w-full`} />
      </div>
      {/* Court timeline */}
      <div className={`${card} overflow-hidden p-3 sm:p-4`}>
        <div className="grid grid-cols-[2.5rem_repeat(4,1fr)] gap-2 pb-3">
          <div />
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`${block} h-4 w-full`} />
          ))}
        </div>
        <div className="space-y-2">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((row) => (
            <div key={row} className="grid grid-cols-[2.5rem_repeat(4,1fr)] items-center gap-2">
              <div className={`${block} h-3.5 w-full`} />
              {[0, 1, 2, 3].map((col) => (
                <div key={col} className={`${block} h-9 w-full`} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ListSkeleton({ title, subtitle }: TitleProps) {
  return (
    <div className="space-y-4" aria-hidden="true">
      <TitleRow title={title} subtitle={subtitle} />
      <div className={`${block} h-11 w-full rounded-xl`} />
      <div className="space-y-2.5">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className={`${card} flex items-center gap-3 p-3.5`}>
            <div className={`${block} h-10 w-10 shrink-0 rounded-full`} />
            <div className="flex-1 space-y-2">
              <div className={`${block} h-4 w-44 max-w-full`} />
              <div className={`${block} h-3.5 w-64 max-w-full`} />
            </div>
            <div className={`${block} h-8 w-20 shrink-0 rounded-lg`} />
          </div>
        ))}
      </div>
    </div>
  );
}

function GridSkeleton({ title, subtitle }: TitleProps) {
  return (
    <div className="space-y-4" aria-hidden="true">
      <TitleRow title={title} subtitle={subtitle} />
      <div className="flex gap-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className={`${block} h-9 w-24 rounded-xl`} />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className={`${card} space-y-3 p-3.5`}>
            <div className={`${block} h-20 w-full`} />
            <div className={`${block} h-4 w-3/4`} />
            <div className={`${block} h-3.5 w-1/2`} />
            <div className={`${block} h-9 w-full rounded-xl`} />
          </div>
        ))}
      </div>
    </div>
  );
}

function StatsSkeleton({ title, subtitle }: TitleProps) {
  return (
    <div className="space-y-4" aria-hidden="true">
      <TitleRow title={title} subtitle={subtitle} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={`${card} space-y-3 p-4`}>
            <div className={`${block} h-3.5 w-24 max-w-full`} />
            <div className={`${block} h-7 w-20 max-w-full`} />
            <div className={`${block} h-3.5 w-16`} />
          </div>
        ))}
      </div>
      <div className={`${card} space-y-2.5 p-3.5`}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <div className={`${block} h-4 flex-1`} />
            <div className={`${block} h-4 w-24`} />
            <div className={`${block} h-4 w-16`} />
          </div>
        ))}
      </div>
    </div>
  );
}

function FormSkeleton({ title, subtitle }: TitleProps) {
  return (
    <div className="space-y-4" aria-hidden="true">
      <TitleRow title={title} subtitle={subtitle} />
      <div className={`${card} space-y-5 p-4 sm:p-5`}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-2">
            <div className={`${block} h-3.5 w-28`} />
            <div className={`${block} h-11 w-full rounded-xl`} />
          </div>
        ))}
        <div className="flex gap-2 pt-1">
          <div className={`${block} h-11 flex-1 rounded-xl`} />
          <div className={`${block} h-11 w-28 rounded-xl`} />
        </div>
      </div>
    </div>
  );
}

function ChatSkeleton() {
  return (
    <div
      className="flex h-[calc(100dvh-11rem)] min-h-[26rem] flex-col gap-3 lg:h-[calc(100dvh-8rem)]"
      aria-hidden="true"
    >
      <div className="min-h-0 flex-1 space-y-3 overflow-hidden p-1">
        <div className={`${block} h-16 w-3/5 rounded-2xl`} />
        <div className={`${block} ml-auto h-12 w-2/5 rounded-2xl`} />
        <div className={`${block} h-20 w-1/2 rounded-2xl`} />
      </div>
      <div className="flex items-end gap-2">
        <div className={`${block} h-11 flex-1 rounded-xl`} />
        <div className={`${block} h-11 w-12 rounded-xl`} />
      </div>
    </div>
  );
}

export default function PageSkeleton({
  variant = "list",
  title,
  subtitle,
}: {
  variant?: PageSkeletonVariant;
  title?: ReactNode;
  subtitle?: ReactNode;
}) {
  return (
    <div aria-busy="true">
      <span role="status" className="sr-only">
        Memuat…
      </span>
      {variant === "dashboard" && <DashboardSkeleton title={title} subtitle={subtitle} />}
      {variant === "timeline" && <TimelineSkeleton title={title} subtitle={subtitle} />}
      {variant === "list" && <ListSkeleton title={title} subtitle={subtitle} />}
      {variant === "form" && <FormSkeleton title={title} subtitle={subtitle} />}
      {variant === "stats" && <StatsSkeleton title={title} subtitle={subtitle} />}
      {variant === "grid" && <GridSkeleton title={title} subtitle={subtitle} />}
      {variant === "chat" && <ChatSkeleton />}
    </div>
  );
}
