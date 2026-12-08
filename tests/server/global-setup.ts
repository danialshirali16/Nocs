import { rmSync } from "node:fs"
import path from "node:path"

export default function setup(): void {
  rmSync(path.resolve(".test-data"), { recursive: true, force: true })
}
