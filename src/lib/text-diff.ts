export type TextDiffLine = {
  kind: "same" | "add" | "remove"
  oldNumber?: number
  newNumber?: number
  text: string
}

export type TextDiff = {
  lines: TextDiffLine[]
  additions: number
  deletions: number
  approximate: boolean
}

const MAX_CELLS = 4_000_000

export function diffLines(before: string, after: string): TextDiff {
  const oldLines = before.replace(/\r\n?/g, "\n").split("\n")
  const newLines = after.replace(/\r\n?/g, "\n").split("\n")

  let prefix = 0
  while (
    prefix < oldLines.length &&
    prefix < newLines.length &&
    oldLines[prefix] === newLines[prefix]
  ) {
    prefix += 1
  }

  let suffix = 0
  while (
    suffix < oldLines.length - prefix &&
    suffix < newLines.length - prefix &&
    oldLines[oldLines.length - 1 - suffix] === newLines[newLines.length - 1 - suffix]
  ) {
    suffix += 1
  }

  const oldMiddle = oldLines.slice(prefix, oldLines.length - suffix)
  const newMiddle = newLines.slice(prefix, newLines.length - suffix)
  const lines: TextDiffLine[] = []

  for (let index = 0; index < prefix; index += 1) {
    lines.push({
      kind: "same",
      oldNumber: index + 1,
      newNumber: index + 1,
      text: oldLines[index] ?? "",
    })
  }

  let additions = 0
  let deletions = 0
  let approximate = false

  const emit = (line: TextDiffLine) => {
    lines.push(line)
    if (line.kind === "add") additions += 1
    if (line.kind === "remove") deletions += 1
  }

  if (oldMiddle.length * newMiddle.length > MAX_CELLS) {
    approximate = true
    oldMiddle.forEach((text, index) =>
      emit({ kind: "remove", oldNumber: prefix + index + 1, text })
    )
    newMiddle.forEach((text, index) =>
      emit({ kind: "add", newNumber: prefix + index + 1, text })
    )
  } else {
    const rows = oldMiddle.length
    const cols = newMiddle.length
    const width = cols + 1
    const table = new Uint32Array((rows + 1) * width)
    for (let row = rows - 1; row >= 0; row -= 1) {
      for (let col = cols - 1; col >= 0; col -= 1) {
        table[row * width + col] =
          oldMiddle[row] === newMiddle[col]
            ? (table[(row + 1) * width + col + 1] ?? 0) + 1
            : Math.max(table[(row + 1) * width + col] ?? 0, table[row * width + col + 1] ?? 0)
      }
    }

    let row = 0
    let col = 0
    while (row < rows && col < cols) {
      if (oldMiddle[row] === newMiddle[col]) {
        emit({
          kind: "same",
          oldNumber: prefix + row + 1,
          newNumber: prefix + col + 1,
          text: oldMiddle[row] ?? "",
        })
        row += 1
        col += 1
      } else if ((table[(row + 1) * width + col] ?? 0) >= (table[row * width + col + 1] ?? 0)) {
        emit({
          kind: "remove",
          oldNumber: prefix + row + 1,
          text: oldMiddle[row] ?? "",
        })
        row += 1
      } else {
        emit({
          kind: "add",
          newNumber: prefix + col + 1,
          text: newMiddle[col] ?? "",
        })
        col += 1
      }
    }
    while (row < rows) {
      emit({ kind: "remove", oldNumber: prefix + row + 1, text: oldMiddle[row] ?? "" })
      row += 1
    }
    while (col < cols) {
      emit({ kind: "add", newNumber: prefix + col + 1, text: newMiddle[col] ?? "" })
      col += 1
    }
  }

  for (let index = 0; index < suffix; index += 1) {
    const oldIndex = oldLines.length - suffix + index
    const newIndex = newLines.length - suffix + index
    lines.push({
      kind: "same",
      oldNumber: oldIndex + 1,
      newNumber: newIndex + 1,
      text: oldLines[oldIndex] ?? "",
    })
  }

  return { lines, additions, deletions, approximate }
}

export type DiffSegment =
  | { kind: "line"; line: TextDiffLine; index: number }
  | { kind: "gap"; count: number }

export function collapseUnchanged(diff: TextDiff, context = 3): DiffSegment[] {
  const keep = new Set<number>()
  diff.lines.forEach((line, index) => {
    if (line.kind === "same") return
    for (let offset = -context; offset <= context; offset += 1) {
      const target = index + offset
      if (target >= 0 && target < diff.lines.length) keep.add(target)
    }
  })

  if (keep.size === 0 && diff.lines.length > 0) {
    for (let index = 0; index < Math.min(context * 2, diff.lines.length); index += 1) {
      keep.add(index)
    }
  }

  const segments: DiffSegment[] = []
  let index = 0
  while (index < diff.lines.length) {
    if (keep.has(index)) {
      segments.push({ kind: "line", line: diff.lines[index]!, index })
      index += 1
      continue
    }
    let end = index
    while (end < diff.lines.length && !keep.has(end)) end += 1
    segments.push({ kind: "gap", count: end - index })
    index = end
  }
  return segments
}
