import PageSkeleton from "@/components/app/PageSkeleton";

export default function Loading() {
  return (
    <PageSkeleton
      variant="form"
      title={
        <h1 className="text-xl font-black tracking-tight text-zinc-900 dark:text-zinc-50">
          Booking Baru
        </h1>
      }
      subtitle={
        <p className="mt-0.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
          Catat booking walk-in atau WhatsApp.
        </p>
      }
    />
  );
}
