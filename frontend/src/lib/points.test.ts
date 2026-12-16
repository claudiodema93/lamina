// node --test: what a click with the points tool puts in the settings
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Plan } from './plan.ts'
import { pointAt } from './points.ts'

const M = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 12], [0, 0, 0, 1]]   // a layer 12 mm up
const plan = { bbox: [100, 80, 60], slices: [{ label: 'Z-3', M }], mid: [0, 0, 0], axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  curve_pts: [[-40, 0], [40, 0]], curve3d: [[-40, 0, 0], [0, 0, 0], [40, 0, 0]],
  axes3d: [[[0, 0, -30], [0, 0, 30]]] } as unknown as Plan
const from = (v: Record<string, unknown>) => (k: string) => v[k]

test('stacked: a dowel in the layer, and the same click takes it away', () => {
  const put = pointAt(plan, 'stacked', from({ connect: 'none' }), [10.04, -5, 12], 'Z-3')
  assert.deepEqual(put, { dowels: [[10, -5]], placement: 'aligned', connect: 'tab' })
  assert.deepEqual(pointAt(plan, 'stacked', from({ dowels: [[10, -5]] }), [11, -4, 12], 'Z-3'), { dowels: [] })
})

test('stacked, placement lines: a dowel through the whole stack', () => {
  assert.deepEqual(pointAt(plan, 'stacked', from({ placement: 'lines', axis: 'z' }), [5, 6, 7], 'Z-3'), { lines: [[[5, 6, -30], [5, 6, 30]]] })
})

test('curve: a point in its plane, in order; the last two stay', () => {
  assert.deepEqual(pointAt(plan, 'curve', from({ plane: 'xz' }), [0, 9, 20], 'R-1'), { curve: [[-40, 0], [0, 20], [40, 0]] })
  assert.equal(pointAt(plan, 'curve', from({}), [40, 0, 1], 'R-1'), null)
})

test('curve, shift: a branch from the nearest point of the curve out to the click', () => {
  assert.deepEqual(pointAt(plan, 'curve', from({}), [0, 0, -20], 'R-1', true), { branches: [[[0, 0, -7], [0, 0, -20]]] })
})

test('radial: a new axis through the click, parallel to the nearest and as long', () => {
  assert.deepEqual(pointAt(plan, 'radial', from({}), [20, 5, 3], 'R-1'), { axes: [[[0, 0, -30], [0, 0, 30]], [[20, 5, -27], [20, 5, 33]]] })
})

test('handles: a radial axis has two ends; a dropped end stays on the plane the others share', async () => {
  const { handles, moveHandle } = await import('./points.ts')
  const two = { ...plan, axes3d: [[[0, 0, -30], [0, 0, 30]], [[20, 0, -30], [20, 0, 30]]] } as Plan
  assert.deepEqual(handles(two, 'radial', from({})).map(h => h.id), ['axes:0:0', 'axes:0:1', 'axes:1:0', 'axes:1:1'])
  assert.deepEqual(moveHandle(two, 'radial', from({}), 'axes:1:1', [25, 9, 40]), { axes: [[[0, 0, -30], [0, 0, 30]], [[20, 0, -30], [25, 0, 40]]] })
})

test('handles: a curve point dropped is read back into its plane, in order', async () => {
  const { handles, moveHandle } = await import('./points.ts')
  assert.deepEqual(handles(plan, 'curve', from({})).filter(h => h.kind === 'curve').map(h => h.at), [[-40, 0, 0], [40, 0, 0]])
  assert.deepEqual(moveHandle(plan, 'curve', from({}), 'curve:0', [60, 7, 5]), { curve: [[40, 0], [60, 5]] })
})

test('curve: a click on a branch takes it away', () => {
  assert.deepEqual(pointAt(plan, 'curve', from({ branches: [[[0, 0, -7], [0, 0, -20]]] }), [0, 1, -15], 'R-1'), { branches: [] })
})
