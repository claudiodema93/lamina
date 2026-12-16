// What you make with: the machine, the material, its stock thickness and sheet, as the original page chose them
// (web/static/js/presets.js and main.js). Every function works on `s`, every setting by name with the defaults filled
// in, and changes it in place: the caller sets what differs afterwards (changed()). What the person added (materials,
// machines, thicknesses, sheet sizes, presets) is kept in this browser under the original page's keys.
import { MACHINES, MATERIALS, SHEETS, type Machine, type Material, type Sheet } from './catalog.ts'

export type S = Record<string, any>   // eslint-disable-line @typescript-eslint/no-explicit-any
export type Kind = 'laser' | 'router' | 'printer' | 'mix'
export type Mine = { materials: Record<string, Material>; machines: Record<string, Machine>; sheets: Sheet[]; thick: Record<string, number[]> }

const read = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? '') ?? d } catch { return d } }
export const mine = (): Mine => ({ materials: read('slicer_materials', {}), machines: read('slicer_machines', {}), sheets: read('slicer_sheets', []), thick: read('slicer_thick', {}) })
export const keep = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v))

export const matOf = (k: string, m: Mine): Material => MATERIALS[k] ?? m.materials[k] ?? MATERIALS.cardboard
export const baseOf = (k: string, m: Mine) => m.materials[k]?.base ?? k                       // a material of yours cuts as the one it was made from
export const machineOf = (k: string, m: Mine): Machine | undefined => MACHINES[k] ?? m.machines[k]
export function machineKind(k: string, m: Mine): 'printer' | 'router' | 'hand' | 'plasma' | 'knife' | 'laser' {
  const b = MACHINES[k] ? k : m.machines[k]?.base ?? '', x = MACHINES[b]
  if (!x) return 'laser'
  return x.cuts.some(c => MATERIALS[c]?.family === 'print') ? 'printer' : x.tool > 0 ? 'router' : b === 'hand' ? 'hand' : b === 'plasma' ? 'plasma' : x.kerf === 0 ? 'knife' : 'laser'
}
// a knife, plasma or by hand count as a laser here, as they did on the original page
export const kindOfMachine = (k: string, m: Mine): Exclude<Kind, 'mix'> => ({ printer: 'printer', router: 'router' } as const)[machineKind(k, m) as 'printer'] ?? 'laser'
export const kindOf = (s: S, m: Mine, standoff: boolean): Kind => (s.printed ? 'printer' : standoff && s.connect === 'standoff' ? 'mix' : kindOfMachine(s.machine, m))
export const density = (s: S, m: Mine): number => s.density?.[s.material] ?? matOf(s.material, m).density
export const family = (s: S, m: Mine) => matOf(s.material, m).family || 'paper'
export function thicknesses(k: string, m: Mine): [number, string?][] {
  const seen = new Map<number, [number, string?]>()
  for (const e of [...(matOf(k, m).t ?? []), ...(m.thick[k] ?? []).map(t => [t] as [number])]) if (!seen.has(e[0])) seen.set(e[0], e)
  return [...seen.values()].sort((a, b) => a[0] - b[0])
}
export const sheets = (s: S, m: Mine): Sheet[] =>
  [...(SHEETS[family(s, m)] ?? []), ...(machineOf(s.machine, m)?.beds ?? []), ...m.sheets.filter(x => !x[2] || x[2] === family(s, m))]
export const sameSheet = (a?: number[], b?: number[]) => !!a && !!b && Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01
export const machinesOfKind = (k: string, m: Mine) => [...Object.keys(MACHINES), ...Object.keys(m.machines)].filter(x => kindOfMachine(x, m) === kindOfMachine(k, m))
export const materials = (s: S, m: Mine) => [...new Set([...Object.keys(MATERIALS), ...Object.keys(m.materials), s.material])]

// a page that has never chosen: cardboard, cut by a machine that cuts it
export function settle(s: S, m: Mine) {
  s.material ||= 'cardboard'
  if (!machineOf(s.machine, m)?.cuts.includes(baseOf(s.material, m))) s.machine = matOf(s.material, m).machine
}
// a bit cuts its own width round each part: twice the bit leaves room for both paths and a holding tab
const gapForBit = (s: S) => { if (s.tool_d > 0) s.gap = Math.max(s.gap ?? 0, 2 * s.tool_d) }
export function applyMachine(k: string, s: S, m: Mine, gapDefault: number) {
  const x = machineOf(k, m); if (!x) return
  if (s.tool_d > 0 && s.gap === 2 * s.tool_d) s.gap = gapDefault   // the gap a bit set goes with the bit
  Object.assign(s, { machine: k, kerf: x.kerf, slot_offset: x.slot, relief: x.relief, tool_d: x.tool })
  gapForBit(s)
  if (x.beds.length === 1) s.sheet = [...x.beds[0][1]]   // a machine by name has one bed, and that is the sheet
}
// a material picked: a stock thickness of it, a machine that cuts it, a sheet it comes in; a printed one is the job itself
export function pickMaterial(n: string, s: S, m: Mine, gapDefault: number) {
  const x = matOf(n, m); s.material = n
  const ts = thicknesses(n, m)
  if (ts.length && !ts.some(t => Math.abs(t[0] - s.thickness) < 1e-6)) s.thickness = ts[Math.floor(ts.length / 2)][0]
  if (!machineOf(s.machine, m)?.cuts.includes(baseOf(n, m))) applyMachine(x.machine, s, m, gapDefault)
  const sh = sheets(s, m)
  if (sh.length && !sh.some(([, z]) => sameSheet(z, s.sheet))) s.sheet = [...sh[0][1]]
  s.printed = x.family === 'print'
}
const FITS = { laser: 'card', router: 'plywood', printer: 'PETG' }
export function pickMachine(k: string, s: S, m: Mine, gapDefault: number) {
  const x = machineOf(k, m); if (!x) return
  applyMachine(k, s, m, gapDefault)
  const n = [s.material, FITS[kindOfMachine(k, m)], x.cuts[0]].find(c => x.cuts.includes(baseOf(c, m)))
  if (n && n !== s.material) pickMaterial(n, s, m, gapDefault)
  s.printed = family(s, m) === 'print'
}
// What you make with: the machine changes only when its kind must, back to the one this kind had on this visit (with
// its material, thickness and sheet), else the kind's own; laser + 3D printer is a laser or router job on printed standoffs
export type Last = Record<string, S>
export function setKind(k: Kind, s: S, m: Mine, last: Last, gapDefault: number, standoff: boolean, connectDefault: unknown) {
  const from = kindOfMachine(s.machine, m), g = k === 'mix' ? (from === 'router' ? 'router' : 'laser') : k
  if (from !== g) {
    last[from] = { machine: s.machine, material: s.material, thickness: s.thickness, sheet: [...(s.sheet ?? [])] }
    const back = machineOf(last[g]?.machine, m) ? last[g] : null
    if (back) Object.assign(s, structuredClone(back))
    pickMachine(back?.machine ?? { laser: 'co2', router: 'router', printer: 'fdm' }[g], s, m, gapDefault)
  }
  if (standoff) {
    if (k === 'mix') { if (s.connect !== 'standoff') last.connect = { v: s.connect }; s.connect = 'standoff' }
    else if (s.connect === 'standoff') s.connect = last.connect?.v ?? connectDefault
  }
  s.printed = g === 'printer'
}
// what differs in `s` from `was`: the settings to set
export const changed = (s: S, was: S) => Object.fromEntries(Object.entries(s).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(was[k])))
