// node --test: the messages of a plan, listed and taken together, with the fixes each part offers merged into one.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { entries, grouped } from './messages.ts'
import type { Plan } from './plan.ts'

const part = (label: string, warnings: string[], by: number) =>
  ({ label, errors: [], warnings, pieces: [], fixes: [{ error: 'island', options: [{ title: 'move it', set: { offset: { [label]: by } } }] }] })
const plan = {
  errors: ['too big'], warnings: ['loose'], notes: ['n'], fixes: [{ error: 'too big', options: [{ title: 'scale', set: { scale: 0.5 } }] }],
  dropped: [{ label: 'Z-9', errors: ['too small'] }],
  slices: [part('Z-1', ['island'], 1), part('Z-2', ['island'], 2)],
} as unknown as Plan

test('errors first, each part named, its fixes found by its text', () => {
  const list = entries(plan)
  assert.deepEqual(list.map(e => [e.kind, e.text, e.parts.map(p => p.label).join()]), [
    ['errors', 'too big', ''], ['errors', 'too small', 'Z-9'],
    ['warnings', 'island', 'Z-1'], ['warnings', 'island', 'Z-2'], ['warnings', 'loose', ''], ['notes', 'n', '']])
  assert.deepEqual(list[0].options, [{ title: 'scale', note: undefined, sets: [{ scale: 0.5 }] }])
  assert.equal(list[1].parts[0].pick, false)   // a part left out is not in the view to select
})

test('the same message from many parts is one, with one button that fixes them all', () => {
  const island = grouped(entries(plan)).find(e => e.text === 'island')!
  assert.deepEqual(island.parts.map(p => p.label), ['Z-1', 'Z-2'])
  assert.deepEqual(island.options, [{ title: 'move it', note: undefined, sets: [{ offset: { 'Z-1': 1 } }, { offset: { 'Z-2': 2 } }] }])
})
