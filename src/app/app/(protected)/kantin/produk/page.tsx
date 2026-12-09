import { Suspense, cache } from "react";
import { requireOwnerPage } from "@/lib/guard";
import { DataUnavailable, firstError } from "@/components/app/EmptyState";
import KantinSubnav from "@/components/app/kantin/KantinSubnav";
import { EditProductRow, NewProductForm } from "@/components/app/kantin/ProductForms";
import { ValueBar } from "@/components/app/PageSkeleton";
import { Inbox } from "lucide-react";

export const metadata = { title: "Kantin · Produk · Centrum Manager" };

type PRow = {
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



/**
 * Static frame first: heading, subnav and the new-product form are pure UI
 * (the form posts a server action and needs no reads), so they render
 * instantly — including on a read failure, where previously the whole page
 * was replaced by the error. The product list arrives in the island.
 */
export default async function KantinProdukPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-black tracking-tight text-zinc-900 dark:text-zinc-50">
          Produk Kantin
        </h1>
        <p className="mt-0.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
          <Suspense
            fallback={
              <>
                <ValueBar className="h-3 w-20" /> produk · ketuk nama untuk
                mengubah harga/modal
              </>
            }
          >
            <ProductCount />
          </Suspense>
        </p>
      </div>

      <KantinSubnav active="/app/kantin/produk" isOwner />

      <NewProductForm />

      <Suspense fallback={<ProductListFallback />}>
        <ProductList />
      </Suspense>
    </div>
  );
}

/**
 * One products read per request, shared by the subtitle count and the
 * list (previously two reads of the same table per navigation).
 */
const getProducts = cache(async () => {
  const supabase = await requireOwnerPage();
  return supabase
    .from("kantin_products")
    .select("id,name,category,price,cost_price,track_stock,stock,low_stock_threshold,is_active")
    .order("category")
    .order("name");
});

/** Just the count in the subtitle — separate from the list island so the
 *  subtitle never waits for the full product rows. */
async function ProductCount() {
  const productsRes = await getProducts();
  const count = (productsRes.data ?? []).length;
  return (
    <>
      {productsRes.truncated ? "1000+" : count} produk · ketuk nama untuk
      mengubah harga/modal
    </>
  );
}

/** Product row frames — names/prices are the data. */
function ProductListFallback() {
  return (
    <ul className="space-y-2" aria-busy="true">
      <span role="status" className="sr-only">
        Memuat…
      </span>
      {[0, 1, 2].map((i) => (
        <li
          key={i}
          className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-zinc-300 bg-white p-3.5 dark:border-zinc-700 dark:bg-zinc-900"
        >
          <ValueBar className="h-4 w-40 max-w-full" />
          <ValueBar className="h-4 w-20 shrink-0" />
        </li>
      ))}
    </ul>
  );
}

async function ProductList() {
  const productsRes = await getProducts();

  const readError = firstError(productsRes);
  if (readError) {
    return <DataUnavailable detail={readError} />;
  }
  const capped = productsRes.truncated === true;
  const products = (productsRes.data ?? []) as PRow[];

  // group by category preserving order
  const grouped = new Map<string, PRow[]>();
  for (const p of products) {
    const list = grouped.get(p.category) ?? [];
    list.push(p);
    grouped.set(p.category, list);
  }

  return (
    <>
      {capped && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
          Daftar produk dibatasi oleh server, jadi sebagian produk tidak
          tampil di sini.
        </p>
      )}

      <ul className="space-y-2">
        {[...grouped.entries()].map(([cat, list]) => (
          <li key={cat}>
            <p className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
              {cat}
            </p>
            <ul className="manager-stagger space-y-2">
              {list.map((p) => (
                <EditProductRow key={p.id} product={p} />
              ))}
            </ul>
          </li>
        ))}
        {products.length === 0 && (
          <li className="manager-rise rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
            <span
              aria-hidden="true"
              className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
            >
              <Inbox className="h-5 w-5" strokeWidth={1.75} />
            </span>
            Belum ada produk — tambah di form atas.
          </li>
        )}
      </ul>
    </>
  );
}
