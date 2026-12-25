import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-11 w-48" />
      <Skeleton className="h-44 w-full rounded-3xl" />
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  );
}
