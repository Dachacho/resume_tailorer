const KEYWORD_POOL = [
  'design systems',
  'activation',
  'onboarding',
  'accessibility',
  'user research',
  'experimentation',
  'figma',
  'prototyping',
  'cross-functional',
  'product strategy',
  'analytics',
  'roadmap',
  'mentoring',
]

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
  const scoreBefore = 52 + (hash % 13)
  const scoreAfter = Math.max(scoreBefore + 18, 84 + ((hash >>> 4) % 10))
  return { scoreBefore, scoreAfter: Math.min(scoreAfter, 96) }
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

function matchedKeywords(jobDescription: string) {
  const lower = jobDescription.toLowerCase()
  return KEYWORD_POOL.filter((keyword) => lower.includes(keyword))
}

export function buildSuggestions(jobDescription: string) {
  const keywords = matchedKeywords(jobDescription)
  const first = keywords[0]
  const second = keywords[1]

  const suggestions = [
    'Moved the work closest to this role to the top of your experience section.',
    first
      ? `Used the posting's language for ${first}${second ? ` and ${second}` : ''} where your history supports it.`
      : 'Used the posting’s vocabulary for the skills your history already supports.',
    'Rewrote responsibility statements as outcomes, keeping every role title and date unchanged.',
    'Cut two older bullets that did not carry weight for this posting.',
    'Left your years of experience, employers, and education exactly as they were.',
  ]

  return suggestions
}

export function buildTailoredResume(jobDescription: string) {
  const roleTitle = readRoleTitle(jobDescription)
  const keywords = matchedKeywords(jobDescription)
  const focus = keywords.length
    ? keywords.slice(0, 3).join(', ')
    : 'product discovery, systems thinking, cross-functional delivery'

  return `# Alex Rivera

Product designer · Lisbon, Portugal · [alex.rivera@example.com](mailto:alex.rivera@example.com) · [linkedin.com/in/alexrivera](https://linkedin.com/in/alexrivera)

## Summary

Product designer with eight years building B2B and consumer products from first research question to shipped interface. This draft is tailored for **${roleTitle}**, with emphasis on ${focus}.

## Experience

### Northwind Labs — Senior Product Designer
*2021 — Present*

- Led design for activation and onboarding across web and mobile, working with product and engineering from discovery through release.
- Built and documented a 40-component design system now used by three product teams, cutting new-screen design time roughly in half.
- Ran quarterly research rounds with trial and churned customers; findings reshaped the pricing page and the first-run checklist.
- Partnered with data on funnel instrumentation, then used the results to prioritise the next quarter's roadmap.

### Fieldnote — Product Designer
*2018 — 2021*

- Designed the core reporting workflow used daily by operations teams, from early prototypes to a shipped, accessible interface.
- Introduced usability testing into the release cycle, with sessions every other week and findings tracked alongside engineering work.
- Worked with support to turn recurring complaints into a prioritised backlog of interface fixes.

### Studio Meridian — Designer
*2016 — 2018*

- Designed marketing sites and product interfaces for early-stage clients, often as the only designer on the engagement.
- Created the studio's first shared component library, reducing handoff rework between design and development.

## Skills

- **Design:** product discovery, interaction design, ${focus}, prototyping, accessibility (WCAG 2.2 AA)
- **Research:** moderated interviews, usability testing, survey design, synthesis
- **Tools:** Figma, FigJam, Maze, Amplitude, Linear
- **Collaboration:** cross-functional planning, design critique, mentoring

## Education

**BA, Communication Design** — University of Lisbon, 2016

---

*Draft prepared for ${roleTitle}. Every employer, title, date, and result above comes from the original resume; wording and order changed.*`
}
