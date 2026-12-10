import { describe, expect, it } from "vitest"

import { withKeyLock } from "@/lib/mutex"

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve!: () => void
  const promise = new Promise<void>((r) => {
    resolve = r
  })
  return { promise, resolve }
}

function nextTick(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

describe("withKeyLock", () => {
  it("serializes concurrent calls that share a key", async () => {
    const order: string[] = []
    const firstStarted = deferred()
    const firstCanFinish = deferred()

    const first = withKeyLock("same-key", async () => {
      order.push("first:start")
      firstStarted.resolve()
      await firstCanFinish.promise
      order.push("first:end")
    })

    await firstStarted.promise

    const second = withKeyLock("same-key", () => {
      order.push("second:start")
    })

    await nextTick()
    expect(order).toEqual(["first:start"])

    firstCanFinish.resolve()
    await Promise.all([first, second])
    expect(order).toEqual(["first:start", "first:end", "second:start"])
  })

  it("runs calls with different keys concurrently", async () => {
    const started: string[] = []
    const releaseA = deferred()
    const releaseB = deferred()

    const a = withKeyLock("concurrent-a", async () => {
      started.push("a")
      await releaseA.promise
    })
    const b = withKeyLock("concurrent-b", async () => {
      started.push("b")
      await releaseB.promise
    })

    await nextTick()
    expect(started.sort()).toEqual(["a", "b"])

    releaseA.resolve()
    releaseB.resolve()
    await Promise.all([a, b])
  })

  it("releases the lock when the callback throws", async () => {
    const events: string[] = []

    const failing = withKeyLock("throwing-key", async () => {
      events.push("first")
      throw new Error("boom")
    })
    const succeeding = withKeyLock("throwing-key", () => {
      events.push("second")
      return "ok"
    })

    await expect(failing).rejects.toThrow("boom")
    await expect(succeeding).resolves.toBe("ok")
    expect(events).toEqual(["first", "second"])
  })

  it("removes the lock entry after all queued calls finish", async () => {
    await Promise.all([
      withKeyLock("test-key", async () => {
        await nextTick()
      }),
      withKeyLock("test-key", () => undefined),
    ])

    const map = (globalThis as { __nocsLocks?: Map<string, unknown> }).__nocsLocks
    expect(map?.has("test-key") ?? false).toBe(false)
  })
})
