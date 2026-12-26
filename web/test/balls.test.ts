import { expect, test } from 'vitest'
import type { FileChange, Line } from '@starminal/shared'
import { ballsOf, MAX_BALLS } from '../src/theme/multiverse/balls'

const file = (added: number, removed: number, signs = '') =>
  ({ path: 'a.ts', added, removed, patch: [...signs].map(sign => ({ sign, text: 'x' }) as Line) }) as FileChange
const count = (f: FileChange) => { const b = ballsOf(f); return { '+': b.filter(s => s === '+').length, '-': b.filter(s => s === '-').length, all: b.length } }

test('a small change has two balls for each line shown', () => expect(count(file(2, 1, '-++ '))).toEqual({ '+': 4, '-': 2, all: 8 }))

test('a change too long to show whole is as big as its real count, not as the part shown', () =>
  expect(count(file(300, 100, '+-'))).toEqual({ '+': 30, '-': 10, all: MAX_BALLS }))

test('a file with no lines still has balls', () => expect(count(file(0, 0)).all).toBeGreaterThan(0))
