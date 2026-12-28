import { readFileSync } from 'node:fs'

const LISTS = ['/proc/net/tcp', '/proc/net/tcp6']
const read = (file: string) => readFileSync(file, 'utf8')

/**
 * True when another user of this computer opened the connection from port `from` to port `to`. Linux shows every user how
 * the others started their programs, so somebody could see the address of the page and be faster than the browser. Only
 * Linux has these lists. The system itself (0) may come in: it passes on the browser of Windows to a Linux inside it.
 */
export function isOtherUser(from: number, to: number, list = read, me = process.getuid?.() ?? null): boolean {
  if (me === null) return false
  return LISTS.some(file => ownersOf(textOf(file, list), from, to).some(user => user !== me && user !== 0))
}

function textOf(file: string, list: typeof read): string {
  try { return list(file) } catch { return '' }
}

function ownersOf(text: string, from: number, to: number): number[] {
  const [start, end] = [from, to].map(port => ':' + port.toString(16).toUpperCase().padStart(4, '0'))
  return text.split('\n').map(line => line.trim().split(/\s+/)).filter(([, local, remote]) => local?.endsWith(start!) && remote?.endsWith(end!)).map(columns => Number(columns[7]))
}
