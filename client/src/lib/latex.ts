export function splitLines(text: string): string[] {
  if (!text) return []
  const normalized = text.replace(/\r\n/g, '\n')
  const lines = normalized.split('\n')
  if (lines.at(-1) === '') lines.pop()
  return lines
}

export interface LatexDiff {
  /** Indexes of lines in the tailored document that are not in the original. */
  addedLineIndexes: Set<number>
  addedCount: number
  removedCount: number
  changedCount: number
}

/**
 * Multiset line comparison. Good enough to count what a tailor pass touched
 * without pulling in a diff library: lines that don't match a line in the
 * original count as added, leftover original lines count as removed.
 */
export function compareLatex(source: string, tailored: string): LatexDiff {
  const originalLines = splitLines(source)
  const tailoredLines = splitLines(tailored)
  const remaining = new Map<string, number>()

  for (const line of originalLines) {
    remaining.set(line, (remaining.get(line) ?? 0) + 1)
  }

  const addedLineIndexes = new Set<number>()
  tailoredLines.forEach((line, index) => {
    const count = remaining.get(line) ?? 0
    if (count > 0) {
      remaining.set(line, count - 1)
    } else {
      addedLineIndexes.add(index)
    }
  })

  let removedCount = 0
  for (const count of remaining.values()) removedCount += count

  return {
    addedLineIndexes,
    addedCount: addedLineIndexes.size,
    removedCount,
    changedCount: addedLineIndexes.size + removedCount,
  }
}
