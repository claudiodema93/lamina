import type { Plan, Pt } from './plan.ts'

// What a click with the points tool (Alt+click) does to the settings, as the original page did (js/edit3d.js
// togglePoint): a dowel where the click is, in its layer's plane (stacked), or a straight dowel through the whole stack
// (stacked, placement "lines"), or a control point of the curve the ribs follow (curve). A click near one already there
// takes it away. Null: this technique has nothing to put there.
type Values = Record<string, unknown>
const PLANE_IDX: Record<string, [number, number]> = { xz: [0, 2], yz: [1, 2], xy: [0, 1] }
const r1 = (v: number) => +v.toFixed(1)
const dot = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0)

// the point P (plan frame) in the 4×4 M's own frame
function local(M: number[][], P: Pt): number[] {
  const o = [M[0][3], M[1][3], M[2][3]], d = P.map((v, i) => v - o[i])
  return [0, 1, 2].map(c => dot(d, [M[0][c], M[1][c], M[2][c]]) / dot([M[0][c], M[1][c], M[2][c]], [M[0][c], M[1][c], M[2][c]]))
}
// distance from P to the segment a–b
function toSegment(P: number[], a: number[], b: number[]) {
  const ab = b.map((v, i) => v - a[i]), t = Math.max(0, Math.min(1, dot(P.map((v, i) => v - a[i]), ab) / (dot(ab, ab) || 1)))
  return Math.hypot(...P.map((v, i) => v - (a[i] + t * ab[i])))
}

export function pointAt(plan: Plan & { mid?: number[]; axes?: number[][]; curve_pts?: number[][] }, mode: string,
  value: (name: string) => unknown, P: Pt, slice: string): Values | null {
  const d = (value('dowel_d') as number) || 6
  if (mode === 'stacked' && value('placement') === 'lines') {
    const list = (value('lines') as Pt[][]) ?? [], i = list.findIndex(([a, b]) => toSegment(P, a, b) < d)
    if (i >= 0) return { lines: list.filter((_, k) => k !== i) }
    const a = 'xyz'.indexOf(String(value('axis') ?? 'z')), h = (plan.bbox[a] || 100) / 2, p = P.map(r1)
    return { lines: [...list, [-h, h].map(z => p.map((v, j) => (j === a ? r1(z) : v)))] }
  }
  if (mode === 'stacked') {
    const s = plan.slices.find(x => x.label === slice); if (!s) return null
    const [x, y] = local(s.M, P), pt = [r1(x), r1(y)], list = (value('dowels') as number[][]) ?? []
    const i = list.findIndex(([u, v]) => Math.hypot(u - pt[0], v - pt[1]) < d)
    if (i >= 0) return { dowels: list.filter((_, k) => k !== i) }
    return { dowels: [...list, pt], placement: 'aligned', ...(value('connect') === 'none' ? { connect: 'tab' } : {}) }   // a dowel needs connectors on
  }
  if (mode === 'curve' && plan.axes && plan.mid) {
    const idx = PLANE_IDX[String(value('plane') ?? 'xz')] ?? PLANE_IDX.xz, Q = P.map((v, i) => v - plan.mid![i])
    const pt = idx.map(i => r1(dot(Q, plan.axes![i])))
    const now = (value('curve') as number[][])?.length ? (value('curve') as number[][]) : plan.curve_pts ?? []
    const list = now.map(x => [x[0], x[1]]), i = list.findIndex(([u, v]) => Math.hypot(u - pt[0], v - pt[1]) < Math.max(...plan.bbox) * 0.04)
    if (i >= 0) { if (list.length <= 2) return null; list.splice(i, 1) }                  // a curve keeps two points
    else { list.push(pt); list.sort((a, b) => a[0] - b[0]) }                              // it runs along the plane's first axis
    return { curve: list }
  }
  return null
}
