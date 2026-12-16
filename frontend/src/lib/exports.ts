// The Export panel's arithmetic, as the original page's (web/static/js/results.js): what the parts weigh, the dowel
// rods to cut, how many different parts there are, and the sizes, masses and areas in the unit on show.
import type { Unit } from './units.ts'

type Piece = { label: string; area?: number; same?: string[]; flipped?: string[] }
type Slice = { thickness: number; pieces: Piece[] }
type Rod = [number[], number[], number, number[][], ...unknown[]] & { length: number }
export type ExportPlan = {
  slices: Slice[]; sheets: number; sheet: number[]; sheet_thick?: number[]; rods?: Rod[]
  material_area_mm2?: number; sheet_usage?: number
}

export const mass = (g: number, u: Unit) => u === 'in'
  ? (g < 453.59237 ? `${+(g / 28.349523125).toPrecision(3)} oz` : `${+(g / 453.59237).toPrecision(3)} lb`)
  : (g < 1000 ? `${+g.toPrecision(3)} g` : `${+(g / 1000).toPrecision(3)} kg`)
export const volume = (mm3: number, u: Unit) => u === 'in' ? `${+(mm3 / 16387.064).toPrecision(3)} in³` : `${+(mm3 / 1000).toPrecision(3)} cm³`
// square metres with the metric units, square feet in inches, and the smaller unit while a sheet is small
export const area = (mm2: number, u: Unit) => u === 'in'
  ? (mm2 < 92903.04 ? `${+(mm2 / 645.16).toPrecision(3)} in²` : `${+(mm2 / 92903.04).toPrecision(3)} ft²`)
  : (mm2 < 1e4 ? `${+(mm2 / 100).toPrecision(3)} cm²` : `${+(mm2 / 1e6).toPrecision(3)} m²`)

const shoelace = (pts: number[][]) => Math.abs(pts.reduce((a, [x, y], i) => { const [u, v] = pts[(i + 1) % pts.length]; return a + x * v - u * y }, 0)) / 2

// The dowel rods: the plan stores them a pair of slices at a time, overlapping by a slice, so collinear pieces are
// merged and an aligned dowel through the stack counts once. Counted by name where the plan names them.
export function rods(plan: ExportPlan) {
  const lines = new Map<string, [number, number, number][]>(), q = (x: number) => Math.round(x * 100)
  for (const [a, b, dd, sec] of plan.rods ?? []) {
    const v = b.map((x, i) => x - a[i]), n = Math.hypot(...v), u = v.map(x => x / n), s = a.reduce((t, x, i) => t + x * u[i], 0)
    const k = [...u, ...a.map((x, i) => x - s * u[i]), dd].map(q).join()
    if (!lines.has(k)) lines.set(k, [])
    lines.get(k)!.push([s, s + n, shoelace(sec)])
  }
  let len = 0, vol = 0
  for (const iv of lines.values()) {
    iv.sort((p, r) => p[0] - r[0])
    let [lo, hi] = iv[0], l = 0
    const ar = iv[0][2]
    for (const [a, b] of iv.slice(1)) { if (a > hi) { l += hi - lo; lo = a } hi = Math.max(hi, b) }
    l += hi - lo; len += l; vol += l * ar
  }
  const named = new Set((plan.rods ?? []).filter(r => r.length >= 8).map(r => r[5])).size
  return { n: named || lines.size, len, vol }
}

// what the parts weigh (each part's own area × its slice's thickness × the density) and the whole sheets they are on
export function weight(plan: ExportPlan, density: number, thickness: number) {
  const g = density / 1000   // g/cm³ → g per mm³
  let parts = 0
  for (const s of plan.slices) for (const pc of s.pieces) parts += (pc.area ?? 0) * s.thickness
  const r = rods(plan), one = plan.sheet[0] * plan.sheet[1]
  const stock = Array.from({ length: plan.sheets }, (_, i) => one * (plan.sheet_thick?.[i] ?? thickness)).reduce((a, b) => a + b, 0)
  return { parts: parts * g, partsVol: parts, stock: stock * g, buy: plan.sheets * one, rods: r, rodMass: r.vol * g, assembled: (parts + r.vol) * g }
}

// identical pieces are one part in several copies (the plan decided which): how many different parts to cut
export function different(plan: ExportPlan) {
  const copies = new Set(plan.slices.flatMap(s => s.pieces.flatMap(pc => [...(pc.same ?? []), ...(pc.flipped ?? [])])))
  return plan.slices.reduce((n, s) => n + s.pieces.filter(pc => !copies.has(pc.label)).length, 0)
}

// the print set button names what its zip holds: the plates (a run of them shortened), pins and standoffs, README, key
export function setNames(names: string[]) {
  const m = names.filter(n => /\.3mf$/.test(n)).map(n => n.replace(/\.3mf$/, '').replace(/^.* 3D-PRINT standoffs x(\d+)$/, '$1 standoffs'))
  const plates = m.filter(n => /^plate-\d+$/.test(n)), rest = m.filter(n => !/^plate-\d+$/.test(n))
  return [...(plates.length > 3 ? [`${plates[0]} … ${plates.at(-1)}`] : plates), ...rest, ...(names.includes('README.txt') ? ['README'] : []),
    ...(names.some(n => /assembly-key\.txt$/.test(n)) ? ['assembly key'] : [])].join(', ')
}
