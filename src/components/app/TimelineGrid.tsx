import Link from "next/link";
import { formatIDR, hourLabel, type PricingInfo } from "@/lib/availability";
import Shuttlecock from "@/components/icons/Shuttlecock";

export interface Block {
  id: string;
  courtId: string;
  startHour: number;
  endHour: number;
  label: string;
  status: string;
  price: number;
}

const STATUS_STYLE: Record<string, string> = {
  pending:
    "bg-amber-400/80 border-amber-500 text-amber-950 dark:bg-amber-500/30 dark:border-amber-400/60 dark:text-amber-100",
  confirmed:
    "bg-zinc-500/85 border-zinc-600 text-white dark:bg-zinc-400 dark:border-zinc-300 dark:text-zinc-950",
  checked_in:
    "bg-emerald-500/90 border-emerald-600 text-white dark:bg-emerald-500/30 dark:border-emerald-400/60 dark:text-emerald-50",
  completed:
    "bg-zinc-400/25 border-zinc-500/40 text-zinc-700 dark:bg-zinc-600/30 dark:border-zinc-500/40 dark:text-zinc-200",
  no_show:
    "bg-red-200 border-red-300 text-red-900 dark:bg-red-950/60 dark:border-red-800 dark:text-red-200",
  blocked:
    "bg-red-100 border-red-300 text-red-600 dark:bg-red-950/50 dark:border-red-900 dark:text-red-300",
};

const STATUS_LABEL: Record<string, string> = {
  pending: "Menunggu",
  confirmed: "Terkonfirmasi",
  checked_in: "Check-in",
  completed: "Selesai",
  no_show: "No-show",
  blocked: "Blokir",
};

const STATUS_ORDER = [
  "pending",
  "confirmed",
  "checked_in",
  "completed",
  "no_show",
  "blocked",
];

export default function TimelineGrid({
  courts,
  blocks,
  pricing,
  dateISO,
}: {
  courts: Array<{ id: string; name: string }>;
  blocks: Block[];
  pricing: PricingInfo;
  dateISO: string;
}) {
  const hours = Array.from(
    { length: pricing.closeHour - pricing.openHour },
    (_, i) => pricing.openHour + i
  );
  const ROW_H = 44; // px per hour — matches the 44px tap-target baseline
  const ROW_GAP = 6; // px between hour rows (space-y-1.5 below) so the
  // dashed cells read as separate hours instead of one continuous column

  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-zinc-200 bg-zinc-50 px-3 py-2 text-[10px] font-semibold text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
        <span className="font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          Status:
        </span>
        {STATUS_ORDER.map((status) => (
          <span key={status} className="inline-flex items-center gap-1">
            <span
              aria-hidden="true"
              className={`h-2.5 w-2.5 rounded-sm border ${STATUS_STYLE[status]}`}
            />
            {STATUS_LABEL[status]}
          </span>
        ))}
      </div>
      <div className="overflow-x-auto">
        <div
          className="grid border-b border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-800"
          style={{
            gridTemplateColumns: `44px repeat(${courts.length}, minmax(96px,1fr))`,
          }}
        >
          <div />
          {courts.map((c) => (
            <div
              key={c.id}
              className="py-2 text-center text-[11px] font-black uppercase tracking-wide text-zinc-600 dark:text-zinc-300"
            >
              {c.name}
            </div>
          ))}
        </div>

        <div className="space-y-1.5 p-2">
          {/* Hour rows */}
          {hours.map((h) => (
            <div
              key={h}
              className="grid items-center"
              style={{
                gridTemplateColumns: `44px repeat(${courts.length}, minmax(96px,1fr))`,
                height: ROW_H,
              }}
            >
              <div className="pr-1 text-right text-[10px] font-semibold text-zinc-500 dark:text-zinc-400">
                {String(h).padStart(2, "0")}
              </div>
              {courts.map((c) => {
                const block = blocks.find(
                  (b) => b.courtId === c.id && h >= b.startHour && h < b.endHour
                );
                if (block && block.startHour === h) {
                  const style = STATUS_STYLE[block.status] ?? STATUS_STYLE.confirmed;
                  const label = STATUS_LABEL[block.status] ?? block.status;
                  // A multi-hour block also covers the gaps between the
                  // rows it spans (ROW_GAP per internal boundary), minus
                  // the same 4px bottom inset as the contiguous layout.
                  const spanH =
                    (block.endHour - block.startHour) * ROW_H +
                    (block.endHour - block.startHour - 1) * ROW_GAP -
                    4;
                  const isBlocked = block.status === "blocked";
                  return (
                    <div key={c.id} className="relative" style={{ height: ROW_H }}>
                      <div
                        className={`absolute inset-x-1 z-10 overflow-hidden rounded-lg border px-2 ${style}`}
                        style={{ height: spanH }}
                        title={`${block.label} · ${label}${!isBlocked ? ` · ${formatIDR(block.price)}` : ""}`}
                        aria-label={`${block.label}, ${label}${!isBlocked ? `, ${formatIDR(block.price)}` : ""}`}
                      >
                        <p className="truncate pt-1 text-[10px] font-bold leading-tight">
                          {block.label}{" "}
                          {block.status === "checked_in" && (
                            <Shuttlecock className="inline-block h-3 w-3 align-[-2px]" />
                          )}
                        </p>
                        <span className="block truncate text-[8px] font-semibold uppercase tracking-wide opacity-80">
                          {label}
                        </span>
                      </div>
                    </div>
                  );
                }
                if (block) {
                  // continuation row of a multi-hour block — render spacer
                  return <div key={c.id} style={{ height: ROW_H }} />;
                }
                return (
                  <div key={c.id} style={{ height: ROW_H }}>
                    <Link
                      href={`/app/booking/baru?date=${dateISO}&court=${c.id}&hour=${h}`}
                      className={`manager-tap mx-0.5 flex h-full items-center justify-center rounded-md border border-dashed text-[11px] transition hover:bg-zinc-100 dark:hover:bg-zinc-800 ${
                        h >= pricing.dayEndHour
                          ? "border-amber-300 text-amber-500 dark:border-amber-800 dark:text-amber-400"
                          : "border-emerald-300 text-emerald-400 dark:border-emerald-800 dark:text-emerald-500"
                      }`}
                      title={`Booking ${hourLabel(h)} · ${c.name}`}
                      aria-label={`Buat booking ${hourLabel(h)} di ${c.name}`}
                    >
                      +
                    </Link>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
