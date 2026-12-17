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

type Seen = Plan & { mid?: number[]; axes?: number[][]; curve_pts?: number[][]; curve3d?: number[][]; axes3d?: number[][][] }
const sub = (a: number[], b: number[]) => a.map((v, i) => v - b[i])
const add = (a: number[], b: number[], k = 1) => a.map((v, i) => v + k * b[i])
const len = (a: number[]) => Math.hypot(...a)
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: number[]) => { const l = len(a) || 1; return a.map(v => v / l) }
const rnd = (a: number[]) => a.map(r1)

// A branch out to P from the nearest point of the curve (a leg, an arm), its joint inside the body: moved across the
// curve's plane to P's own side, so a splayed leg has its joint in the leg, not in the air between the legs.
function branchTo(plan: Seen, plane: string, P: Pt): number[][] {
  const c = plan.curve3d!.reduce((a, q) => (len(sub(q, P)) < len(sub(a, P)) ? q : a)), [ui, vi] = PLANE_IDX[plane] ?? PLANE_IDX.xz
  const w = plan.axes![3 - ui - vi], v = sub(P, c), inP = add(v, w, -dot(v, w))
  return [rnd(add(P, len(inP) > len(v) / 2 ? inP : v, -0.65)), rnd(P)]
}

// The plane every axis shares, or null when they leave it free: on one line, the plane through it and P; on one plane,
// that plane; skew, or fewer than two ends, none. A new axis is put on it, so the spine through every axis survives.
function sharedPlane(ends: number[][], bbox: number[], P: number[]): [number[], number[]] | null {   // [normal, a point on it]
  if (ends.length < 2) return null
  const tol = Math.max(...bbox) * 0.01, c = ends.reduce((a, p) => add(a, p)).map(v => v / ends.length)
  let u: number[] = [], best = 0
  for (const p of ends) for (const q of ends) { const d = sub(q, p); if (len(d) > best) { best = len(d); u = unit(d) } }
  if (best < tol) return null
  const across = (p: number[]) => { const d = sub(p, c); return add(d, u, -dot(d, u)) }
  let w: number[] = [], wbest = 0
  for (const p of ends) { const d = across(p); if (len(d) > wbest) { wbest = len(d); w = d } }
  if (wbest < tol) { const d = across(P); return len(d) < tol ? null : [unit(cross(u, d)), c] }
  const n = unit(cross(u, w))
  return ends.some(p => Math.abs(dot(sub(p, c), n)) > tol) ? null : [n, c]
}

// A new radial axis through P, parallel to the nearest one and as long (a dumbbell: one fan per ball; then move it to
// the ball's centre in the form). Each axis owns the part of the model nearest to it.
function parallelAxis(plan: Seen, now: number[][][], P: Pt): number[][][] {
  const h = (plan.bbox[2] || 100) / 2, list = now.length ? now : plan.axes3d?.length ? plan.axes3d : [[[0, 0, -h], [0, 0, h]]]
  const near = list.reduce((a, l) => (toSegment(P, l[0], l[1]) < toSegment(P, a[0], a[1]) ? l : a))
  const d = sub(near[1], near[0]), L = len(d), u = unit(d)
  const sp = sharedPlane((plan.axes3d ?? []).flat(), plan.bbox, P)
  const Q = sp ? add(P, sp[0], -dot(sub(P, sp[1]), sp[0])) : P
  return [...list.map(l => l.map(q => rnd(q))), [rnd(add(Q, u, -L / 2)), rnd(add(Q, u, L / 2))]]
}

export function pointAt(plan: Seen, mode: string, value: (name: string) => unknown, P: Pt, slice: string, shift = false): Values | null {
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
  if (mode === 'curve' && shift && plan.curve3d?.length && plan.axes) {   // a branch out to the click: a leg, an arm
    return { branches: [...((value('branches') as number[][][]) ?? []), branchTo(plan, String(value('plane') ?? 'xz'), P)] }
  }
  if (mode === 'radial') return { axes: parallelAxis(plan, (value('axes') as number[][][]) ?? [], P) }
  if (mode === 'curve' && plan.axes && plan.mid) {
    const near = Math.max(...plan.bbox) * 0.04, branches = (value('branches') as number[][][]) ?? []
    const b = branches.findIndex(([s0, e0]) => toSegment(P, s0, e0) < near)   // a click on a branch takes it away
    if (b >= 0) return dropLine(plan, value, 'branches', b)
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

// ---- handles: the points the points tool lets you drag in the 3D view (a radial axis's ends, the curve's points, a
// branch's ends), each with where it is now; `moveHandle` says what a drop at P sets.
export type Handle = { id: string; at: Pt; kind: 'axis' | 'curve' | 'branch' }
const lines = (plan: Seen, value: (n: string) => unknown, name: string) =>
  (((value(name) as number[][][])?.length ? value(name) : plan.axes3d) ?? []) as number[][][]
const curveNow = (plan: Seen, value: (n: string) => unknown) =>
  ((value('curve') as number[][])?.length ? (value('curve') as number[][]) : plan.curve_pts ?? []).map(x => [x[0], x[1]])
function frame(value: (n: string) => unknown) {   // the curve plane's two directions, and the one across it
  const [ui, vi] = PLANE_IDX[String(value('plane') ?? 'xz')] ?? PLANE_IDX.xz
  return { ui, vi, w: 3 - ui - vi }
}

export function handles(plan: Seen, mode: string, value: (n: string) => unknown): Handle[] {
  if (mode === 'radial') return lines(plan, value, 'axes').flatMap((l, i) => l.map((q, e) => ({ id: `axes:${i}:${e}`, at: q as Pt, kind: 'axis' as const })))
  if (mode !== 'curve' || !plan.axes || !plan.mid) return []
  const { ui, vi, w } = frame(value), pts = curveNow(plan, value), across = plan.curve_pts ?? []
  const at = ([u, v]: number[], k: number) => {   // off the plane by as much as the plan put it, when it is the same curve
    const c = across.length === pts.length ? across[k][2] ?? 0 : 0
    return add(add(add(plan.mid!, plan.axes![ui], u), plan.axes![vi], v), plan.axes![w], c) as Pt
  }
  return [
    ...pts.map((q, k) => ({ id: `curve:${k}`, at: at(q, k), kind: 'curve' as const })),
    ...lines(plan, value, 'branches').flatMap((l, i) => l.map((q, e) => ({ id: `branches:${i}:${e}`, at: q as Pt, kind: 'branch' as const }))),
  ]
}

export function moveHandle(plan: Seen, mode: string, value: (n: string) => unknown, id: string, P: Pt): Values {
  const [name, a, b] = id.split(':'), i = +a, e = +b
  if (name === 'curve') {
    const { ui, vi } = frame(value), Q = sub(P, plan.mid!), list = curveNow(plan, value)
    list[i] = [r1(dot(Q, plan.axes![ui])), r1(dot(Q, plan.axes![vi]))]
    return { curve: list.sort((x, y) => x[0] - y[0]) }   // it runs along the plane's first axis
  }
  const list = lines(plan, value, name).map(l => l.map(q => rnd(q)))
  let to: number[] = P
  if (mode === 'radial') {   // on the plane the other axes share, so the spine through every axis survives the drag
    const sp = sharedPlane(list.filter((_, k) => k !== i).flat().concat([list[i][1 - e]]), plan.bbox, P)
    if (sp) to = add(P, sp[0], -dot(sub(P, sp[1]), sp[0]))
  }
  list[i][e] = rnd(to)
  return { [name]: list }
}

// A whole axis or branch moved by `by` (mm), both ends: a radial one onto the plane the other axes share, so the spine
// through every axis survives the drag.
export function moveLine(plan: Seen, mode: string, value: (n: string) => unknown, name: string, i: number, by: number[]): Values {
  const list = lines(plan, value, name).map(l => l.map(q => rnd(q)))
  const sp = mode === 'radial' ? sharedPlane(list.filter((_, k) => k !== i).flat(), plan.bbox, add(list[i][0], by)) : null
  list[i] = list[i].map(q => { const P = add(q, by); return rnd(sp ? add(P, sp[0], -dot(sub(P, sp[1]), sp[0])) : P) })
  return { [name]: list }
}

// Line i (a radial axis or a curve branch) taken away with the per-part edits made for its parts: a later line's parts
// move down a number (R3-2 → R2-2, J-4 → J-3, B-2-4 → B-2-3) and their edits go with them; its own are dropped.
const PER_PART = ['offset', 'tilt', 'roll', 'thick', 'wall', 'cut_shift', 'pivot', 'grow']
export function dropLine(plan: Seen, value: (n: string) => unknown, name: string, i: number): Values {
  const n = i + 1, re = (x: number) => (x > n ? x - 1 : x)
  const rename = (l: string): string | null => {
    let m = l.match(/^(J-|[RK])(\d+)(-.*)?$/)
    if (m) return +m[2] === n ? null : m[1] + re(+m[2]) + (m[3] ?? '')
    m = l.match(/^B-(\d+)-(\d+)$/)
    if (m) return +m[1] === n || +m[2] === n ? null : `B-${re(+m[1])}-${re(+m[2])}`
    return l
  }
  const out: Values = { [name]: lines(plan, value, name).filter((_, k) => k !== i) }
  for (const k of PER_PART) {
    const v = value(k) as Record<string, unknown> | undefined
    if (v && Object.keys(v).length) out[k] = Object.fromEntries(Object.entries(v).flatMap(([l, x]) => { const r = rename(l); return r ? [[r, x]] : [] }))
  }
  const skip = value('skip') as string[] | undefined
  if (skip?.length) out.skip = skip.flatMap(l => { const r = rename(l); return r ? [r] : [] })
  return out
}
