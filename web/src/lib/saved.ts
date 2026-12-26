/** Small choices that stay after a reload. A browser that blocks storage just forgets them. */
export function readSaved<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  const value = readText(key) as T
  return allowed.includes(value) ? value : fallback
}
export function readText(key: string): string | null {
  try { return localStorage.getItem(`starminal.${key}`) } catch { return null }
}
export function save(key: string, value: string) {
  try { localStorage.setItem(`starminal.${key}`, value) } catch { /* nothing to do */ }
}
