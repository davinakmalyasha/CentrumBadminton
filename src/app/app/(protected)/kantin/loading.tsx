import PageSkeleton from "@/components/app/PageSkeleton";

export default function Loading() {
  return (
    <PageSkeleton
      variant="grid"
      title={
        <h1 className="text-xl font-black tracking-tight text-zinc-900 dark:text-zinc-50">
          Kantin
        </h1>
      }
      subtitle={
        <p className="mt-0.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
          Ketuk produk untuk masuk keranjang — total dihitung otomatis dari
          harga tersimpan.
        </p>
      }
    />
  );
}
