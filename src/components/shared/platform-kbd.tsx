"use client"

import { Kbd } from "@/components/ui/kbd"
import { usePlatformKey } from "@/hooks/use-platform-key"

export function PlatformKbd({
  keyName,
  className,
}: {
  keyName: string
  className?: string
}) {
  const { isMac } = usePlatformKey()
  return (
    <Kbd className={className} suppressHydrationWarning>
      {isMac ? `⌘${keyName}` : `Ctrl ${keyName}`}
    </Kbd>
  )
}
