import { promises as fs } from "node:fs"
import path from "node:path"
import { expect, test } from "@playwright/test"

import {
  dbItem,
  dbWorkspaceId,
  login,
  uniqueName,
} from "./helpers"

test("A3: a hidden branch is absent from the tree, direct links, and search", async ({ page }) => {
  await login(page, "reader@folio.local")
  const tree = page.getByRole("tree", { name: "Workspace documents" })
  await expect(tree).toBeVisible()
  await expect(tree).not.toContainText("HR")
  await expect(tree).toContainText("Release Notes")

  const hr = dbItem("hr/salary-bands.md")
  const hrFolder = dbItem("hr")
  const absentId = "00000000-0000-4000-8000-000000000000"

  const response = await page.goto(`/w/product/d/${hr.id}`)
  expect(response?.status()).toBe(404)
  const absentDocResponse = await page.goto(`/w/product/d/${absentId}`)
  expect(absentDocResponse?.status()).toBe(404)

  const history = await page.goto(`/w/product/d/${hr.id}/history`)
  expect(history?.status()).toBe(404)
  const compare = await page.goto(`/w/product/d/${hr.id}/history?compare=1`)
  expect(compare?.status()).toBe(404)
  const absentCompare = await page.goto(`/w/product/d/${absentId}/history?compare=1`)
  expect(absentCompare?.status()).toBe(404)

  const folderResp = await page.goto(`/w/product/f/${hrFolder.id}`)
  expect(folderResp?.status()).toBe(404)
  const absentFolderResp = await page.goto(`/w/product/f/${absentId}`)
  expect(absentFolderResp?.status()).toBe(404)

  // Raw Markdown download API must return identical 404 JSON for hidden and absent documents.
  const hiddenRaw = await page.request.get(`/api/documents/${hr.id}/raw`)
  const absentRaw = await page.request.get(`/api/documents/${absentId}/raw`)
  expect(hiddenRaw.status()).toBe(404)
  expect(absentRaw.status()).toBe(404)
  expect(await hiddenRaw.json()).toEqual(await absentRaw.json())

  // Search API must return identical empty response for hidden terms and absent terms.
  const hiddenApi = await page.request.get("/api/search?workspace=product&q=salary")
  const absentApi = await page.request.get("/api/search?workspace=product&q=nonexistenttermxyz999")
  expect(hiddenApi.status()).toBe(200)
  expect(absentApi.status()).toBe(200)
  expect(await hiddenApi.json()).toEqual(await absentApi.json())

  await page.goto("/search?workspace=product&q=salary")
  await expect(page.getByText(/0 authorized results/)).toBeVisible()
})

test("A2: the cut-off note is readable but not editable by the author", async ({ page }) => {
  await login(page, "author@folio.local")
  const note = dbItem("release notes/editor-handoff.md")
  await page.goto(`/w/product/d/${note.id}`)
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Editor handoff")
  await expect(page.getByText("Read only")).toBeVisible()
  await expect(
    page.getByRole("main").getByRole("link", { name: "Edit", exact: true })
  ).toHaveCount(0)

  const response = await page.goto(`/w/product/d/${note.id}/edit`)
  expect(response?.status()).toBe(404)
})

test("A1: create and edit in the browser writes the same .md and a revision", async ({ page }) => {
  await login(page, "editor@folio.local")
  const releaseNotes = dbItem("release notes")
  const filename = uniqueName("e2e")
  await page.goto(`/w/product/f/${releaseNotes.id}`)
  await page.getByRole("button", { name: "New document" }).click()
  await page.getByLabel("File name").fill(filename)
  await page.getByLabel("Starting Markdown").fill("# E2E\n\nCreated in the browser.\n")
  await page.getByRole("button", { name: "Create document" }).click()
  await page.waitForURL(/\/d\/[0-9a-f-]+\/edit$/)
  const documentId = /\/d\/([0-9a-f-]+)\/edit$/.exec(page.url())?.[1]
  if (!documentId) throw new Error("Create did not return a document id")
  await page
    .getByLabel("Raw Markdown")
    .fill("# E2E\n\nCreated in the browser.\n\nBrowser save works end to end.\n")
  await page.getByRole("button", { name: "Save" }).click()
  await expect(page.getByText(/saved ·/)).toBeVisible()

  const document = await page.goto(`/w/product/d/${documentId}`)
  expect(document?.status()).toBe(200)
  await expect(page.getByRole("heading", { level: 1 })).toContainText("E2E")
  await expect(page.getByText("Browser save works end to end.")).toBeVisible()

  const file = path.join(
    ".e2e-data",
    "workspaces",
    dbWorkspaceId(),
    "repo",
    "Release Notes",
    filename
  )
  const onDisk = await fs.readFile(file, "utf8")
  expect(onDisk).toContain("Browser save works end to end.")
})

test("A4: delegated managers change scope-bound access and cannot escalate", async ({ page }) => {
  await login(page, "editor@folio.local")
  const releaseNotes = dbItem("release notes")
  const hr = dbItem("hr")
  const outOfScope = await page.goto(`/w/product/f/${hr.id}/access`)
  expect(outOfScope?.status()).toBe(404)

  await page.goto(`/w/product/f/${releaseNotes.id}/access`)
  await page.getByRole("combobox", { name: "User or group" }).click()
  await page.getByRole("option", { name: /Ravi Patel/ }).click()
  await page.getByRole("button", { name: "Add rule" }).click()
  await expect(page.getByText("Ravi Patel").first()).toBeVisible()

  await page.context().clearCookies()
  await login(page, "admin@folio.local")
  await page.goto(`/w/product/f/${hr.id}/access`)
  await page.getByRole("combobox", { name: "User or group" }).click()
  await page.getByRole("option", { name: /Amina Rahimi/ }).click()
  await page.getByRole("combobox", { name: "Capability" }).click()
  await page.getByRole("option", { name: "Edit" }).click()
  await page.getByRole("button", { name: "Add rule" }).click()
  await expect(page.getByText(/increase your own access/i)).toBeVisible()
})

test("A5: a restore creates a new revision and shows the restored source", async ({ page }) => {
  await login(page, "editor@folio.local")
  const q4 = dbItem("release notes/2026-q4-release.md")
  await page.goto(`/w/product/d/${q4.id}/edit`)
  await page.getByLabel("Raw Markdown").fill("# 2026 Q4 Release Notes\n\nBrowser edit before restore.\n")
  await page.getByRole("button", { name: "Save" }).click()
  await expect(page.getByText(/saved ·/)).toBeVisible()

  await page.goto(`/w/product/d/${q4.id}/history`)
  await page.getByRole("button", { name: "Restore", exact: true }).first().click()
  await expect(page.getByText(/Restore revision/i)).toBeVisible()
  await page.getByRole("button", { name: "Restore as new revision" }).click()
  await page.waitForURL(`/w/product/d/${q4.id}`)
  await page.goto(`/w/product/d/${q4.id}/history`)
  await expect(page.getByText(/Restore of/)).toBeVisible()
  await expect(page.getByText("Browser edit before restore.")).toHaveCount(0)
})

test("sidebar menus open with their group labels", async ({ page }) => {
  await login(page, "reader@folio.local")
  await page.getByRole("button", { name: /Account menu/ }).click()
  await expect(page.getByRole("menuitem", { name: "Tokens and access" })).toBeVisible()
  await page.keyboard.press("Escape")
  await page.evaluate(() => {
    const button = document.querySelector<HTMLButtonElement>('button[aria-label="Theme"]')
    button?.click()
  })
  await expect(page.getByRole("menuitemradio", { name: "Light" })).toBeVisible()
})

test("reading direction and theme follow the document and the cookie", async ({ page }) => {
  await login(page, "reader@folio.local")
  const persian = dbItem("release notes/یادداشت-انتشار.md")
  await page.goto(`/w/product/d/${persian.id}`)
  await expect(page.getByRole("heading", { level: 1 })).toContainText("یادداشت انتشار")
  const bidi = await page
    .locator(".reading p")
    .first()
    .evaluate((element) => getComputedStyle(element).unicodeBidi)
  expect(bidi).toBe("plaintext")

  await page.evaluate(() => {
    document.cookie = "folio_theme=light; path=/"
  })
  await page.reload()
  await expect(page.locator("html")).toHaveClass(/light/)

  await page.evaluate(() => {
    document.cookie = "folio_theme=dark; path=/"
  })
  await page.reload()
  await expect(page.locator("html")).toHaveClass(/dark/)
})

test("T09: evidence-backed proposal review prototype supports keyboard, stale/conflict gating, and narrow layouts", async ({
  page,
}) => {
  await login(page, "editor@folio.local")
  await page.goto("/prototype/review")

  // Prototype disclaimer clearly separates prototype from live production documents.
  await expect(page.getByText(/Sample-data prototype/)).toBeVisible()

  // PR-01: Routine link correction -> approve works & records lineage.
  await expect(page.getByRole("heading", { name: /Update Service Health Dashboard URL/ })).toBeVisible()
  await expect(page.getByText("Source current").first()).toBeVisible()
  await page.getByRole("button", { name: /Approve & publish/ }).click()
  await expect(page.getByRole("main").getByRole("status")).toContainText(/History lineage: PR-01/)

  // PR-02: Operational instruction change -> keyboard focus + unverified claim warning + checklist.
  const pr2Tab = page.getByRole("tab", { name: /PR-02/ })
  await pr2Tab.focus()
  await expect(pr2Tab).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page.getByRole("heading", { name: /Relax standby lag promotion threshold/ })).toBeVisible()
  await expect(page.getByText("Inferred · verify")).toBeVisible()
  const firstVerify = page.getByRole("checkbox").first()
  await firstVerify.focus()
  await page.keyboard.press("Space")
  await expect(firstVerify).toBeChecked()

  // PR-03: Stale base revision + conflicting evidence -> approval disabled, decline works.
  await page.getByRole("tab", { name: /PR-03/ }).click()
  await expect(page.getByText(/Approval blocked: document changed/)).toBeVisible()
  await expect(page.getByText("Conflicting evidence")).toBeVisible()
  await expect(page.getByRole("button", { name: /Approval blocked/ })).toBeDisabled()
  await page.getByRole("button", { name: "Decline" }).click()
  await expect(page.getByRole("main").getByRole("status")).toContainText(/Proposal declined/)

  // Narrow viewport (390x844) must have zero horizontal page overflow.
  await page.setViewportSize({ width: 390, height: 844 })
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth
  )
  expect(hasOverflow).toBe(false)
})
