import { BotIcon, ServerIcon, UsersIcon } from "lucide-react"
import { cn } from "cn"

export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase()
}

export function IdentityAvatar({
  name,
  kind = "person",
  size = "sm",
  className,
}: {
  name: string
  kind?: "person" | "agent" | "group" | "system"
  size?: "xs" | "sm" | "md"
  className?: string
}) {
  const sizeClass =
    size === "xs"
      ? "size-5 text-[9px]"
      : size === "md"
        ? "size-7 text-[10px]"
        : "size-6 text-[10px]"
  const iconClass = size === "xs" ? "size-3" : size === "md" ? "size-3.5" : "size-3.5"

  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full font-semibold",
        sizeClass,
        kind === "agent"
          ? "bg-[#e7f3f8] text-[#2383e2] dark:bg-[#1e3142] dark:text-[#79b8ff]"
          : kind === "group" || kind === "system"
            ? "bg-muted text-muted-foreground"
            : "bg-[#eaeae8] text-[#37352f] dark:bg-[#333333] dark:text-[#ebebea]",
        className
      )}
    >
      {kind === "agent" ? (
        <BotIcon className={iconClass} />
      ) : kind === "system" ? (
        <ServerIcon className={iconClass} />
      ) : kind === "group" ? (
        <UsersIcon className={iconClass} />
      ) : (
        initialsOf(name)
      )}
    </span>
  )
}
