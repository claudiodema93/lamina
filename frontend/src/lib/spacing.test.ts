// node --test: the spacing curve's spline and the graph's buttons
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addPoint, closed, smooth, spline } from './spacing.ts'

test('the spline goes through its points and never overshoots them', () => {
  const pts = [[0, 10], [0.5, 30], [1, 20]], f = spline(pts)
  for (const [t, s] of pts) assert.ok(Math.abs(f(t) - s) < 1e-9)
  for (let t = 0; t <= 1; t += 0.01) assert.ok(f(t) >= 10 - 1e-9 && f(t) <= 30 + 1e-9)
})

test('a point goes in the widest stretch, on the curve', () => {
  const [out, i] = addPoint([[0, 10], [0.2, 10], [1, 30]], false)
  assert.equal(i, 2); assert.equal(out[2][0], 0.6); assert.ok(out[2][1] > 10 && out[2][1] < 30)
})

test('smooth keeps the ends; a periodic curve ends where it starts', () => {
  assert.deepEqual(smooth([[0, 10], [0.5, 30], [1, 10]]), [[0, 10], [0.5, 20], [1, 10]])
  assert.deepEqual(closed([[0, 10], [1, 40]], true), [[0, 10], [1, 10]])
})
