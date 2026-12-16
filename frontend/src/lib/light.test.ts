// node --test: the lights' rules
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { angles, fresh, listOf, roomBox, roomOf, setLight } from './light.ts'

test('before any change there is one LED half way up the model', () => {
  assert.deepEqual(listOf({}, 100)[0].pos, [0, 0, 50])
  assert.deepEqual(listOf({}, null), [])
})

test('a real lamp sets its values, and a value of its own makes it my own', () => {
  let l = setLight([fresh(10)], 0, 'like', 'gu10', 100)
  assert.equal(l[0].kind, 'spot'); assert.equal(l[0].angle, 36)
  l = setLight(l, 0, 'lm', 800, 100)
  assert.equal(l[0].like, 'own'); assert.equal(l[0].lm, 800)
})

test('tilt points a spot in a direction of its own, from where it points now', () => {
  const l = setLight([{ ...fresh(10), aim: 'down' }], 0, 'turn', 90, 100)[0]
  assert.deepEqual([l.aim, l.tilt, l.turn], ['free', 180, 90])
  assert.deepEqual(angles({ ...fresh(100), aim: 'middle', pos: [0, 0, 100] }, 100), [180, 0])
})

test('the room holds every light', () => {
  const r = roomBox([{ ...fresh(10), pos: [500, 0, 900] }], roomOf({}), 100)
  assert.ok(r.half >= 530 && r.high >= 930)
})
