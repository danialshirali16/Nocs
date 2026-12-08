"use client"

import * as React from "react"
import { CheckIcon, CopyIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "cn"

export function CodeBlockPre({
  children,
  ...props
}: React.ComponentPropsWithoutRef<"pre">) {
  const preRef = React.useRef<HTMLPreElement>(null)
  const [copied, setCopied] = React.useState(false)

  async function copy() {
    const text = preRef.current?.innerText ?? ""
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      try {
        const textarea = document.createElement("textarea")
        textarea.value = text
        textarea.setAttribute("readonly", "")
        textarea.style.position = "fixed"
        textarea.style.opacity = "0"
        document.body.appendChild(textarea)
        textarea.select()
        document.execCommand("copy")
        document.body.removeChild(textarea)
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1800)
      } catch {
        // Clipboard unavailable.
      }
    }
  }

  return (
    <div className="group/code relative my-4 max-w-full">
      <pre ref={preRef} {...props} className={cn(props.className, "!pt-10 sm:!pt-4")}>
        {children}
      </pre>
      <Button
        type="button"
        variant="ghost"
        size="xs"
        aria-label={copied ? "Copied code" : "Copy code"}
        title={copied ? "Copied" : "Copy code"}
        onClick={() => void copy()}
        className="absolute right-2 top-2 h-7 gap-1 rounded-[5px] border border-border/80 bg-background/95 px-2 text-[11.5px] font-medium text-muted-foreground opacity-100 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-opacity hover:text-foreground focus-visible:opacity-100 sm:opacity-0 sm:group-hover/code:opacity-100"
      >
        {copied ? (
          <>
            <CheckIcon className="size-3 text-success" aria-hidden="true" />
            <span className="text-success">Copied</span>
          </>
        ) : (
          <>
            <CopyIcon className="size-3" aria-hidden="true" />
            <span>Copy</span>
          </>
        )}
      </Button>
    </div>
  )
}
