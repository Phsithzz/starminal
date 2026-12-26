import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from 'vitest'
import { POLICY } from '../src/http'

const demo = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../vercel.json'), 'utf8'))
const headersOf = (source: string) => Object.fromEntries(demo.headers.find((h: { source: string }) => h.source === source).headers.map((h: { key: string; value: string }) => [h.key, h.value]))

test('the demo on Vercel may load as little as the page on your computer', () => {
  expect(headersOf('/(.*)')).toMatchObject({ 'Content-Security-Policy': POLICY, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' })
})

test('a push does not put anything online by itself', () => {
  expect(demo.git.deploymentEnabled).toBe(false)
})
