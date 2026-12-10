import { render, screen } from "@testing-library/react"
import { createAgent } from "@ui-sdk/react/agent"
import { expect, test, vi } from "vitest"

import { LoginForm } from "@/app/login/login-form"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))

const agent = createAgent()

test("an agent can find and fill every sign-in control", async () => {
  render(<LoginForm />)

  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== "more")
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }
  const labels = components.map((entry) => entry.label)
  for (const label of ["Email", "Password", "Sign in"]) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label)
  }

  const result = await agent.act({
    steps: [
      { ref: "Email", action: "setValue", args: ["agent@example.com"] },
      { ref: "Password", action: "setValue", args: ["correct horse battery staple"] },
    ],
  })
  expect(result.ok, result.error?.message).toBe(true)
  expect(screen.getByLabelText<HTMLInputElement>("Email").value).toBe("agent@example.com")
  expect(screen.getByLabelText<HTMLInputElement>("Password").value).toBe(
    "correct horse battery staple"
  )
})
