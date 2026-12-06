import { Suspense } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { requireOwnerPage } from "@/lib/guard";
import { DataUnavailable, EmptyState, firstError } from "@/components/app/EmptyState";
import { formatIDR, todayISO } from "@/lib/availability";
import { addMonths, currentMonthKey, monthEndExclusive, monthStart, formatMonthLabel } from "@/lib/months";
import ExpenseForm from "@/components/app/ExpenseForm";
import DeleteExpenseButton from "@/components/app/DeleteExpenseButton";
import { ValueBar } from "@/components/app/PageSkeleton";

export const metadata = { title: "Pengeluaran · Centrum Manager" };

type ERow = {
  id: string;
  category: string;
  amount: number;
  note: string | null;
  spent_at: string;
};

type Supabase = Awaited<ReturnType<typeof requireOwnerPage>>;

/**
 * Static frame first: heading, month stepper and the entry form need only
 * the URL's month, so they paint instantly. The month's total + rows arrive
 * in the island, whose fallback is the dark total strip with a bar value.
 */
export default async function PengeluaranPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const sp = await searchParams;
  const today = todayISO();
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : currentMonthKey();

  const supabase = await requireOwnerPage();

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-black tracking-tight text-zinc-900 dark:text-zinc-50">
          Pengeluaran
        </h1>
        <p className="mt-0.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
          Catat biaya listrik, gaji, dan operasional lainnya.
        </p>
      </div>

      <div className="flex items-center justify-between gap-2">
        <Link
          href={`/app/pengeluaran?month=${addMonths(month, -1)}`}
          className="manager-tap flex h-9 w-9 min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-100"
          aria-label="Bulan sebelumnya"
        >
          <ChevronLeft className="h-4 w-4" />
        </Link>
        <p className="text-sm font-extrabold capitalize tracking-tight text-zinc-900 dark:text-zinc-50">
          {formatMonthLabel(month)}
        </p>
        <Link
          href={`/app/pengeluaran?month=${addMonths(month, 1)}`}
          className="manager-tap flex h-9 w-9 min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-100"
          aria-label="Bulan berikutnya"
        >
          <ChevronRight className="h-4 w-4" />
        </Link>
      </div>

      <ExpenseForm today={today} />

      <Suspense fallback={<ExpenseListFallback />}>
        <ExpenseList supabase={supabase} month={month} />
      </Suspense>
    </div>
  );
}

/** Dark total strip + row frames: real labels, skeleton values. */
function ExpenseListFallback() {
  return (
    <div aria-busy="true" className="space-y-4">
      <span role="status" className="sr-only">
        Memuat…
      </span>
      <div className="flex items-center justify-between rounded-2xl border border-zinc-900 bg-zinc-900 px-4 py-3 text-white dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50">
        <span className="text-xs font-bold uppercase tracking-widest text-zinc-400">
          Total bulan ini
        </span>
        <ValueBar tone="dark" className="h-6 w-32" />
      </div>
      <ul className="divide-y divide-zinc-200 dark:divide-zinc-800 overflow-hidden rounded-2xl border border-dashed border-zinc-300 bg-white dark:border-zinc-700 dark:bg-zinc-900">
        {[0, 1, 2].map((i) => (
          <li key={i} className="flex items-center justify-between px-3.5 py-2.5">
            <div className="min-w-0">
              <ValueBar className="h-4 w-36 max-w-full" />
              <p className="mt-1">
                <ValueBar className="h-3 w-24" />
              </p>
            </div>
            <ValueBar className="h-4 w-20 shrink-0" />
          </li>
        ))}
      </ul>
    </div>
  );
}

async function ExpenseList({
  supabase,
  month,
}: {
  supabase: Supabase;
  month: string;
}) {
  const expensesRes = await supabase
    .from("expenses")
    .select("id,category,amount,note,spent_at")
    .gte("spent_at", monthStart(month))
    .lt("spent_at", monthEndExclusive(month))
    .order("spent_at", { ascending: false });

  const rows = (expensesRes.data ?? []) as ERow[];
  const total = rows.reduce((a, b) => a + Number(b.amount), 0);
  const readError = firstError(expensesRes);
  const capped = expensesRes.truncated === true;

  if (readError) {
    return <DataUnavailable detail={readError} />;
  }

  return (
    <>
      {capped && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
          Daftar pengeluaran dibatasi oleh server, jadi total bulan ini
          bisa kurang dari sebenarnya.
        </p>
      )}

      <div className="flex items-center justify-between rounded-2xl border border-zinc-900 bg-zinc-900 px-4 py-3 text-white dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50">
        <span className="text-xs font-bold uppercase tracking-widest text-zinc-400">
          Total bulan ini
        </span>
        <span className="text-xl font-black text-white">{formatIDR(total)}</span>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="Belum ada pengeluaran bulan ini"
          body="Catat biaya listrik, gaji, atau pengeluaran lain di form atas supaya laba bersih di Laporan akurat."
        />
      ) : (
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-800 overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
          {rows.map((e) => (
            <li key={e.id} className="flex items-center justify-between px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-zinc-900 dark:text-zinc-50">
                  {e.category}
                  {e.note && (
                    <span className="ml-2 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                      {e.note}
                    </span>
                  )}
                </p>
                <p className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                  {new Intl.DateTimeFormat("id-ID", {
                    day: "numeric",
                    month: "short",
                    timeZone: "Asia/Jakarta",
                  }).format(new Date(`${e.spent_at}T00:00:00+07:00`))}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <span className="text-sm font-black text-red-500">
                  −{formatIDR(Number(e.amount))}
                </span>
                <DeleteExpenseButton expenseId={e.id} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
