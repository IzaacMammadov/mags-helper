import { useEffect, useState } from 'react'
import { Moon, Sun } from './Icons'

export type Theme = 'light' | 'dark'

export const THEME_KEY = 'mh-theme'

/** The theme actually in force. index.html has already resolved it and stamped it on
 * <html> before first paint, so it is read from there rather than worked out again —
 * the button then cannot disagree with what is on screen. */
function inForce(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

/** Switches the site between light and dark, and remembers the choice.
 *
 * Once chosen, the choice sticks: the bench may well be sitting in a bright court
 * room with a dark laptop setting, or the reverse, so an explicit preference
 * outranks the operating system's. Until one is made, the system's is followed. */
export default function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(inForce)
  const other: Theme = theme === 'dark' ? 'light' : 'dark'

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      // Private browsing can refuse storage; the theme still applies for this visit.
    }
  }, [theme])

  return (
    <button
      type="button"
      className="mh-theme"
      onClick={() => setTheme(other)}
      aria-label={`Switch to ${other} mode`}
      title={`Switch to ${other} mode`}
    >
      <span className="mh-theme__icon" aria-hidden="true">
        {other === 'dark' ? <Moon /> : <Sun />}
      </span>
      <span>{other === 'dark' ? 'Dark' : 'Light'}</span>
    </button>
  )
}
