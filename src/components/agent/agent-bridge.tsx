"use client"

import * as React from "react"
import { createAgent, registerTools } from "@ui-sdk/react/agent"

function allow(step: { confirm?: string }): boolean {
  if (!step.confirm) return true
  return window.confirm(step.confirm)
}

export const nocsAgent = createAgent({ allow })

export function AgentBridge() {
  React.useEffect(() => {
    const unregister = registerTools(nocsAgent, { allow })
    return () => unregister()
  }, [])
  return null
}
