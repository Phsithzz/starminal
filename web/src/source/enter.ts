/** Trades the pass from the address for the key. Gives null when it was used before, or when nobody answers. */
export async function tradePass(pass: string, ask: typeof fetch = (...a) => fetch(...a)): Promise<string | null> {
  try {
    const res = await ask('/api/key', { method: 'POST', body: JSON.stringify({ pass }) })
    const { key } = await res.json() as { key?: unknown }
    return isKey(key) ? key : null
  } catch {
    return null
  }
}

export const isKey = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{43}$/.test(value)
