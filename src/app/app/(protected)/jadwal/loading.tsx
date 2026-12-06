import PageSkeleton from "@/components/app/PageSkeleton";

// Static title only: this boundary is prerendered with the shell, so no
// clock reads (see (protected)/loading.tsx).
export default function Loading() {
  return (
    <PageSkeleton
      variant="timeline"
      title={
        <div className="text-center">
          <h1 className="text-xl font-black tracking-tight text-zinc-900 dark:text-zinc-50">
            Hari Ini
          </h1>
        </div>
      }
    />
  );
}
