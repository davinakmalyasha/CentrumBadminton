import { Suspense } from "react";
import { requireOwnerPage } from "@/lib/guard";
import { todayISO } from "@/lib/availability";
import BlockForm from "@/components/app/BlockForm";
import DeleteBlockButton from "@/components/app/DeleteBlockButton";
import { DataUnavailable, EmptyState, firstError } from "@/components/app/EmptyState";
import { ValueBar } from "@/components/app/PageSkeleton";

export const metadata = { title: "Blokir Jadwal · Centrum Manager" };

type BlockRow = {
  id: string;
  court_id: string | null;
  block_date: string;
  start_time: string;
  end_time: string;
  reason: string;
};

type Supabase = Awaited<ReturnType<typeof requireOwnerPage>>;

/**
 * Static frame first: intro text paints instantly; the form (needs the
 * court list) and the active-blocks list arrive in one island, whose
 * fallback is form + row frames under the real section heading.
 */
export default async function BlokirPage() {
  const supabase = await requireOwnerPage();
  const today = todayISO();

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
          Maintenance / private event — booking di jam ini akan ditolak, dan
          disappear dari jadwal publik.
        </p>
      </div>

      <Suspense fallback={<BlokirFallback />}>
        <BlokirData supabase={supabase} today={today} />
      </Suspense>
    </div>
  );
}

function BlokirFallback() {
  return (
    <div aria-busy="true" className="space-y-4">
      <span role="status" className="sr-only">
        Memuat…
      </span>
      <ValueBar className="h-40 w-full" />
      <section>
        <h2 className="mb-2 text-sm font-extrabold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          Aktif
        </h2>
        <ul className="space-y-2">
          {[0, 1].map((i) => (
            <li
              key={i}
              className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-zinc-300 px-3.5 py-2.5 dark:border-zinc-700"
            >
              <div className="min-w-0">
                <ValueBar className="h-4 w-40 max-w-full" />
                <p className="mt-1">
                  <ValueBar className="h-3 w-52 max-w-full" />
                </p>
              </div>
              <ValueBar className="h-8 w-16 shrink-0" />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

async function BlokirData({
  supabase,
  today,
}: {
  supabase: Supabase;
  today: string;
}) {
  const [courtsRes, blocksRes] = await Promise.all([
    supabase.from("courts").select("id,name").eq("is_active", true).order("sort_order"),
    supabase
      .from("court_blocks")
      .select("*")
      .gte("block_date", today)
      .order("block_date")
      .order("start_time"),
  ]);

  // Without this, a proxy outage rendered "Tidak ada blokir mendatang." —
  // the same words as a genuinely empty list, so a failed read looked like
  // a quiet calendar.
  const readError = firstError(courtsRes, blocksRes);
  if (readError) {
    return <DataUnavailable detail={readError} />;
  }

  const blocks = (blocksRes.data ?? []) as BlockRow[];
  const courtList = (courtsRes.data ?? []) as Array<{ id: string; name: string }>;
  // Resolve the court name from the list we already loaded.
  //
  // The query used to ask for `courts(name)` as an embedded relation, but
  // `.select()` is a no-op in this connector and the court_blocks row
  // shape carries no court name, so every block rendered as the literal
  // fallback "Lapangan" — including blocks on Court 2, which the owner
  // could not tell apart.
  const courtName = (id: string | null) =>
    id ? courtList.find((c) => c.id === id)?.name ?? "Lapangan" : "Semua lapangan";

  return (
    <>
      <BlockForm courts={courtList} today={today} />

      <section>
        <h2 className="mb-2 text-sm font-extrabold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          Aktif ({blocks.length})
        </h2>
        {blocks.length === 0 ? (
          <EmptyState
            title="Tidak ada blokir mendatang"
            body="Kalau ada lapangan yang perlu diperbaiki atau disewa untuk acara pribadi, blokir di sini — booking pada jam itu akan ditolak."
          />
        ) : (
          <ul className="space-y-2">
            {blocks.map((b) => {
              const d = new Intl.DateTimeFormat("id-ID", {
                weekday: "short",
                day: "numeric",
                month: "short",
                timeZone: "Asia/Jakarta",
              }).format(new Date(`${b.block_date}T00:00:00+07:00`));
              return (
                <li
                  key={b.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50/60 px-3.5 py-2.5 dark:border-red-900/60 dark:bg-red-950/30"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-black text-red-600 dark:text-red-300">
                      {d} · {String(b.start_time).slice(0, 5)}–{String(b.end_time).slice(0, 5)}
                    </p>
                    <p className="text-[11px] font-semibold break-words text-zinc-600 dark:text-zinc-200">
                      {b.court_id ? courtName(b.court_id) : courtName(null)} · {b.reason}
                    </p>
                  </div>
                  <DeleteBlockButton blockId={b.id} />
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
