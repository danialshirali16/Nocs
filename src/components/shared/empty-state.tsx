import { cn } from "cn"

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ReactNode
  title: React.ReactNode
  description?: React.ReactNode
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-start rounded-lg border border-dashed border-border bg-panel px-5 py-7",
        className
      )}
    >
      {icon ? (
        <span className="flex size-8 items-center justify-center rounded-md bg-muted text-muted-foreground">
          {icon}
        </span>
      ) : null}
      <h2 className={cn("text-sm font-semibold text-foreground", icon && "mt-3")}>{title}</h2>
      {description ? (
        <p className="mt-1 max-w-md text-[13px] leading-5 text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-4 flex flex-wrap gap-2">{action}</div> : null}
    </div>
  )
}
