import { cn } from "cn"

export function TechnicalDetails({
  rows,
  children,
  label = "Technical details",
  className,
}: {
  rows?: Array<[string, React.ReactNode]>
  children?: React.ReactNode
  label?: string
  className?: string
}) {
  return (
    <details
      className={cn(
        "group rounded-lg border border-border bg-muted/20 px-3 py-2 text-xs text-muted-foreground",
        className
      )}
    >
      <summary className="cursor-pointer list-none font-medium text-muted-foreground hover:text-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="inline-block text-[9px] transition-transform group-open:rotate-90"
          >
            ▶
          </span>
          {label}
        </span>
      </summary>
      {rows ? (
        <dl className="mt-2.5 space-y-1.5">
          {rows.map(([term, value]) => (
            <div key={term} className="flex gap-3">
              <dt className="w-24 shrink-0 text-muted-foreground">{term}</dt>
              <dd className="min-w-0 break-all font-mono text-[11px] text-foreground/85">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {children ? <div className="mt-2.5">{children}</div> : null}
    </details>
  )
}
