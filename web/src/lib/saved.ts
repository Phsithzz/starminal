/** Small choices that stay after a reload. A browser that blocks storage just forgets them. */
export function readSaved<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const value = localStorage.getItem(`starminal.${key}`) as T
    return allowed.includes(value) ? value : fallback
  } catch {
    return fallback
  }
}
export function save(key: string, value: string) {
  try { localStorage.setItem(`starminal.${key}`, value) } catch { /* nothing to do */ }
}
