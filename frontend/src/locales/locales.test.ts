// node --test: every text the page asks for by a fixed key is in both catalogues, so none shows as its bare key
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const src = join(import.meta.dirname, '..')
const files = (dir: string): string[] => readdirSync(dir).flatMap(f => {
  const p = join(dir, f)
  return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) && !f.endsWith('.test.ts') && !f.endsWith('.d.ts') ? [p] : []
})
const keys = new Set(files(src).flatMap(f => [...readFileSync(f, 'utf8').matchAll(/\bt\(\s*'([\w.-]+)'/g)].map(m => m[1])))
const has = (cat: Record<string, unknown>, key: string) => {
  const parts = key.split('.'), last = parts.pop()!
  let at: unknown = cat
  for (const p of parts) at = (at as Record<string, unknown> | undefined)?.[p]
  const o = at as Record<string, unknown> | undefined
  return !!o && (last in o || `${last}_one` in o || `${last}_other` in o)   // a count picks its plural form
}

for (const lang of ['en', 'it']) {
  test(`every fixed key is in ${lang}.json`, () => {
    const cat = JSON.parse(readFileSync(join(src, 'locales', `${lang}.json`), 'utf8'))
    assert.ok(keys.size > 100, String(keys.size))
    assert.deepEqual([...keys].filter(k => !has(cat, k)).sort(), [])
  })
}
