function hashString(input: string) {
  let hash = 2166136261
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return Math.abs(hash)
}

export function pickScores(seed: string) {
  const hash = hashString(seed)
  const scoreBefore = 54 + (hash % 13)
  const scoreAfter = Math.min(Math.max(scoreBefore + 19, 84 + ((hash >>> 4) % 10)), 96)
  return { scoreBefore, scoreAfter }
}

export function readRoleTitle(jobDescription: string) {
  const firstLine = jobDescription
    .split('\n')
    .map((line) => line.replace(/^[#*\-\s]+/, '').trim())
    .find((line) => line.length > 0)

  if (!firstLine) return 'this role'

  const shortLine = firstLine.split(/\s[—–|]\s|\s-\s/)[0] ?? firstLine
  const title = shortLine
    .split(/\s+/)
    .slice(0, 6)
    .join(' ')
    .replace(/[.,:;]+$/, '')
  return title.length > 64 ? `${title.slice(0, 61).trim()}…` : title
}

const STOPWORDS = new Set(
  `a an and are as at be by for from has have how in into is it its job of on or our
  that the their they this to us we will with you your role roles company team teams
  work working experience experienced skills skill knowledge ability able strong
  excellent good great plus preferred required requirements responsibilities
  description looking join growing help keep new using build building years year
  candidate candidates position opportunity benefits salary apply application`
    .split(/\s+/)
    .filter(Boolean),
)

function jobKeywords(jobDescription: string) {
  const counts = new Map<string, number>()
  const tokens = jobDescription.toLowerCase().match(/[a-z][a-z0-9+#.-]{2,}/g) ?? []
  for (const token of tokens) {
    if (STOPWORDS.has(token)) continue
    counts.set(token, (counts.get(token) ?? 0) + 1)
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([token]) => token)
    .slice(0, 40)
}

function scoreLine(line: string, keywords: string[]) {
  const lower = line.toLowerCase()
  return keywords.reduce((score, keyword) => (lower.includes(keyword) ? score + 1 : score), 0)
}

function reorderSlots(lines: string[], indices: number[], keywords: string[]) {
  if (indices.length < 2) return 0
  const entries = indices.map((index) => ({
    index,
    line: lines[index] as string,
    score: scoreLine(lines[index] as string, keywords),
  }))
  const sorted = [...entries].sort((a, b) => b.score - a.score || a.index - b.index)
  let moved = 0
  sorted.forEach((entry, position) => {
    const slot = indices[position] as number
    if (lines[slot] !== entry.line) moved += 1
    lines[slot] = entry.line
  })
  return moved
}

function isListStart(trimmed: string) {
  return trimmed === '\\resumeItemListStart' || trimmed.startsWith('\\begin{itemize}')
}

function isListEnd(trimmed: string) {
  return trimmed === '\\resumeItemListEnd' || trimmed.startsWith('\\end{itemize}')
}

function isListItem(trimmed: string) {
  return trimmed.startsWith('\\resumeItem{') || trimmed.startsWith('\\item')
}

export function buildSuggestions(jobDescription: string) {
  const roleTitle = readRoleTitle(jobDescription)
  return [
    `Reordered bullets for ${roleTitle} by overlap with the posting; every employer, date, and metric is unchanged.`,
    'Demo mode is a deterministic relevance pass, not an AI rewrite.',
    'Add OPENAI_API_KEY and set MOCK_EXTERNALS=false for full sentence-level tailoring.',
  ]
}

/**
 * Deterministic demo tailoring: reorder single-line bullets inside each
 * itemize/resumeItem group by keyword overlap with the posting. The document,
 * facts, and metrics are preserved; only order changes.
 */
export function buildTailoredLatex(sourceLatex: string, jobDescription: string) {
  const roleTitle = readRoleTitle(jobDescription)
  const keywords = jobKeywords(jobDescription)
  if (keywords.length === 0) return sourceLatex

  const matched = keywords.filter((keyword) => sourceLatex.toLowerCase().includes(keyword))
  const lines = sourceLatex.split('\n')
  let moved = 0
  let inList = false
  let itemIndices: number[] = []

  for (let index = 0; index < lines.length; index += 1) {
    const trimmed = (lines[index] as string).trim()

    if (isListStart(trimmed)) {
      inList = true
      itemIndices = []
      continue
    }

    if (isListEnd(trimmed)) {
      moved += reorderSlots(lines, itemIndices, keywords)
      inList = false
      itemIndices = []
      continue
    }

    if (inList && isListItem(trimmed)) itemIndices.push(index)
  }

  const header = [
    `% Tailored locally in demo mode for: ${roleTitle}`,
    `% Relevance pass: reordered ${moved} resume line${moved === 1 ? '' : 's'} for this posting.`,
    matched.length ? `% Matched keywords: ${matched.slice(0, 10).join(', ')}` : null,
  ]
    .filter(Boolean)
    .join('\n')

  const bodyIndex = lines.findIndex((line) => line.includes('\\begin{document}'))
  if (bodyIndex !== -1) lines.splice(bodyIndex + 1, 0, header)
  return lines.join('\n')
}
