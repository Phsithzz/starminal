/** Reads a Server-Sent Events stream that comes in pieces of any size. The server sends one `event` and one `data` line each. */
export function readEvents(onEvent: (name: string, data: string) => void): (chunk: string) => void {
  let rest = ''
  return chunk => {
    const blocks = (rest + chunk).split('\n\n')
    rest = blocks.pop()!
    for (const block of blocks) {
      const lines = block.split('\n')
      const get = (field: string) => lines.find(l => l.startsWith(field + ': '))?.slice(field.length + 2)
      const name = get('event'), data = get('data')
      if (name && data !== undefined) onEvent(name, data)
    }
  }
}
