import { expect, test } from 'vitest'
import { pace } from '../src/theme/multiverse/pace'

const feed = (gaps: number[]) => { const slower = pace(); return gaps.filter(g => slower(g)).length }
const times = (n: number, gap: number) => Array<number>(n).fill(gap)

test('a smooth screen keeps its sharpness', () => expect(feed(times(600, 16))).toBe(0))
test('a screen that is slow for a while asks for less', () => expect(feed(times(12, 90))).toBe(1))
test('one long pause, as after a hidden tab, is not a slow screen', () => expect(feed([...times(30, 16), 60_000, ...times(30, 16)])).toBe(0))
test('it asks again only after it was slow for as long again', () => {
  expect(feed(times(23, 90))).toBe(1)
  expect(feed(times(24, 90))).toBe(2)
})
