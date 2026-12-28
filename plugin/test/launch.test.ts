import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { look } from '@starminal/server/single'
import { serve } from '../../server/src/serve'
import { home, listen, port, prompt, send, state, VERSION } from './world'

describe('without a server', () => {
  test('the first event starts it and still arrives', async () => {
    expect(await send(prompt('a', 'Add a map'))).toMatchObject({ code: 0, output: '' })
    await expect.poll(async () => (await state()).sessions).toMatchObject([{ id: 'a', name: 'shop', app: 'terminal', title: 'Add a map', status: 'working' }])
  })

  test('five at the same moment start one server and none gets lost', async () => {
    const results = await Promise.all(['a', 'b', 'c', 'd', 'e'].map(id => send(prompt(id))))
    expect(results.map(r => r.code)).toEqual([0, 0, 0, 0, 0])
    await expect.poll(async () => (await state()).sessions.map(s => s.id).sort()).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(await look(port + 1, home)).toBe('free')
  })

  test('a message between two sessions connects them', async () => {
    const at = (address: string) => ({ CLAUDE_CODE_MESSAGING_SOCKET: `\\\\.\\pipe\\LOCAL\\${address}` })
    await send(prompt('a'), at('cc-a'))
    await send(prompt('b', '<cross-session-message from="uds:\\\\.\\pipe\\LOCAL\\cc-a" from-name="x">\nping\n</cross-session-message>'), at('cc-b'))
    await expect.poll(async () => (await state()).sessions.find(s => s.id === 'b')).toMatchObject({ title: '', address: 'cc-b', heard: [{ from: 'a' }] })
  })

  test('a session in the desktop app brings the id that the app gave it', async () => {
    await send(prompt('a'), { CLAUDE_CODE_ENTRYPOINT: 'claude-desktop', CLAUDE_CODE_HOST_SESSION_ID: 'local_9f1c' })
    await expect.poll(async () => (await state()).sessions.find(s => s.id === 'a')).toMatchObject({ app: 'desktop', idInApp: 'local_9f1c' })
  })

  test('the end of a session does not start it', async () => {
    expect(await send({ hook_event_name: 'SessionEnd' })).toMatchObject({ code: 0, output: '' })
    expect(await look(port, home)).toBe('free')
  })
})

describe('a server that does not help', () => {
  test('one that never answers gets the event once, and the hook gives up soon', async () => {
    const { bodies } = await listen(() => {})
    const result = await send(prompt('a'))
    expect(result).toMatchObject({ code: 0, output: '' })
    expect(result.took).toBeLessThan(6000)
    expect(bodies).toHaveLength(1)
  })

  test('another program on the port gets neither the event nor the key', async () => {
    const { bodies, keys } = await listen(send => send(200), 'someone else')
    expect(await send(prompt('a'))).toMatchObject({ code: 0, output: '' })
    expect({ bodies, keys }).toEqual({ bodies: [], keys: [] })
    await expect.poll(async () => (await state()).sessions).toHaveLength(1)
  })

  test('one that cannot start is given up at once and left alone for a while', async () => {
    mkdirSync(home.infoFile)
    const first = await send(prompt('a'))
    expect(first).toMatchObject({ code: 0, output: '' })
    expect(first.took).toBeLessThan(4000)

    // A second start would write the reason of the crash again.
    const crash = join(home.dir, 'crash.log'), before = readFileSync(crash, 'utf8')
    expect(await send(prompt('a'))).toMatchObject({ code: 0, output: '' })
    expect(readFileSync(crash, 'utf8')).toBe(before)
  })

  test('one from an older plugin is replaced when a session starts', async () => {
    const old = await serve({ home, port, version: '0.0.0' })
    expect(await send({ hook_event_name: 'SessionStart', source: 'startup' })).toMatchObject({ code: 0, output: '' })
    await old!.stopped
    expect(await look(port, home)).toEqual({ version: VERSION })
    await expect.poll(async () => (await state()).sessions).toHaveLength(1)
  })
})
