import PageSkeleton from "@/components/app/PageSkeleton";

/**
 * Instant shell, skeleton data: AppShell (sidebar/header) already painted,
 * so this only stands in for the Beranda content while its reads resolve.
 * Child segments ship their own loading.tsx with a matching shape.
 */
export default function Loading() {
  return <PageSkeleton variant="dashboard" />;
}
