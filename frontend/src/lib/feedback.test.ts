// node --test: a report fits the two ways out
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { issueUrl, mailto, type Report } from './feedback.ts'

const r: Report = { what: 'X-3 cut through\nmore', page: 'http://localhost:8000/', agent: 'test', technique: 'Interlocked', summary: 'é'.repeat(5000) }

test('an email fits what mail programs take', () => {
  const m = mailto('bug', r, 'please attach a.lamina.json')
  assert.ok(m.length < 2200, String(m.length))
  assert.match(decodeURIComponent(m.split('subject=')[1].split('&')[0]), /^Lamina report: X-3 cut through$/)
})

test('an issue URL stays under GitHub\'s limit and fills the template', () => {
  const u = new URL(issueUrl('machine', r))
  assert.ok(u.href.length < 8000)
  assert.equal(u.searchParams.get('template'), 'preset.yml'); assert.equal(u.searchParams.get('kind'), 'Machine')
})
