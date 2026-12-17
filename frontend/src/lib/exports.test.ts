// node --test: the Export panel's arithmetic
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { area, different, mass, rods, setNames, weight, type ExportPlan } from './exports.ts'

const sq = [[0, 0], [2, 0], [2, 2], [0, 2]]   // a 4 mm² rod section
const plan = {
  sheets: 2, sheet: [100, 50], slices: [{ thickness: 3, pieces: [{ label: 'A', area: 1000, same: ['B'] }, { label: 'B', area: 1000 }, { label: 'C', area: 500 }] }],
  rods: [[[0, 0, 0], [0, 0, 10], 2, sq], [[0, 0, 8], [0, 0, 20], 2, sq], [[5, 0, 0], [5, 0, 4], 2, sq]],
} as unknown as ExportPlan

test('collinear rod pieces are one rod', () => {
  const r = rods(plan); assert.equal(r.n, 2); assert.equal(r.len, 24); assert.equal(r.vol, 96)
})

test('parts, stock and the whole model weigh what they should', () => {
  const w = weight(plan, 1, 3)
  assert.equal(w.parts, 7.5); assert.equal(w.stock, 30); assert.equal(w.buy, 10000); assert.equal(w.assembled, 7.596)
})

test('copies count once; units', () => {
  assert.equal(different(plan), 2)
  assert.equal(mass(1500, 'mm'), '1.5 kg'); assert.equal(mass(100, 'in'), '3.53 oz'); assert.equal(area(2e6, 'cm'), '2 m²')
  assert.equal(setNames(['plate-1.3mf', 'plate-2.3mf', 'plate-3.3mf', 'plate-4.3mf', 'pins-1.3mf', 'README.txt']), 'plate-1 … plate-4, pins-1, README')
})
