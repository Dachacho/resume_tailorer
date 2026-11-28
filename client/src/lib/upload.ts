export const MAX_FILE_BYTES = 2 * 1024 * 1024

export const ACCEPTED_FILE_TYPES = '.tex,text/x-tex,application/x-tex,text/plain'

export const LATEX_MARKERS = ['\\documentclass', '\\begin{document}', '\\end{document}'] as const

export const LATEX_MARKER_ERROR =
  'That file doesn’t look like a complete LaTeX document. It needs \\documentclass, \\begin{document}, and \\end{document}.'

export interface LatexInspection {
  error: string | null
  text: string | null
}

export function validateLatexFile(file: File): string | null {
  if (!file.name.toLowerCase().endsWith('.tex')) {
    return 'Upload a .tex file. This app only tailors LaTeX resumes.'
  }
  if (file.size === 0) {
    return 'That file is empty. Choose a LaTeX resume with content in it.'
  }
  if (file.size > MAX_FILE_BYTES) {
    return 'That file is larger than 2 MB. Choose a smaller .tex file.'
  }
  return null
}

/**
 * Reads the upload once and checks the three markers the server also requires.
 * Reading here means the dashboard can show the original document without a
 * second pass over the file.
 */
export async function inspectLatexFile(file: File): Promise<LatexInspection> {
  const basicError = validateLatexFile(file)
  if (basicError) return { error: basicError, text: null }

  let text: string
  try {
    text = await file.text()
  } catch {
    return { error: 'That file couldn’t be read. Export it again as UTF-8 LaTeX.', text: null }
  }

  const missing = LATEX_MARKERS.some((marker) => !text.includes(marker))
  if (missing) return { error: LATEX_MARKER_ERROR, text: null }

  return { error: null, text }
}
