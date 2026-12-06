import PageSkeleton from "@/components/app/PageSkeleton";

export default function Loading() {
  return (
    <PageSkeleton
      variant="list"
      subtitle={
        <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
          Maintenance / private event — booking di jam ini akan ditolak, dan
          disappear dari jadwal publik.
        </p>
      }
    />
  );
}
