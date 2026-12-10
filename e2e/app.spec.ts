import { promises as fs } from "node:fs"
import path from "node:path"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { expect, test } from "@playwright/test"

import {
  dbItem,
  dbWorkspaceId,
  login,
  uniqueName,
} from "./helpers"

test("A3: a hidden branch is absent from the tree, direct links, and search", async ({ page }) => {
  await login(page, "reader@nocs.local")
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
  await login(page, "author@nocs.local")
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
  await login(page, "editor@nocs.local")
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
  await login(page, "editor@nocs.local")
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
  await login(page, "admin@nocs.local")
  await page.goto(`/w/product/f/${hr.id}/access`)
  await page.getByRole("combobox", { name: "User or group" }).click()
  await page.getByRole("option", { name: /Amina Rahimi/ }).click()
  await page.getByRole("combobox", { name: "Capability" }).click()
  await page.getByRole("option", { name: "Edit" }).click()
  await page.getByRole("button", { name: "Add rule" }).click()
  await expect(page.getByText(/increase your own access/i)).toBeVisible()
})

test("A5: a restore creates a new revision and shows the restored source", async ({ page }) => {
  await login(page, "editor@nocs.local")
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
  await expect(page.getByText("Browser edit before restore.")).toHaveCount(0)
  await page.goto(`/w/product/d/${q4.id}/history`)
  await expect(page.getByText(/Restore of/)).toBeVisible()
  await expect(page.locator("aside").getByText("Browser edit before restore.")).toBeVisible()
})

test("sidebar menus open with their group labels", async ({ page }) => {
  await login(page, "reader@nocs.local")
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
  await login(page, "reader@nocs.local")
  const persian = dbItem("release notes/یادداشت-انتشار.md")
  await page.goto(`/w/product/d/${persian.id}`)
  await expect(page.getByRole("heading", { level: 1 })).toContainText("یادداشت انتشار")
  const bidi = await page
    .locator(".reading p")
    .first()
    .evaluate((element) => getComputedStyle(element).unicodeBidi)
  expect(bidi).toBe("plaintext")

  await page.evaluate(() => {
    document.cookie = "nocs_theme=light; path=/"
  })
  await page.reload()
  await expect(page.locator("html")).toHaveClass(/light/)

  await page.evaluate(() => {
    document.cookie = "nocs_theme=dark; path=/"
  })
  await page.reload()
  await expect(page.locator("html")).toHaveClass(/dark/)
})

test("T09: evidence-backed proposal review prototype supports keyboard, stale/conflict gating, and narrow layouts", async ({
  page,
}) => {
  await login(page, "editor@nocs.local")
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

test("T11b: agent edit surfaces Recent agent edits, reading banner, and 3-click default Changes diff", async ({
  page,
  baseURL,
}) => {
  const tokenPayload = JSON.parse(
    await fs.readFile(path.join(".e2e-data", "seed-tokens.json"), "utf8")
  ) as { agentWrite: { token: string } }
  const q3 = dbItem("release notes/2026-q3-release.md")

  // Have Atlas Agent make a real edit via MCP Streamable HTTP.
  const transport = new StreamableHTTPClientTransport(new URL("/api/mcp", baseURL), {
    requestInit: { headers: { Authorization: `Bearer ${tokenPayload.agentWrite.token}` } },
  })
  const client = new Client({ name: "nocs-e2e-t11b", version: "0.2.2" })
  await client.connect(transport)

  const readResult = await client.callTool({
    name: "read_document",
    arguments: { documentId: q3.id },
  })
  const readStructured = readResult.structuredContent as { markdown: string; revision: string }
  const onboarding = dbItem("handbook/onboarding.md")
  const updatedMarkdown = `${readStructured.markdown}\n- T11b agent handoff line.\n`

  const updateResult = await client.callTool({
    name: "update_document",
    arguments: {
      documentId: q3.id,
      baseRevision: readStructured.revision,
      markdown: updatedMarkdown,
      evidence: {
        reason: "Documented Q3 handoff step referenced in Onboarding.",
        assumptions: ["Onboarding guide stays canonical for new team members."],
        verifyPoints: ["Confirm handoff link opens Onboarding."],
        citations: [
          { kind: "internal", sourceItemId: onboarding.id },
          { kind: "inferred", summary: "Assumed zero extra staging soak time." },
        ],
      },
    },
  })
  const agentRevision = (updateResult.structuredContent as { revision: string }).revision
  await client.close()

  // Reviewer signs in and immediately sees Recent agent edits on workspace home.
  await login(page, "editor@nocs.local")
  const recentSection = page.getByRole("region", { name: "Recent agent edits" })
  await expect(recentSection).toBeVisible()
  await expect(recentSection).toContainText("2026 Q3 Release Notes")
  await expect(recentSection).toContainText("Atlas Agent")

  // Opening the document shows the quiet Updated by agent banner with direct diff permalink.
  await page.goto(`/w/product/d/${q3.id}`)
  const handoffNote = page.getByRole("note", { name: "Recent agent update" })
  await expect(handoffNote).toBeVisible()
  await expect(handoffNote.getByRole("link", { name: "Review diff" })).toHaveAttribute(
    "href",
    `/w/product/d/${q3.id}/history?revision=${agentRevision}`
  )

  // Opening /history directly (without ?revision=) defaults straight to Changes diff when revisions >= 2,
  // and displays T13 ACL-filtered edit evidence (authorized citation + explicit Inferred · verify badge).
  await page.goto(`/w/product/d/${q3.id}/history`)
  const historyPanel = page.locator("aside")
  await expect(historyPanel.getByText("T11b agent handoff line.")).toBeVisible()
  const evidenceRegion = historyPanel.getByRole("region", { name: "Edit evidence" })
  await expect(evidenceRegion).toBeVisible()
  await expect(evidenceRegion).toContainText("Documented Q3 handoff step referenced in Onboarding.")
  await expect(evidenceRegion).toContainText("Onboarding")
  await expect(evidenceRegion).toContainText("Inferred · verify")

  // Direct Review diff link from Recent agent edits also opens exact diff immediately.
  await page.goto("/w/product")
  await recentSection.getByRole("link", { name: "Review diff" }).first().click()
  await page.waitForURL(`/w/product/d/${q3.id}/history?revision=${agentRevision}`)
  await expect(page.locator("aside").getByText("T11b agent handoff line.")).toBeVisible()
})

test("T11c: 390x844 on-call mobile reading provides freshness pill, section jump, visible code copy, and zero overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await login(page, "reader@nocs.local")
  const q4 = dbItem("release notes/2026-q4-release.md")
  await page.goto(`/w/product/d/${q4.id}`)

  // Visible freshness timestamp pill on narrow viewport.
  await expect(page.getByText(/^Updated /).first()).toBeVisible()

  // Compact mobile section jump opens, lists sections, and jumps cleanly.
  const jumpButton = page.getByRole("button", { name: /Jump to section/ })
  await expect(jumpButton).toBeVisible()
  await jumpButton.click()
  const jumpNav = page.getByRole("navigation", { name: "Jump to section" })
  await expect(jumpNav).toBeVisible()
  await expect(jumpNav.getByRole("link", { name: "Rollout" })).toBeVisible()
  await jumpNav.getByRole("link", { name: "Checklist" }).click()
  await expect(jumpNav).toHaveCount(0)

  // Always-visible one-tap Copy button on code blocks on touch/mobile viewports.
  const copyButton = page.getByRole("button", { name: "Copy code" }).first()
  await expect(copyButton).toBeVisible()
  await copyButton.click()
  await expect(page.getByRole("button", { name: "Copied code" }).first()).toBeVisible()

  // Zero horizontal page overflow at 390x844.
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth
  )
  expect(hasOverflow).toBe(false)
})

test("Visual editor: leave dialog fits cleanly, Turn into submenus open on hover, and block drag-and-drop reorders blocks", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 860 })
  await login(page, "editor@nocs.local")
  const q4 = dbItem("release notes/2026-q4-release.md")
  await page.goto(`/w/product/d/${q4.id}/edit?mode=visual`)

  const editor = page.getByLabel("Visual Markdown editor")
  await expect(editor).toBeVisible()

  // 1. Hovering selection formatting block-type button opens "Turn into" without clicking.
  const firstHeading = editor.locator("h1, h2, p").first()
  await expect(firstHeading).toBeVisible()
  await firstHeading.click({ clickCount: 3 })
  const selectionToolbar = page.getByRole("toolbar", { name: "Selection formatting" })
  await expect(selectionToolbar).toBeVisible()
  await selectionToolbar.locator("button").first().hover()
  await expect(page.getByRole("menu", { name: "Turn into" })).toBeVisible()
  await page.keyboard.press("Escape")

  // 2. Hovering "Turn into" inside Block actions menu opens "Turn block into" without clicking.
  const blocks = editor.locator(":scope > *")
  const initialCount = await blocks.count()
  expect(initialCount).toBeGreaterThanOrEqual(2)

  const secondBlock = blocks.nth(1)
  await secondBlock.hover()
  const handle = page.getByRole("button", { name: "Block actions" })
  await expect(handle).toBeVisible()
  await handle.click()

  const blockMenu = page.getByRole("menu", { name: "Block actions menu" })
  await expect(blockMenu).toBeVisible()
  await blockMenu.getByRole("menuitem", { name: "Turn into" }).hover()
  await expect(page.getByRole("menu", { name: "Turn block into" })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(blockMenu).toHaveCount(0)

  // 3. Dragging the 6-dot Block actions handle reorders two blocks cleanly.
  const firstTextBefore = (await blocks.nth(0).textContent())?.trim() ?? ""
  const secondTextBefore = (await blocks.nth(1).textContent())?.trim() ?? ""
  expect(firstTextBefore).not.toBe("")
  expect(secondTextBefore).not.toBe("")
  expect(firstTextBefore).not.toBe(secondTextBefore)

  await blocks.nth(0).hover()
  await expect(handle).toBeVisible()
  const handleBox = await handle.boundingBox()
  const secondBox = await blocks.nth(1).boundingBox()
  expect(handleBox).not.toBeNull()
  expect(secondBox).not.toBeNull()

  await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2)
  await page.mouse.down()
  await page.mouse.move(
    handleBox!.x + handleBox!.width / 2,
    secondBox!.y + secondBox!.height - 2,
    { steps: 10 }
  )
  await expect(page.locator("[data-drop-indicator='true']")).toBeVisible()
  await page.mouse.up()

  await expect.poll(async () => (await blocks.nth(0).textContent())?.trim()).toBe(secondTextBefore)
  await expect.poll(async () => (await blocks.nth(1).textContent())?.trim()).toBe(firstTextBefore)

  // 3b. Single-pointer / keyboard alternative: Move down in Block actions menu restores original order.
  await blocks.nth(0).hover()
  await expect(handle).toBeVisible()
  await handle.click()
  const reorderMenu = page.getByRole("menu", { name: "Block actions menu" })
  await expect(reorderMenu).toBeVisible()
  await reorderMenu.getByRole("menuitem", { name: "Move down" }).click()
  await expect.poll(async () => (await blocks.nth(0).textContent())?.trim()).toBe(firstTextBefore)
  await expect.poll(async () => (await blocks.nth(1).textContent())?.trim()).toBe(secondTextBefore)

  // Make one drag edit again so the editor is dirty for the leave-dialog check below.
  await blocks.nth(0).hover()
  await handle.click()
  await page.getByRole("menu", { name: "Block actions menu" }).getByRole("menuitem", { name: "Move down" }).click()

  // 4. Unsaved-draft leave dialog keeps all 3 buttons strictly inside AlertDialogContent bounds.
  // Reordering above made the editor dirty; trigger the route-guard leave dialog via the breadcrumb link.
  await page.getByRole("link", { name: "Product" }).first().click()
  const leaveDialog = page.getByRole("alertdialog")
  await expect(leaveDialog).toBeVisible()

  const dialogBox = await leaveDialog.boundingBox()
  expect(dialogBox).not.toBeNull()
  for (const label of ["Discard draft and leave", "Keep editing", "Leave and keep draft"]) {
    const btn = leaveDialog.getByRole("button", { name: label })
    await expect(btn).toBeVisible()
    const btnBox = await btn.boundingBox()
    expect(btnBox).not.toBeNull()
    expect(btnBox!.x).toBeGreaterThanOrEqual(dialogBox!.x)
    expect(btnBox!.x + btnBox!.width).toBeLessThanOrEqual(dialogBox!.x + dialogBox!.width + 1)
  }
})

test("Redesign UX: Pin/Recents, inline click-to-edit (desktop vs mobile), optional cover/icon, Agent inbox, and global New", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 860 })
  await login(page, "editor@nocs.local")

  // 1. Global New pill creates a document from anywhere in the workspace.
  const newBtn = page.getByRole("button", { name: "New", exact: true })
  await expect(newBtn).toBeVisible()
  await newBtn.click()
  const globalFilename = uniqueName("global-new")
  await page.getByLabel("File name").fill(globalFilename)
  await page.getByLabel("Starting Markdown").fill("# Global New Runbook\n\nInitial line.\n")
  await page.getByRole("button", { name: "Create document" }).click()
  await page.waitForURL(/\/d\/[0-9a-f-]+\/edit$/)
  const createdId = /\/d\/([0-9a-f-]+)\/edit$/.exec(page.url())?.[1]
  expect(createdId).toBeTruthy()

  // 2. Visit document, verify Pin to sidebar persists across reload, and Recents records it.
  await page.goto(`/w/product/d/${createdId}`)
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Global New Runbook")

  const pinButton = page.getByRole("button", { name: "Pin document" })
  await pinButton.click()
  const pinnedRegion = page.getByRole("region", { name: "Pinned" })
  await expect(pinnedRegion).toContainText("Global New Runbook")
  await page.reload()
  await expect(page.getByRole("region", { name: "Pinned" })).toContainText("Global New Runbook")

  await page.getByRole("link", { name: "Recents" }).click()
  await page.waitForURL("/w/product/recents")
  await expect(page.getByRole("region", { name: "Recently viewed by you" })).toContainText(
    "Global New Runbook"
  )

  // 3. Optional cover strip + page icon via Customize appearance keeps .md file untouched on disk.
  await page.goto(`/w/product/d/${createdId}`)
  await page.getByRole("button", { name: "More document actions" }).click()
  await page.getByRole("menuitem", { name: "Customize appearance" }).click()
  await page.getByRole("button", { name: "Mint geometry" }).click()
  await page.getByRole("tab", { name: "Page icon" }).click()
  await page.getByRole("button", { name: "Icon rocket" }).click()
  await expect(page.getByRole("button", { name: "Icon rocket" })).toHaveAttribute(
    "aria-pressed",
    "true"
  )
  await expect(page.getByRole("button", { name: "Emerald" })).toHaveAttribute(
    "aria-pressed",
    "true"
  )
  await expect(page.getByRole("button", { name: "Icon folder" })).toHaveAttribute(
    "aria-pressed",
    "false"
  )
  await page.getByRole("button", { name: "Done" }).click()
  await expect(page.locator("[data-slot='document-cover']")).toBeVisible()

  // 4. Desktop click-to-edit enters Visual mode inline and saves cleanly back to reading view.
  await page.getByText("Initial line.").click()
  const inlineVisual = page.getByLabel("Visual Markdown editor")
  await expect(inlineVisual).toBeVisible()
  await inlineVisual.click()
  await page.keyboard.press("End")
  await page.keyboard.type(" Inline edit saved.")
  await page.getByRole("button", { name: "Save" }).click()
  await expect(page.getByText(/saved ·/)).toBeVisible()
  await page.getByRole("button", { name: "Done editing" }).click()
  await expect(page.getByText("Inline edit saved.")).toBeVisible()

  // 5. Agent activity bell opens cleanly.
  const bell = page.getByRole("button", { name: /Agent activity/ })
  await expect(bell).toBeVisible()
  await bell.click()
  await expect(page.getByRole("dialog", { name: "Agent activity" })).toBeVisible()
  await page.keyboard.press("Escape")

  // 6. On mobile 390x844, tapping prose does NOT accidentally trigger inline edit, and zero overflow.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByText("Inline edit saved.").click()
  await expect(page.getByLabel("Visual Markdown editor")).toHaveCount(0)
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth
  )
  expect(hasOverflow).toBe(false)

  // Clean up pin.
  await page.getByRole("button", { name: "Unpin document" }).click()
})
