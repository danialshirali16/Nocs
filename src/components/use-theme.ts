"use client"

import * as React from "react"

export type ThemeChoice = "light" | "dark" | "system"

function cookieTheme(): ThemeChoice {
  if (typeof document === "undefined") return "system"
  const match = /(?:^|;\s*)folio_theme=(light|dark|system)(?:;|$)/.exec(document.cookie)
  return (match?.[1] as ThemeChoice | undefined) ?? "system"
}

export function applyTheme(theme: ThemeChoice): "light" | "dark" {
  if (typeof document === "undefined") return "light"
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches
  const dark = theme === "dark" || (theme === "system" && systemDark)
  const root = document.documentElement
  root.classList.toggle("dark", dark)
  root.classList.toggle("light", theme === "light")
  root.style.colorScheme = dark ? "dark" : "light"
  return dark ? "dark" : "light"
}

export function useFolioTheme(): {
  theme: ThemeChoice
  resolvedTheme: "light" | "dark"
  setTheme: (theme: ThemeChoice) => void
  mounted: boolean
} {
  const [theme, setThemeState] = React.useState<ThemeChoice>("system")
  const [resolvedTheme, setResolvedTheme] = React.useState<"light" | "dark">("light")
  const [mounted, setMounted] = React.useState(false)

  React.useEffect(() => {
    const initial = cookieTheme()
    setThemeState(initial)
    setResolvedTheme(applyTheme(initial))
    setMounted(true)

    const media = window.matchMedia("(prefers-color-scheme: dark)")
    const onChange = () => {
      if (cookieTheme() === "system") setResolvedTheme(applyTheme("system"))
    }
    media.addEventListener("change", onChange)
    return () => media.removeEventListener("change", onChange)
  }, [])

  const setTheme = React.useCallback((next: ThemeChoice) => {
    document.cookie = `folio_theme=${next}; path=/; max-age=31536000; samesite=lax`
    setThemeState(next)
    setResolvedTheme(applyTheme(next))
  }, [])

  return { theme, resolvedTheme, setTheme, mounted }
}
