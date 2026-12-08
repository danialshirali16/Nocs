"use client"

import * as React from "react"

function detectMac(): boolean {
  if (typeof navigator === "undefined") return true
  const uaData = (navigator as Navigator & { userAgentData?: { platform?: string } })
    .userAgentData
  const platform = uaData?.platform || navigator.platform || ""
  return /mac|iphone|ipad|ipod/i.test(platform) || /Macintosh/.test(navigator.userAgent)
}

const noopSubscribe = () => () => {}

export function usePlatformKey(): { mod: string; isMac: boolean } {
  const isMac = React.useSyncExternalStore(
    noopSubscribe,
    detectMac,
    () => true
  )

  return { mod: isMac ? "⌘" : "Ctrl", isMac }
}
