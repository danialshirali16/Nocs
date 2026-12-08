"use client"

import * as React from "react"

function shouldGuard(anchor: HTMLAnchorElement, event: MouseEvent): boolean {
  if (event.button !== 0) return false
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false
  if (anchor.target && anchor.target !== "_self") return false
  if (anchor.hasAttribute("download") || anchor.dataset.noGuard === "true") return false

  const href = anchor.getAttribute("href")
  if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) {
    return false
  }

  let url: URL
  try {
    url = new URL(href, window.location.href)
  } catch {
    return false
  }
  if (url.origin !== window.location.origin) return false
  if (url.pathname.startsWith("/api/")) return false

  const current = new URL(window.location.href)
  return !(url.pathname === current.pathname && url.search === current.search)
}

export function useNavigationGuard({
  active,
  onBlocked,
}: {
  active: boolean
  onBlocked: (href: string) => void
}) {
  const blockedRef = React.useRef(onBlocked)
  React.useEffect(() => {
    blockedRef.current = onBlocked
  }, [onBlocked])

  React.useEffect(() => {
    if (!active) return
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented) return
      const target = event.target
      if (!(target instanceof Element)) return
      const anchor = target.closest("a")
      if (!(anchor instanceof HTMLAnchorElement)) return
      if (!shouldGuard(anchor, event)) return
      event.preventDefault()
      event.stopPropagation()
      const url = new URL(anchor.href)
      blockedRef.current(`${url.pathname}${url.search}${url.hash}`)
    }
    document.addEventListener("click", onClick, true)
    return () => document.removeEventListener("click", onClick, true)
  }, [active])
}
