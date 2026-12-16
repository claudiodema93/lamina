// node --test: which model axis each size box writes to, against the original page's three.js sizeAxes
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sizeAxes } from './size.ts'

test('the size boxes follow the turned model', () => {
  assert.deepEqual(sizeAxes('z', [0, 0, 0]), [0, 1, 2])
  assert.deepEqual(sizeAxes('z', [0, 0, 90]), [1, 0, 2])        // a quarter turn about z swaps x and y
  assert.deepEqual(sizeAxes('z', [90, 0, 0]), [0, 2, 1])        // about x swaps y and z
  assert.deepEqual(sizeAxes('z', [90, 0, 90]), [2, 0, 1])       // the bunny's preset: its z box is its file's y
  assert.deepEqual(sizeAxes('y', [0, 0, 0]), [2, 0, 1])         // a y-up file stood up
})
