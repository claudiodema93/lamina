import { useSyncExternalStore } from 'react'

// Light, dark, or as the system says: kept in localStorage, applied as the `dark` class on <html> (index.html applies it
// before the first paint too, so a light page never flashes dark).
export type Theme = 'light' | 'dark' | 'system'
const KEY = 'theme', dark = matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()
const read = (): Theme => { const v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : 'system' }
const resolved = () => (read() === 'system' ? (dark.matches ? 'dark' : 'light') : read()) as 'light' | 'dark'
function apply() {
  document.documentElement.classList.toggle('dark', resolved() === 'dark')
  document.documentElement.style.colorScheme = resolved()
  for (const f of listeners) f()
}
dark.addEventListener('change', () => { if (read() === 'system') apply() })
export function setTheme(t: Theme) {
  if (t === 'system') localStorage.removeItem(KEY); else localStorage.setItem(KEY, t)
  apply()
}
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }
export const useTheme = () => useSyncExternalStore(subscribe, read)
export const useResolvedTheme = () => useSyncExternalStore(subscribe, resolved)
