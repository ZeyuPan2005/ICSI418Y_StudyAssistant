import { useEffect, useState } from 'react'
import { readTheme, writeTheme } from './preferences.js'

function storage() { try { return window.localStorage } catch { return undefined } }

export function ThemeControl() {
  const [theme, setTheme] = useState(() => readTheme(storage()))
  useEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  return <label className="appearance-control"><span>Appearance</span><select aria-label="Appearance" value={theme} onChange={event => setTheme(writeTheme(storage(), event.target.value))}>
    <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
  </select></label>
}
