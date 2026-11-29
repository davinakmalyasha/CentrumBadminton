import { requireOwnerPage } from "@/lib/guard";
import { DataUnavailable, firstError } from "@/components/app/EmptyState";
import KantinSubnav from "@/components/app/kantin/KantinSubnav";
import { EditProductRow, NewProductForm } from "@/components/app/kantin/ProductForms";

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

export default async function KantinProdukPage() {
  const supabase = await requireOwnerPage();
  const productsRes = await supabase
    .from("kantin_products")
    .select("id,name,category,price,cost_price,track_stock,stock,low_stock_threshold,is_active")
    .order("category")
    .order("name");

  const readError = firstError(productsRes);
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
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-black tracking-tight text-zinc-900 dark:text-zinc-50">
          Produk Kantin
        </h1>
        <p className="mt-0.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
          {products.length} produk · ketuk nama untuk mengubah harga/modal
        </p>
      </div>

      <KantinSubnav active="/app/kantin/produk" isOwner />

      {readError ? (
        <DataUnavailable detail={readError} />
      ) : (
        <>
          {capped && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
              Daftar produk dibatasi oleh server, jadi sebagian produk tidak
              tampil di sini.
            </p>
          )}

          <NewProductForm />

          <ul className="space-y-2">
            {[...grouped.entries()].map(([cat, list]) => (
              <li key={cat}>
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                  {cat}
                </p>
                <ul className="space-y-2">
                  {list.map((p) => (
                    <EditProductRow key={p.id} product={p} />
                  ))}
                </ul>
              </li>
            ))}
            {products.length === 0 && (
              <li className="rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
                Belum ada produk — tambah di form atas.
              </li>
            )}
          </ul>
        </>
      )}
    </div>
  );
}
