import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { EmptyState } from "@/components/shared/empty-state"
import { SaveStatus, type SaveState } from "@/components/shared/save-status"
import { TechnicalDetails } from "@/components/shared/technical-details"

function renderStatus(props: { state: SaveState; dirty: boolean; savedAt?: number | null }) {
  return render(<SaveStatus state={props.state} dirty={props.dirty} savedAt={props.savedAt ?? null} />)
}

describe("SaveStatus", () => {
  it("renders the saving state", () => {
    renderStatus({ state: "saving", dirty: false })

    const status = screen.getByTitle("Saving…")
    expect(status.getAttribute("data-state")).toBe("saving")
    expect(status.textContent).toContain("Saving…")
  })

  it("renders the saved state", () => {
    renderStatus({ state: "saved", dirty: false })

    const status = screen.getByTitle("Saved")
    expect(status.getAttribute("data-state")).toBe("saved")
    expect(status.textContent).toContain("Saved")
  })

  it("renders the saved state with a relative timestamp", () => {
    renderStatus({ state: "saved", dirty: false, savedAt: Date.now() })

    const status = screen.getByTitle(/^Changes saved · /)
    expect(status.getAttribute("data-state")).toBe("saved")
    expect(status.textContent).toContain("Changes saved · just now")
  })

  it("renders the conflict state", () => {
    renderStatus({ state: "conflict", dirty: false })

    const status = screen.getByTitle("Version conflict")
    expect(status.getAttribute("data-state")).toBe("conflict")
    expect(status.textContent).toContain("Version conflict")
  })

  it("renders the error state", () => {
    renderStatus({ state: "error", dirty: false })

    const status = screen.getByTitle("Save failed")
    expect(status.getAttribute("data-state")).toBe("error")
    expect(status.textContent).toContain("Save failed")
  })

  it("renders the dirty idle state", () => {
    renderStatus({ state: "idle", dirty: true })

    const status = screen.getByTitle("Unsaved changes")
    expect(status.getAttribute("data-state")).toBe("idle")
    expect(status.textContent).toContain("Unsaved changes")
  })
})

describe("EmptyState", () => {
  it("renders the title, description, and action content", () => {
    render(
      <EmptyState
        title="No documents yet"
        description="Create your first document to get started."
        action={<button type="button">New document</button>}
      />
    )

    expect(screen.getByRole("heading", { name: "No documents yet" })).toBeTruthy()
    expect(screen.getByText("Create your first document to get started.")).toBeTruthy()
    expect(screen.getByRole("button", { name: "New document" })).toBeTruthy()
  })

  it("renders only the required title", () => {
    render(<EmptyState title="Nothing here" />)

    expect(screen.getByRole("heading", { name: "Nothing here" })).toBeTruthy()
    expect(screen.queryByRole("button")).toBeNull()
  })
})

describe("TechnicalDetails", () => {
  it("renders collapsed by default and lists every row when opened", () => {
    const { container } = render(
      <TechnicalDetails
        rows={[
          ["Revision", "abc123"],
          ["Checksum", "deadbeef"],
        ]}
      />
    )

    const details = container.querySelector("details")
    expect(details).not.toBeNull()
    expect(details?.open).toBe(false)
    expect(screen.getByText("Technical details")).toBeTruthy()
    expect(screen.getByText("Revision")).toBeTruthy()
    expect(screen.getByText("abc123")).toBeTruthy()
    expect(screen.getByText("Checksum")).toBeTruthy()
    expect(screen.getByText("deadbeef")).toBeTruthy()

    fireEvent.click(screen.getByText("Technical details"))
    expect(details?.open).toBe(true)
  })

  it("supports a custom label and child content", () => {
    render(
      <TechnicalDetails label="More info">
        <p>Extra context</p>
      </TechnicalDetails>
    )

    expect(screen.getByText("More info")).toBeTruthy()
    expect(screen.getByText("Extra context")).toBeTruthy()
  })
})
