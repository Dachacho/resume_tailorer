export const MAX_FILE_BYTES = 10 * 1024 * 1024

export const ACCEPTED_FILE_TYPES =
  '.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document'

const ACCEPTED_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
])

export function validateResumeFile(file: File): string | null {
  const extension = file.name.toLowerCase().split('.').pop()
  const allowedExtension = extension === 'pdf' || extension === 'docx'
  const allowedMime = !file.type || ACCEPTED_MIME_TYPES.has(file.type)

  if (!allowedExtension || !allowedMime) {
    return 'Upload a PDF or DOCX file. Other formats cannot be read.'
  }
  if (file.size === 0) {
    return 'That file is empty. Choose a resume with text in it.'
  }
  if (file.size > MAX_FILE_BYTES) {
    return 'That file is larger than 10 MB. Choose a smaller PDF or DOCX.'
  }
  return null
}
