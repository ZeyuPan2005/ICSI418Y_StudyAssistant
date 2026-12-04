export const THEME_KEY = 'study-assistant.appearance.v1'
export const THEMES = ['system', 'light', 'dark']
export function normalizeTheme(value) { return THEMES.includes(value) ? value : 'system' }
export function readTheme(storage) {
  try { return normalizeTheme(storage?.getItem(THEME_KEY)) } catch { return 'system' }
}
export function writeTheme(storage, value) {
  const theme = normalizeTheme(value)
  try { storage?.setItem(THEME_KEY, theme) } catch { /* Appearance remains usable without storage. */ }
  return theme
}
