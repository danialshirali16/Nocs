type LockEntry = {
  tail: Promise<void>
}

type MutexGlobals = typeof globalThis & {
  __folioLocks?: Map<string, LockEntry>
}

const globals = globalThis as MutexGlobals

function locks(): Map<string, LockEntry> {
  globals.__folioLocks ??= new Map()
  return globals.__folioLocks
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
  entry.tail = previous.then(() => current)
  await previous
  try {
    return await fn()
  } finally {
    release()
    if (entry.tail === current) map.delete(key)
  }
}
