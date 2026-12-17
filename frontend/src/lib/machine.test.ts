// node --test: what picking a machine, a material or a kind sets
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { changed, kindOf, pickMaterial, setKind, settle, pickMachine, type Mine } from './machine.ts'

const m: Mine = { materials: {}, machines: {}, sheets: [], thick: {} }
const base = () => ({ thickness: 1.5, sheet: [600, 400], gap: 3, kerf: 0, slot_offset: 0, tool_d: 0, printed: false, material: '', connect: 'tab' })

test('a fresh page cuts cardboard on a CO2 laser', () => {
  const s = base(); settle(s, m)
  assert.equal(s.material, 'cardboard'); assert.equal((s as Record<string, unknown>).machine, 'co2')
})

test('a router sets its bit, a gap of two bits and a material it cuts', () => {
  const s: Record<string, unknown> = { ...base(), material: 'cardboard', machine: 'co2' }, was = { ...s }
  pickMachine('router', s, m, 3)
  const c = changed(s, was)
  assert.equal(c.tool_d, 3.175); assert.equal(c.gap, 6.35); assert.equal(c.material, 'plywood'); assert.equal(c.thickness, 9)
})

test('a printer prints PETG; back to laser restores what the laser had', () => {
  const s: Record<string, unknown> = { ...base(), material: 'card', machine: 'co2', thickness: 1 }, last = {}
  setKind('printer', s, m, last, 3, false, 'tab')
  assert.equal(s.printed, true); assert.equal(s.material, 'PETG'); assert.equal(kindOf(s, m, false), 'printer')
  setKind('laser', s, m, last, 3, false, 'tab')
  assert.equal(s.material, 'card'); assert.equal(s.thickness, 1); assert.equal(s.printed, false)
})

test('laser + 3D printer puts the layers on standoffs, and back', () => {
  const s: Record<string, unknown> = { ...base(), material: 'card', machine: 'co2', connect: 'dowel' }, last = {}
  setKind('mix', s, m, last, 3, true, 'tab'); assert.equal(s.connect, 'standoff'); assert.equal(kindOf(s, m, true), 'mix')
  setKind('laser', s, m, last, 3, true, 'tab'); assert.equal(s.connect, 'dowel')
})

test('a metal picked brings a fiber laser and a metal sheet', () => {
  const s: Record<string, unknown> = { ...base(), material: 'card', machine: 'co2' }
  pickMaterial('steel', s, m, 3)
  assert.equal(s.machine, 'fiber'); assert.deepEqual((s.sheet as number[]).map(Math.round), [1219, 2438])
})
