"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus, ShoppingBasket, Trash2, Undo2 } from "lucide-react";
import { recordSale, type KantinActionState } from "@/app/app/(protected)/kantin/actions";
import { cartTotal, categoryLabel } from "@/lib/kantin";
import { formatIDR } from "@/lib/availability";

export interface PosProduct {
  id: string;
  name: string;
  category: string;
  price: number;
  track_stock: boolean;
  stock: number;
  low_stock_threshold: number;
}

export interface PosBooking {
  id: string;
  label: string;
}

const initial: KantinActionState = { error: null };

export default function KantinPos({
  products,
  bookings,
}: {
  products: PosProduct[];
  bookings: PosBooking[];
}) {
  const [cart, setCart] = useState<Record<string, number>>({});
  const [category, setCategory] = useState<string>("all");
  const [method, setMethod] = useState<"cash" | "qris">("cash");
  const [details, setDetails] = useState(false);
  const [removed, setRemoved] = useState<{ id: string; name: string; qty: number } | null>(null);
  const [success, setSuccess] = useState<{ message: string; at: number } | null>(null);
  const barRef = useRef<HTMLFormElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);

  // A recorded sale must start a fresh transaction: leaving items in the
  // cart invited duplicate "Catat" taps (double sale + double stock hit).
  // Clearing inside the action (not an effect) guarantees it runs on every
  // successful submit.
  const [state, formAction, pending] = useActionState(
    async (prev: KantinActionState, formData: FormData) => {
      const res = await recordSale(prev, formData);
      if (res.error) {
        setSuccess(null);
      } else {
        setCart({});
        setSuccess({
          message: formatIDR(Number(res.info ?? 0)),
          at: Date.now(),
        });
      }
      return res;
    },
    initial
  );

  // Confirmation banner: transient instead of staying until the next sale.
  useEffect(() => {
    if (!success) return;
    const timer = setTimeout(() => setSuccess(null), 6000);
    return () => clearTimeout(timer);
  }, [success]);

  useEffect(() => {
    if (!removed) return;
    const timer = setTimeout(() => setRemoved(null), 7000);
    return () => clearTimeout(timer);
  }, [removed]);

  const categories = useMemo(
    () => [...new Set(products.map((p) => p.category))],
    [products]
  );
  const visible =
    category === "all" ? products : products.filter((p) => p.category === category);

  const priceById = useMemo(
    () => Object.fromEntries(products.map((p) => [p.id, p.price])),
    [products]
  );
  const lines = Object.entries(cart)
    .map(([id, qty]) => ({ product: products.find((p) => p.id === id)!, qty }))
    .filter((l) => l.product);
  const count = lines.reduce((a, l) => a + l.qty, 0);
  const total = cartTotal(
    lines.map((l) => ({ product_id: l.product.id, qty: l.qty })),
    priceById
  );

  // Reserve exactly the sticky bar's height (including expanded details)
  // by writing the page padding directly. A measured spacer avoids both the
  // old fixed-padding guess and a setState-in-effect render cascade.
  useEffect(() => {
    const page = pageRef.current;
    if (!page) return;
    const update = () => {
      const bar = barRef.current;
      page.style.paddingBottom = bar
        ? `${Math.ceil(bar.getBoundingClientRect().height) + 24}px`
        : "";
    };
    update();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }
    const observer = new ResizeObserver(update);
    if (barRef.current) observer.observe(barRef.current);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [count, details]);

  function add(p: PosProduct) {
    if (p.track_stock && p.stock <= 0) return;
    setCart((c) => {
      const cap = p.track_stock ? Math.min(p.stock, 99) : 99;
      return { ...c, [p.id]: Math.min((c[p.id] ?? 0) + 1, cap) };
    });
  }
  function sub(id: string) {
    setCart((c) => {
      const next = (c[id] ?? 0) - 1;
      const copy = { ...c };
      if (next <= 0) delete copy[id];
      else copy[id] = next;
      return copy;
    });
  }
  /** Remove the whole line (the trash button used to call sub()). */
  function remove(id: string) {
    const qty = cart[id] ?? 0;
    const product = products.find((p) => p.id === id);
    if (!qty || !product) return;
    setRemoved({ id, name: product.name, qty });
    setCart((c) => {
      const copy = { ...c };
      delete copy[id];
      return copy;
    });
  }
  function undoRemove() {
    if (!removed) return;
    const { id, qty } = removed;
    setCart((c) => ({ ...c, [id]: Math.min((c[id] ?? 0) + qty, 99) }));
    setRemoved(null);
  }

  const soldOut = (p: PosProduct) => p.track_stock && p.stock <= 0;

  return (
    <div ref={pageRef} className="space-y-4">
      {removed && (
        <div className="fixed inset-x-0 top-[calc(env(safe-area-inset-top)_+_4.25rem)] z-50 px-4 lg:left-64">
          <div
            role="status"
            aria-live="polite"
            className="manager-toast-in mx-auto flex max-w-3xl items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-white shadow-xl dark:border-zinc-600 dark:bg-zinc-800 lg:max-w-7xl 2xl:max-w-[1700px]"
          >
            <span className="min-w-0 flex-1 truncate">
              {removed.name} dihapus dari keranjang.
            </span>
            <button
              type="button"
              onClick={undoRemove}
              className="manager-tap inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-lg bg-white/10 px-3 font-bold text-white transition hover:bg-white/20"
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
              Urungkan
            </button>
          </div>
        </div>
      )}

      {/* Category chips */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:thin]">
        <button
          type="button"
          onClick={() => setCategory("all")}
          className={`manager-tap min-h-[44px] flex-shrink-0 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
            category === "all"
              ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
              : "border-zinc-200 bg-white text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
          }`}
        >
          Semua
        </button>
        {categories.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCategory(c)}
            className={`manager-tap min-h-[44px] flex-shrink-0 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
              category === c
                ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                : "border-zinc-200 bg-white text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
            }`}
          >
            {categoryLabel(c)}
          </button>
        ))}
      </div>

      {/* Product grid */}
      {products.length === 0 ? (
        <div className="manager-rise rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
          <span
            aria-hidden="true"
            className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
          >
            <ShoppingBasket className="h-5 w-5" strokeWidth={1.75} />
          </span>
          Katalog kosong — owner bisa menambah produk di menu Kantin Produk.
        </div>
      ) : (
        <div className="manager-stagger grid grid-cols-2 gap-2 sm:grid-cols-3">
          {visible.map((p) => {
            const inCart = cart[p.id] ?? 0;
            const out = soldOut(p);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => add(p)}
                disabled={out}
                className={`manager-tap relative rounded-2xl border p-3 text-left transition ${
                  out
                    ? "border-neutral-200 bg-neutral-50 opacity-60 dark:border-zinc-800 dark:bg-zinc-900 dark:opacity-60"
                    : inCart > 0
                      ? "border-zinc-900 bg-zinc-100 dark:border-zinc-100 dark:bg-zinc-800"
                      : "border-zinc-200 bg-white hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-500"
                }`}
              >
                <p className="truncate text-sm font-bold text-zinc-900 dark:text-zinc-50">{p.name}</p>
                <p className="mt-0.5 text-sm font-black text-zinc-600 dark:text-zinc-300">
                  {formatIDR(p.price)}
                </p>
                {p.track_stock && (
                  <span
                    className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${
                      out
                        ? "bg-red-100 text-red-500 dark:bg-red-950/60 dark:text-red-300"
                        : p.stock <= (p.low_stock_threshold || 5)
                          ? "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                          : "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
                    }`}
                  >
                    {out ? "Habis" : `Stok ${p.stock}`}
                  </span>
                )}
                {out && (
                  <span className="sr-only">Stok habis, tidak bisa ditambahkan</span>
                )}
                {inCart > 0 && (
                  <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-zinc-900 text-[10px] font-black text-white dark:bg-zinc-100 dark:text-zinc-900">
                    {inCart}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Success banner */}
      {success && (
        <div role="status" className="manager-toast-in rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
          Penjualan tercatat: {success.message}
        </div>
      )}
      {state.error && (
        <div role="alert" className="manager-toast-in rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 dark:bg-red-950/40 dark:text-red-300">
          {state.error}
        </div>
      )}

      {/* Sticky cart bar. lg:left-64 keeps it clear of the 256px desktop
          rail (the inset-x-0 version slid underneath it at 1024–1279px).
          The mobile offset clears the 60px bottom nav plus the home
          indicator. */}
      {count > 0 && (
        <div className="manager-rise fixed inset-x-0 z-40 bottom-[calc(3.75rem_+_env(safe-area-inset-bottom))] lg:bottom-0 lg:left-64">
          <div className="mx-auto max-w-3xl px-4 pb-2 lg:max-w-7xl lg:px-6 lg:pb-3 2xl:max-w-[1700px]">
            <form
              ref={barRef}
              action={formAction}
              className="rounded-2xl border border-zinc-900/10 bg-zinc-900 p-3 shadow-2xl shadow-zinc-900/20 dark:border-zinc-700 dark:bg-zinc-900"
            >
              <input type="hidden" name="method" value={method} />
              <input
                type="hidden"
                name="items"
                value={JSON.stringify(lines.map((l) => ({ product_id: l.product.id, qty: l.qty })))}
              />

              {/* Cart lines */}
              <div className="manager-scroll max-h-40 space-y-1.5 overflow-y-auto">
                {lines.map((l) => (
                  <div key={l.product.id} className="flex items-center gap-2 text-xs text-white">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{l.product.name}</p>
                      <p className="text-[10px] font-bold text-zinc-400">
                        {formatIDR(l.product.price * l.qty)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => sub(l.product.id)}
                        className="manager-tap flex h-11 w-11 items-center justify-center rounded-lg bg-white/10 transition hover:bg-white/20"
                        aria-label={`Kurangi ${l.product.name}`}
                      >
                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <span className="w-6 text-center font-black" aria-label={`Jumlah ${l.product.name}: ${l.qty}`}>
                        {l.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => add(l.product)}
                        className="manager-tap flex h-11 w-11 items-center justify-center rounded-lg bg-white/10 transition hover:bg-white/20"
                        aria-label={`Tambah ${l.product.name}`}
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(l.product.id)}
                        aria-label={`Hapus ${l.product.name} dari keranjang`}
                        className="manager-tap ml-0.5 flex h-11 w-11 items-center justify-center rounded-lg bg-white/10 text-red-300 transition hover:bg-red-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Optional details */}
              <button
                type="button"
                onClick={() => setDetails((d) => !d)}
                aria-expanded={details}
                className="manager-tap mt-2 min-h-[44px] text-[10px] font-bold uppercase tracking-wide text-zinc-300 transition hover:text-white"
              >
                {details ? "− Sembunyikan detail" : "+ Nama pembeli / catatan / booking (opsional)"}
              </button>
              {details && (
                <div className="manager-rise mt-2 space-y-1.5">
                  <input
                    name="customer_name"
                    aria-label="Nama pembeli (opsional)"
                    placeholder="Nama pembeli (opsional)"
                    className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/10 px-2.5 py-1.5 text-xs text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none"
                  />
                  <input
                    name="note"
                    aria-label="Catatan penjualan (opsional)"
                    placeholder="Catatan (opsional)"
                    className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/10 px-2.5 py-1.5 text-xs text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none"
                  />
                  {bookings.length > 0 && (
                    <select
                      name="booking_id"
                      aria-label="Kaitkan ke booking hari ini (opsional)"
                      className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/10 px-2.5 py-1.5 text-xs text-white focus:border-white/40 focus:outline-none"
                    >
                      <option value="" className="text-zinc-900">
                        Kaitkan ke booking hari ini (opsional)
                      </option>
                      {bookings.map((b) => (
                        <option key={b.id} value={b.id} className="text-zinc-900">
                          {b.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {/* Total + actions */}
              <div className="mt-2.5 flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-zinc-300">
                    <ShoppingBasket className="mr-1 inline h-3 w-3" aria-hidden="true" />
                    {count} item
                  </p>
                  <p className="text-lg font-black leading-tight text-white">{formatIDR(total)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setMethod(method === "cash" ? "qris" : "cash")}
                  aria-pressed={method === "qris"}
                  aria-label={`Metode pembayaran: ${method === "cash" ? "Cash" : "QRIS"}. Ketuk untuk ganti.`}
                  className={`manager-tap min-h-[44px] rounded-xl border px-3 py-2.5 text-xs font-black transition ${
                    method === "cash" ? "border-zinc-100 bg-zinc-100 text-zinc-900 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900" : "border-emerald-400 bg-emerald-500 text-white"
                  }`}
                >
                  {method === "cash" ? "Cash" : "QRIS"}
                </button>
                <button
                  type="submit"
                  disabled={pending}
                  className="manager-tap min-h-[44px] rounded-xl bg-zinc-100 px-4 py-2.5 text-xs font-black text-zinc-900 transition hover:bg-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
                >
                  {pending ? "Menyimpan…" : "Catat"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
