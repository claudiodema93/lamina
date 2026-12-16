// node --test: the project file's rules
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileName, nameOf, nextFree, stateOf, valuesOf } from './project.ts'

const params = [{ name: 'thickness', default: 3 }, { name: 'size', default: [0, 0, 0] }, { name: 'up_axis', default: 'z' }]

test('a revision bump lands on a free number', () => {
  assert.equal(nextFree([], '1.0', false), '1.1')
  assert.equal(nextFree(['1.1', '1.2'], '1.0', false), '1.3')
  assert.equal(nextFree(['2.0'], '1.4', true), '3.0')
})

test('a file\'s settings come back as the changes from the defaults, with names the server still reads', () => {
  assert.deepEqual(valuesOf({ thickness: 3, size: [0, 0, 0], project: 'cow', rev: '1.2', cloth: true, units: 'cm' }, params, 4),
    { cloth: true, units: 'cm' })
  assert.deepEqual(stateOf({ thickness: 4 }, params, 'cow', '1.2'), { thickness: 4, size: [0, 0, 0], up_axis: 'z', project: 'cow', rev: '1.2' })
})

test('before version 4 a size ran along the view\'s axes', () => {
  assert.deepEqual(valuesOf({ size: [0, 0, 120], up_axis: 'y' }, params, 3).size, [0, 120, 0])
})

test('names', () => {
  assert.equal(nameOf({ model: { name: 'cat.stl', b64: '' } }), 'cat.stl')
  assert.equal(fileName('a/b', '1.0'), 'a_b_v1.0.lamina.json')
})
