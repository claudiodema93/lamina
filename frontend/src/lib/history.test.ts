// node --test: undo and redo over the sliced states
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { empty, LIMIT, record, redo, undo } from './history.ts'

test('back, forward, and a new change drops what was undone', () => {
  let h = record(record(record(empty<number>(), 1), 2), 3)
  h = undo(undo(h)); assert.equal(h.now, 1)
  assert.equal(undo(h), h)                         // nothing before the first
  h = redo(h); assert.equal(h.now, 2)
  assert.equal(record(h, 2), h)                    // the state undo set, sliced: not a new step
  h = record(h, 9); assert.deepEqual([h.past, h.now, h.future], [[1, 2], 9, []])
})

test('the oldest steps go past the limit', () => {
  let h = empty<number>()
  for (let i = 0; i < LIMIT + 10; i++) h = record(h, i)
  assert.equal(h.past.length, LIMIT); assert.equal(h.past[0], 9)
})
