import { useEffect } from 'react'

const BASE_TITLE = 'Resume Tailorer — LaTeX resumes, tailored'

export function usePageTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} · Resume Tailorer` : BASE_TITLE
  }, [title])
}
