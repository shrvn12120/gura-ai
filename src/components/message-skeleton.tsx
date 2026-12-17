"use client";

import { Skeleton } from "@/components/ui/skeleton";

export function MessageSkeleton() {
  return (
    <div className="space-y-6">
      {/* First User Message Skeleton */}
      <div className="flex justify-end">
        <div className="w-52 sm:w-64 rounded-2xl rounded-br-sm bg-zinc-200/70 dark:bg-zinc-800/80 px-4 py-3.5">
          <Skeleton className="h-2.5 w-full rounded-md bg-zinc-300/80 dark:bg-zinc-700" />
        </div>
      </div>

      {/* First Assistant Response Skeleton */}
      <div className="flex items-start gap-3 justify-start">
        <Skeleton className="mt-0.5 hidden sm:block h-7 w-7 shrink-0 rounded-full bg-zinc-200 dark:bg-zinc-800" />
        <div className="max-w-[95%] sm:max-w-[88%] w-full py-1.5 space-y-2.5">
          <Skeleton className="h-2.5 w-[92%] rounded-md bg-zinc-200 dark:bg-zinc-800" />
          <Skeleton className="h-2.5 w-[78%] rounded-md bg-zinc-200 dark:bg-zinc-800" />
          <Skeleton className="h-2.5 w-[86%] rounded-md bg-zinc-200 dark:bg-zinc-800" />
          <Skeleton className="h-2.5 w-[45%] rounded-md bg-zinc-200 dark:bg-zinc-800" />
        </div>
      </div>

      {/* Second User Message Skeleton */}
      <div className="flex justify-end">
        <div className="w-40 sm:w-48 rounded-2xl rounded-br-sm bg-zinc-200/70 dark:bg-zinc-800/80 px-4 py-3.5">
          <Skeleton className="h-2.5 w-full rounded-md bg-zinc-300/80 dark:bg-zinc-700" />
        </div>
      </div>

      {/* Second Assistant Response Skeleton */}
      <div className="flex items-start gap-3 justify-start opacity-60">
        <Skeleton className="mt-0.5 hidden sm:block h-7 w-7 shrink-0 rounded-full bg-zinc-200 dark:bg-zinc-800" />
        <div className="max-w-[95%] sm:max-w-[88%] w-full py-1.5 space-y-2.5">
          <Skeleton className="h-2.5 w-[88%] rounded-md bg-zinc-200 dark:bg-zinc-800" />
          <Skeleton className="h-2.5 w-[70%] rounded-md bg-zinc-200 dark:bg-zinc-800" />
          <Skeleton className="h-2.5 w-[82%] rounded-md bg-zinc-200 dark:bg-zinc-800" />
          <Skeleton className="h-2.5 w-[55%] rounded-md bg-zinc-200 dark:bg-zinc-800" />
        </div>
      </div>
    </div>
  );
}
