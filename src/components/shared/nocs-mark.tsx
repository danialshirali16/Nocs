import { cn } from "cn"

export function NocsMark({
  size = "sm",
  className,
}: {
  size?: "sm" | "md"
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center bg-primary text-primary-foreground shadow-[0_1px_2px_rgba(17,122,70,0.22)]",
        size === "md" ? "size-9 rounded-[10px]" : "size-6 rounded-[7px]",
        className
      )}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className={size === "md" ? "size-5" : "size-4"}
      >
        <path
          d="M6.5 4.25h7.25L17.5 8v11.75h-11V4.25Z"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path d="M13.5 4.5V8.5h4" stroke="currentColor" strokeWidth="1.75" />
        <path d="M9 12.25h5.5M9 15.5h5.5" stroke="currentColor" strokeWidth="1.75" />
      </svg>
    </span>
  )
}
