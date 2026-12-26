import { expect, test } from 'vitest'
import { EMPTY, reduce } from '@starminal/shared'
import { nameOf } from '../src/lib/sessions'

const ID = '3ab3f399-5550-43f9-baa7-7d472875e90b'
const first = reduce(EMPTY, { session: ID, at: 1, type: 'usage', costUsd: 1 })

test('a session whose folder is not known yet goes by the start of its id', () => expect(nameOf(first.sessions[0]!)).toBe('3ab3f399'))
test('it gets its real name as soon as that arrives', () =>
  expect(nameOf(reduce(first, { session: ID, at: 2, type: 'working', name: 'shop' }).sessions[0]!)).toBe('shop'))
