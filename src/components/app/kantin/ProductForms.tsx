"use client";

import { useActionState, useEffect, useState } from "react";
import { Check, Trash2 } from "lucide-react";
import ConfirmActionButton from "../ConfirmAction";
import {
  deleteProduct,
  toggleProductActive,
  upsertProduct,
  type KantinActionState,
} from "@/app/app/(protected)/kantin/actions";
import { KANTIN_CATEGORIES, categoryLabel } from "@/lib/kantin";
import { formatIDR } from "@/lib/availability";

const initial: KantinActionState = { error: null };

const field =
  "min-h-[44px] min-w-0 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100";
const label = "mb-1 block text-xs font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400";

export function NewProductForm() {
  // sports_kantin_products has no unique constraint on name, so a form that
  // kept its values after a successful submit let a second tap create a
  // duplicate product. Remount on success to clear the fields.
  const [formKey, setFormKey] = useState(0);
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    if (!justAdded) return;
    const timer = setTimeout(() => setJustAdded(false), 5000);
    return () => clearTimeout(timer);
  }, [justAdded]);

  return (
    <NewProductFields
      key={formKey}
      onSaved={() => {
        setJustAdded(true);
        setFormKey((k) => k + 1);
      }}
      justAdded={justAdded}
    />
  );
}

function NewProductFields({
  onSaved,
  justAdded,
}: {
  onSaved: () => void;
  justAdded: boolean;
}) {
  const [state, formAction, pending] = useActionState(upsertProduct, initial);
  const [track, setTrack] = useState(false);

  useEffect(() => {
    if (state.ok) onSaved();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.ok]);

  return (
    <form
      action={formAction}
      className="space-y-3 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-3 dark:border-zinc-700 dark:bg-zinc-900"
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="sm:col-span-1">
          <label htmlFor="npname" className={label}>
            Nama produk
          </label>
          <input id="npname" name="name" required placeholder="cth. Es Jeruk" className={field} />
        </div>
        <div>
          <label htmlFor="npcat" className={label}>
            Kategori
          </label>
          <select id="npcat" name="category" className={field} defaultValue="minuman">
            {KANTIN_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {categoryLabel(c)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div>
          <label htmlFor="npprice" className={label}>
            Harga jual
          </label>
          <input id="npprice" name="price" inputMode="numeric" required placeholder="5000" className={field} />
        </div>
        <div>
          <label htmlFor="npcost" className={label}>
            Harga modal (untuk laba)
          </label>
          <input id="npcost" name="cost_price" inputMode="numeric" placeholder="2000" className={field} />
        </div>
      </div>
      <label className="flex min-h-[44px] items-center gap-2 text-xs font-semibold text-zinc-600 dark:text-zinc-300">
        <input
          type="checkbox"
          name="track_stock"
          value="1"
          checked={track}
          onChange={(e) => setTrack(e.target.checked)}
          className="h-4 w-4 accent-zinc-900"
        />
        Lacak stok (kurangi otomatis saat terjual)
      </label>
      {track && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div>
            <label htmlFor="npstock" className={label}>
              Stok awal
            </label>
            <input id="npstock" name="stock" inputMode="numeric" placeholder="24" className={field} />
          </div>
          <div>
            <label htmlFor="npthr" className={label}>
              Batas stok menipis
            </label>
            <input id="npthr" name="threshold" inputMode="numeric" defaultValue={5} className={field} />
          </div>
        </div>
      )}
      {state.error && <p role="alert" className="text-xs font-semibold text-red-500 dark:text-red-400">{state.error}</p>}
      {justAdded && (
        <p role="status" className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Produk ditambahkan</p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="manager-tap min-h-[44px] w-full rounded-xl bg-zinc-900 py-2 text-xs font-black text-white transition hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
      >
        {pending ? "Menyimpan…" : "Tambah Produk"}
      </button>
    </form>
  );
}

export function EditProductRow({
  product,
}: {
  product: {
    id: string;
    name: string;
    category: string;
    price: number;
    cost_price: number;
    track_stock: boolean;
    stock: number | null;
    low_stock_threshold: number;
    is_active: boolean;
  };
}) {
  const [savedAt, setSavedAt] = useState(0);
  const [editState, editAction, editPending] = useActionState(
    async (prev: KantinActionState, formData: FormData) => {
      const next = await upsertProduct(prev, formData);
      if (next.ok) setSavedAt(Date.now());
      return next;
    },
    initial
  );
  const [toggleState, toggleAction, togglePending] = useActionState(toggleProductActive, initial);
  const [delState, delAction, delPending] = useActionState(deleteProduct, initial);
  const [open, setOpen] = useState(false);
  // Hide "Tersimpan" after a moment instead of leaving it on screen until
  // the next edit.
  useEffect(() => {
    if (!savedAt) return;
    const timer = setTimeout(() => setSavedAt(0), 4000);
    return () => clearTimeout(timer);
  }, [savedAt]);

  const err = editState.error || toggleState.error;

  return (
    <li className="rounded-xl bg-zinc-100 p-3 dark:bg-zinc-800">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="manager-tap min-w-0 flex-1 text-left"
          aria-expanded={open}
        >
          <p className="truncate text-sm font-bold text-zinc-900 dark:text-zinc-50">
            {product.name}
            {!product.is_active && (
              <span className="ml-2 rounded-full bg-neutral-200 px-2 py-0.5 text-[9px] font-bold uppercase text-neutral-500 dark:bg-zinc-700 dark:text-zinc-300">
                nonaktif
              </span>
            )}
          </p>
          <p className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            {formatIDR(product.price)} · modal {formatIDR(product.cost_price)} ·{" "}
            {categoryLabel(product.category)}
            {product.track_stock ? ` · stok ${product.stock}` : ""}
          </p>
        </button>
        <form action={toggleAction}>
          <input type="hidden" name="product_id" value={product.id} />
          <input type="hidden" name="active" value={String(!product.is_active)} />
          <button
            type="submit"
            disabled={togglePending}
            aria-label={`${product.is_active ? "Nonaktifkan" : "Aktifkan"} produk ${product.name}`}
            className={`manager-tap min-h-[44px] rounded-lg border px-2.5 py-1.5 text-[10px] font-bold transition ${
              product.is_active
                ? "border-emerald-300 bg-emerald-50 text-emerald-600 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                : "border-neutral-300 bg-neutral-100 text-neutral-500 dark:border-zinc-600 dark:bg-zinc-700 dark:text-zinc-300"
            }`}
          >
            {product.is_active ? "Aktif" : "Nonaktif"}
          </button>
        </form>
        <ConfirmActionButton
          formAction={delAction}
          fields={{ product_id: product.id }}
          pending={delPending}
          error={delState.error}
          title="Hapus produk?"
          description="Produk dihapus dari katalog. Riwayat penjualan yang sudah tercatat tetap tersimpan."
          confirmLabel="Ya, hapus"
          triggerLabel={`Hapus produk ${product.name}`}
          triggerClassName="manager-tap flex h-11 w-11 items-center justify-center rounded-lg border border-red-200 bg-white text-red-500 transition hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:outline-none dark:border-red-900/60 dark:bg-zinc-900 dark:text-red-300 dark:hover:bg-red-950/40"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </ConfirmActionButton>
      </div>

      {open && (
        <form action={editAction} className="manager-rise mt-3 space-y-2 border-t border-zinc-200 pt-3 dark:border-zinc-700">
          <input type="hidden" name="product_id" value={product.id} />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={label} htmlFor={`ep-name-${product.id}`}>
                Nama
              </label>
              <input
                id={`ep-name-${product.id}`}
                name="name"
                defaultValue={product.name}
                required
                className={field}
              />
            </div>
            <div>
              <label className={label} htmlFor={`ep-cat-${product.id}`}>
                Kategori
              </label>
              <select
                id={`ep-cat-${product.id}`}
                name="category"
                defaultValue={product.category}
                className={field}
              >
                {[...new Set([product.category, ...KANTIN_CATEGORIES])].map((c) => (
                  <option key={c} value={c}>
                    {categoryLabel(c)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={label} htmlFor={`ep-price-${product.id}`}>
                Harga jual
              </label>
              <input
                id={`ep-price-${product.id}`}
                name="price"
                inputMode="numeric"
                defaultValue={String(product.price)}
                required
                className={field}
              />
            </div>
            <div>
              <label className={label} htmlFor={`ep-cost-${product.id}`}>
                Harga modal
              </label>
              <input
                id={`ep-cost-${product.id}`}
                name="cost_price"
                inputMode="numeric"
                defaultValue={String(product.cost_price)}
                className={field}
              />
            </div>
          </div>
          <label className="flex min-h-[44px] items-center gap-2 text-xs font-semibold text-zinc-600 dark:text-zinc-300">
            <input
              type="checkbox"
              name="track_stock"
              value="1"
              defaultChecked={product.track_stock}
              className="h-4 w-4 accent-zinc-900"
            />
            Lacak stok
          </label>
          <div>
            <label className={label} htmlFor={`ep-thr-${product.id}`}>
              Batas stok menipis
            </label>
            <input
              id={`ep-thr-${product.id}`}
              name="threshold"
              inputMode="numeric"
              defaultValue={String(product.low_stock_threshold)}
              className={field}
            />
          </div>
          {editState.error && <p role="alert" className="text-xs font-semibold text-red-500 dark:text-red-400">{editState.error}</p>}
          {savedAt > 0 && <p role="status" className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Tersimpan</p>}
          <button
            type="submit"
            disabled={editPending}
            className="manager-tap inline-flex items-center gap-1 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-black text-white transition hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
          >
            {editPending ? "Menyimpan…" : (
              <>
                <Check className="h-3.5 w-3.5" /> Simpan
              </>
            )}
          </button>
        </form>
      )}

      {err && <p role="alert" className="mt-1 text-[10px] font-semibold text-red-500 dark:text-red-400">{err}</p>}
    </li>
  );
}
