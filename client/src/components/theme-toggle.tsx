import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../context/theme'

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme()
  const nextTheme = theme === 'dark' ? 'light' : 'dark'

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to ${nextTheme} theme`}
      title={`Switch to ${nextTheme} theme`}
      className="inline-flex size-9 items-center justify-center rounded-full text-muted transition-[background-color,color,transform] duration-150 hover:bg-surface-2 hover:text-ink active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
    >
      {theme === 'dark' ? (
        <Sun className="size-[1.05rem]" aria-hidden="true" />
      ) : (
        <Moon className="size-[1.05rem]" aria-hidden="true" />
      )}
    </button>
  )
}
