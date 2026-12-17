// node --test: lengths in the unit on show, as the original page showed them
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bounds, inU, inUnit, toMM } from './units.ts'

test('a length goes there and back unchanged', () => {
  assert.equal(inU(6.35, 'in'), 0.25); assert.equal(toMM(0.25, 'in'), 6.35); assert.equal(inU(123.4, 'cm'), 12.34)
})

test('texts written in mm read in the unit', () => {
  assert.equal(inUnit('a 3.175 mm rod, sheets 300×600 mm, 12 mm² of glue (mm)', 'in'), 'a 1/8 in rod, sheets 11.811×23.622 in, 12 mm² of glue (in)')
  assert.equal(inUnit('gap 3–6 mm', 'cm'), 'gap 0.3–0.6 cm')
  assert.equal(inUnit('gap 3 mm', 'mm'), 'gap 3 mm')
})

test('min, max and step on the unit’s own grid', () => {
  assert.deepEqual(bounds({ min: 0.5, max: 20, step: 0.1 }, 'in'), { min: 0.02, max: 0.785, step: 0.005 })
})
