import { Skeleton } from "@/components/ui/skeleton"

export function PageSkeleton({ variant = "document" }: { variant?: "document" | "list" }) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-5 md:px-8">
        <Skeleton className="h-3.5 w-40" />
        <Skeleton className="ml-auto h-8 w-20" />
        <Skeleton className="h-8 w-24" />
      </div>
      <div className="folio-scroll min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[1040px] px-5 pb-24 pt-10 sm:px-8 md:pt-12">
          {variant === "document" ? (
            <div className="mx-auto max-w-[704px]">
              <Skeleton className="h-10 w-3/4" />
              <Skeleton className="mt-4 h-4 w-52" />
              <Skeleton className="mt-10 h-4 w-full" />
              <Skeleton className="mt-2 h-4 w-11/12" />
              <Skeleton className="mt-2 h-4 w-4/5" />
              <Skeleton className="mt-8 h-6 w-40" />
              <Skeleton className="mt-4 h-4 w-full" />
              <Skeleton className="mt-2 h-4 w-10/12" />
              <Skeleton className="mt-2 h-4 w-11/12" />
            </div>
          ) : (
            <div>
              <Skeleton className="h-8 w-56" />
              <Skeleton className="mt-3 h-4 w-40" />
              <div className="mt-8 overflow-hidden rounded-lg border border-border">
                <Skeleton className="h-9 w-full rounded-none" />
                {[0, 1, 2, 3].map((row) => (
                  <div key={row} className="flex items-center gap-3 border-t border-border px-3.5 py-3">
                    <Skeleton className="size-4" />
                    <Skeleton className="h-4 flex-1" style={{ maxWidth: `${[42, 34, 50, 38][row]}%` }} />
                    <Skeleton className="h-3 w-24" />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
