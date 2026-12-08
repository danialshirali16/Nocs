"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

import { cn } from "cn"

const links = [
  { href: "/admin/workspaces", label: "Workspaces" },
  { href: "/admin/users", label: "Accounts" },
  { href: "/admin/groups", label: "Groups" },
]

export function AdminNav() {
  const pathname = usePathname()
  return (
    <nav aria-label="Administration" className="flex items-center gap-0.5">
      {links.map((link) => {
        const active = pathname === link.href
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-8 items-center rounded-md px-2.5 text-[13px] transition-colors",
              active
                ? "bg-accent font-medium text-accent-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            {link.label}
          </Link>
        )
      })}
    </nav>
  )
}
