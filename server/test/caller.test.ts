import { execFile, spawnSync } from 'node:child_process'
import { createServer as createWeb } from 'node:http'
import { connect, createServer, type AddressInfo } from 'node:net'
import { expect, test } from 'vitest'
import { EMPTY } from '@starminal/shared'
import { isOtherUser } from '../src/caller'
import { createHub } from '../src/hub'
import { createApp } from '../src/http'

/** What Linux shows. 40001 is 9C41 and 47700 is BA54. The first line is the server's own end of the connection. */
const line = (local: string, remote: string, uid: number) => `   0: ${local} ${remote} 01 00000000:00000000 00:00000000 00000000  ${uid}        0 1234 1 0000000000000000 20 4 30 10 -1`
const HEAD = '  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode'
const table = (uid: number) => [HEAD, line('0100007F:BA54', '0100007F:9C41', 1000), line('0100007F:9C41', '0100007F:BA54', uid), ''].join('\n')
const ask = (files: Record<string, string>, me: number | null = 1000) => isOtherUser(40001, 47700, file => { if (!(file in files)) throw new Error('missing'); return files[file]! }, me)

test('the same user may come in, another one may not', () => {
  expect(ask({ '/proc/net/tcp': table(1000) })).toBe(false)
  expect(ask({ '/proc/net/tcp': table(1001) })).toBe(true)
})

test('a program that speaks IPv6 is in a list of its own', () => {
  const six = [HEAD, line('0000000000000000FFFF00000100007F:9C41', '0000000000000000FFFF00000100007F:BA54', 1001)].join('\n')
  expect(ask({ '/proc/net/tcp': HEAD, '/proc/net/tcp6': six })).toBe(true)
})

test('the system itself may come in, because it passes on the browser of Windows to Linux inside it', () => {
  expect(ask({ '/proc/net/tcp': table(0) })).toBe(false)
})

test('where nothing is known, the pass alone decides', () => {
  expect(ask({})).toBe(false)
  expect(ask({ '/proc/net/tcp': HEAD })).toBe(false)
  expect(ask({ '/proc/net/tcp': table(1001) }, null)).toBe(false)
})

test('a real connection of this program is not of another user', async () => {
  const server = createServer(), seen = new Promise<boolean>(done => server.on('connection', s => { done(isOtherUser(s.remotePort!, s.localPort!)); s.destroy() }))
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
  connect((server.address() as AddressInfo).port, '127.0.0.1').on('error', () => {})
  expect(await seen).toBe(false)
  server.close()
})

/** Needs a second user, so it runs where a command may change the user without a password, and always on GitHub. */
const canChangeUser = process.platform === 'linux' && (!!process.env.CI || spawnSync('sudo', ['-n', '-u', 'nobody', 'true']).status === 0)
test.runIf(canChangeUser)('on Linux another user who is faster than the browser does not get the key', async () => {
  const app = createWeb(createApp({ hub: createHub(EMPTY, { holdMs: 0 }), token: 'secret-key', version: '1.2.3', onQuit: () => {} }))
  await new Promise<void>(done => app.listen(0, '127.0.0.1', done))
  const url = `http://127.0.0.1:${(app.address() as AddressInfo).port}`
  const { pass } = await (await fetch(url + '/api/pass', { method: 'POST', headers: { authorization: 'Bearer secret-key' } })).json() as { pass: string }
  const trade = (...before: string[]) => new Promise<string>((done, fail) => {
    const [command, ...args] = [...before, 'curl', '-s', '-w', ' %{http_code}', '-d', JSON.stringify({ pass }), url + '/api/key']
    execFile(command!, args, (error, output) => error ? fail(error) : done(output))
  })
  expect(await trade('sudo', '-n', '-u', 'nobody')).toBe(' 403')
  expect(await trade()).toBe('{"key":"secret-key"} 200')
  app.close()
})
