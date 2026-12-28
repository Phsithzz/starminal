import { expect, test } from 'vitest'
import { tradePass } from '../src/source/enter'

const KEY = 'k'.repeat(43)

test('a pass is traded for the key', async () => {
  const asked: unknown[] = []
  const server = (async (url: string, init: RequestInit) => { asked.push([url, init.method, init.body]); return Response.json({ key: KEY }) }) as typeof fetch
  expect(await tradePass('p', server)).toBe(KEY)
  expect(asked).toEqual([['/api/key', 'POST', '{"pass":"p"}']])
})

test('a used pass, a strange answer or no server give no key', async () => {
  const answers = [async () => new Response(null, { status: 403 }), async () => Response.json({ key: '<b>' }), async () => Response.json(null), async () => { throw new Error('gone') }]
  for (const answer of answers) expect(await tradePass('p', answer as typeof fetch)).toBeNull()
})
