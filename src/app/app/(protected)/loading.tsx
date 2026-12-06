import PageSkeleton from "@/components/app/PageSkeleton";

/**
 * Instant shell, skeleton data: AppShell (sidebar/header) already painted,
 * and the real Beranda heading renders here too — only the figures below
 * are bars while reads resolve. Pages stream their own static frame next;
 * this covers the gap until the first RSC byte lands.
 *
 * No date computation here on purpose: loading boundaries are prerendered
 * as part of the static shell, and reading the clock during prerender is
 * an unstable-value build error under Cache Components. The full dated
 * heading arrives with the page frame.
 */
export default function Loading() {
  return (
    <PageSkeleton
      variant="dashboard"
      title={
        <h1 className="flex flex-wrap items-baseline gap-2 text-lg font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50">
          Hari Ini
        </h1>
      }
    />
  );
}
