// node --test: the sentences a plan says, back from their codes, with the numbers as Python writes them.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { number, say } from './say.ts'

const catalogue = (lang: string) => JSON.parse(readFileSync(new URL(`../../../i18n/${lang}.json`, import.meta.url), 'utf8')).messages
const en = catalogue('en'), it = catalogue('it')

test("numbers are Python's format(v, spec)", () => {
  // what Python 3 answers: a tie goes to even on the float's exact value, g turns to an exponent past p digits
  const python: [number, string, string][] = [
    [1.25, '.1f', '1.2'], [2.5, '.0f', '2'], [0.125, '.2f', '0.12'], [2.675, '.2f', '2.67'], [-0.01, '.1f', '-0.0'],
    [1.2345e-05, 'g', '1.2345e-05'], [1234567, 'g', '1.23457e+06'], [999999.5, 'g', '1e+06'], [9.9999, '.3g', '10'],
    [99.96, '.3g', '100'], [9.999e-05, 'g', '9.999e-05'], [100, 'g', '100'], [0.5, '.0%', '50%'], [1.5, '+.1f', '+1.5'],
    [-1.25, '+.1f', '-1.2'], [2.3, 'g', '2.3'], [6, '.1f', '6.0'], [61, '', '61'],
  ]
  for (const [v, spec, want] of python) assert.equal(number(v, spec), want, `format(${v}, '${spec}')`)
})

test('a sentence with a sentence inside comes back as the plan said it', () => {
  const said = { code: 'bare_too_big', params: { count: 61, d_mm: 6.0, remedy: { code: 'bare_fits', params: { fits_mm: 2.3 } } } }
  assert.equal(say(said, c => en[c]),
    '61 pair(s) of slices got no connector — a 6 mm one does not fit them: set the dowel diameter to about 2.3 mm, or set connect to none and line them up by eye')
  assert.match(say(said, c => it[c]), /2\.3 mm/)
})

test('a list param is said with its separator', () => {
  const code = Object.keys(en).find(c => /\{\w+_items\}/.test(en[c]))!
  const name = /\{(\w+_items)\}/.exec(en[code])![1]
  assert.match(say({ code, params: { [name]: ['a', 'b'] } }, c => en[c]), /a, b/)
})
