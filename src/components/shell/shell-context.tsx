"use client"

import * as React from "react"
import { MenuIcon } from "lucide-react"

import { Button } from "@/components/ui/button"

type ShellActions = {
  openMobileNav: () => void
  openSearch: () => void
}

const ShellActionsContext = React.createContext<ShellActions | null>(null)

export function ShellActionsProvider({
  value,
  children,
}: {
  value: ShellActions
  children: React.ReactNode
}) {
  return <ShellActionsContext.Provider value={value}>{children}</ShellActionsContext.Provider>
}

export function useShellActions(): ShellActions | null {
  return React.useContext(ShellActionsContext)
}

export function SidebarTrigger({ className }: { className?: string }) {
  const actions = useShellActions()
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className={className}
      aria-label="Open navigation"
      onClick={() => actions?.openMobileNav()}
    >
      <MenuIcon />
    </Button>
  )
}
