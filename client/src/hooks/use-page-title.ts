import { useEffect } from 'react'

const BASE_TITLE = 'Resume Tailorer — a resume written for the job'

export function usePageTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} · Resume Tailorer` : BASE_TITLE
  }, [title])
}
