import { expect, test } from 'vitest'
import { isOurs, newQuestion, proofOf } from '../src/index'

test('only who has the key can answer, and the answer fits one question on one port', async () => {
  const question = newQuestion(), proof = await proofOf('key', 47700, question)
  expect(await isOurs({ app: 'starminal', proof }, 'key', 47700, question)).toBe(true)
  expect(await isOurs({ app: 'starminal', proof }, 'other', 47700, question)).toBe(false)
  // A program on this port could ask the real server on another port and pass the answer on.
  expect(await isOurs({ app: 'starminal', proof }, 'key', 47701, question)).toBe(false)
  expect(await isOurs({ app: 'starminal', proof }, 'key', 47700, newQuestion())).toBe(false)
  expect(proof).not.toContain('key')
})

test('anything else is not ours', async () => {
  for (const answer of [null, undefined, 5, 'hello', {}, { app: 'starminal' }, { app: 'starminal', proof: '' }, { app: 'starminal', id: 'mine' }]) expect(await isOurs(answer, 'key', 1, newQuestion())).toBe(false)
})
