import { expect, test } from 'vitest'
import { fakeState, type Session } from '@starminal/shared'
import { talksOf, TALK_FOR } from '../src/lib/talks'

const MINUTE = 60_000, NOW = 100 * MINUTE
const session = (id: string, heard?: Session['heard']): Session => ({ ...fakeState(0).sessions[0]!, id, heard })

test('two sessions share one line, however often and in whichever direction they write', () => {
  const list = [session('b', [{ from: 'a', at: NOW - 2000 }]), session('a', [{ from: 'b', at: NOW - 1000 }, { from: 'c', at: NOW }]), session('c')]
  expect(talksOf(list, NOW)).toEqual([{ from: 'a', to: 'b', there: NOW - 2000, back: NOW - 1000 }, { from: 'a', to: 'c', there: 0, back: NOW }])
})

test('a line ends some time after the last message, or with one of its sessions', () => {
  expect(talksOf([session('a'), session('b', [{ from: 'a', at: NOW - TALK_FOR }])], NOW)).toEqual([])
  expect(talksOf([session('b', [{ from: 'gone', at: NOW }])], NOW)).toEqual([])
})
