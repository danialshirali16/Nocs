type LockEntry = {
  tail: Promise<void>
}

type MutexGlobals = typeof globalThis & {
  __nocsLocks?: Map<string, LockEntry>
}

const globals = globalThis as MutexGlobals

function locks(): Map<string, LockEntry> {
  globals.__nocsLocks ??= new Map()
  return globals.__nocsLocks
}

export async function withKeyLock<T>(key: string, fn: () => Promise<T> | T): Promise<T> {
  const map = locks()
  let entry = map.get(key)
  if (!entry) {
    entry = { tail: Promise.resolve() }
    map.set(key, entry)
  }
  const previous = entry.tail
  let release!: () => void
  const current = new Promise<void>((resolve) => {
    release = resolve
  })
  const next = previous.then(() => current)
  entry.tail = next
  await previous
  try {
    return await fn()
  } finally {
    release()
    if (entry.tail === next) map.delete(key)
  }
}
