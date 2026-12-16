// Every length is held in mm, exactly as typed, and only shown in the unit chosen (the `units` setting, which is also
// the DXF's unit). Nothing is read back from what is shown, so switching units leaves every value where it was
// (web/static/js/units.js, the same rules).
export type Unit = 'mm' | 'cm' | 'in'
export const UNIT: Record<Unit, number> = { mm: 1, cm: 0.1, in: 1 / 25.4 }
const DEC: Record<Unit, number> = { mm: 3, cm: 4, in: 4 }   // decimals shown: 0.001 mm, 0.0001 cm, 0.0001 in
export const unitOf = (u: unknown): Unit => (u === 'cm' || u === 'in' ? u : 'mm')

export const inU = (mm: number, u: Unit) => +(mm * UNIT[u]).toFixed(DEC[u])                // mm → the number shown
export const toMM = (v: number, u: Unit) => +(v / UNIT[u]).toPrecision(12)                 // typed → mm: 0.25 in is 6.35, not 6.3500000000000005

// an inch length that is an exact 64th reads as the fraction it is sold by (1/8 in, 1 1/2 in); whole inches stay plain
function frac(x: number) {
  const a = Math.abs(x) * 64, n = Math.round(a)
  if (Math.abs(a - n) > 1e-6 || n % 64 === 0) return null
  let d = 64, m = n
  while (m % 2 === 0) { m /= 2; d /= 2 }
  const w = Math.floor(m / d)
  return `${x < 0 ? '−' : ''}${w ? `${w} ` : ''}${m % d}/${d}`
}
export const lenTxt = (mm: number, u: Unit) => (u === 'in' && frac(mm * UNIT.in)) || String(inU(mm, u))   // a length in running text

// steps are the unit's own round numbers (1, 2 or 5 of a decade), and min and max sit on that grid
export const niceStep = (x: number) => { const e = 10 ** Math.floor(Math.log10(x)), m = x / e; return +((m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * e).toPrecision(6) }
export function bounds(p: { min?: number | null; max?: number | null; step?: number | null }, u: Unit) {
  if (u === 'mm') return { min: p.min ?? null, max: p.max ?? null, step: p.step ?? null }
  const f = UNIT[u], st = p.step ? niceStep(p.step * f) : null
  const g = (v: number | null | undefined, up: boolean) => v == null ? null
    : st ? +(Math[up ? 'ceil' : 'floor'](v * f / st + (up ? -1e-9 : 1e-9)) * st).toPrecision(6) : inU(v, u)
  return { min: g(p.min, true), max: g(p.max, false), step: st }
}

// Messages and help are written in mm. A run of lengths joined by × or – ("79×149 mm", "3–6 mm") shares the one mm
// at its end; an area (mm², dm²) is not a length.
const NUM = '[-−]?\\d+(?:\\.\\d+)?', MMRUN = new RegExp(`(?<![\\w.])${NUM}(?:\\s*[×–]\\s*${NUM})*\\s*mm(?![²³\\w])`, 'g')
export const inUnit = (s: string, u: Unit) => u === 'mm' ? s : s.replace(MMRUN, run => run.replace(/\s*mm$/, '')
  .replace(new RegExp(NUM, 'g'), n => { const v = +n.replace('−', '-'); return (v < 0 ? n[0] : '') + lenTxt(Math.abs(v), u) }) + ' ' + u)
  .replace(/\(mm\)/g, `(${u})`)
