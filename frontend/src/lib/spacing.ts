// The spacing curve (a `curve` parameter): control points [t, s], t 0…1 along the way, s the distance between neighbouring
// slices (mm, or degrees round the axis for radial, where the curve closes on itself). As js/spacing.js in the original page.
export type Curve = number[][]

// monotone cubic (Fritsch–Carlson) through the points, periodic for radial: the same curve the planner draws (core/spacing.py)
export function spline(pts: Curve, periodic = false): (t: number) => number {
  const n = pts.length, x = pts.map(p => p[0]), y = pts.map(p => p[1])
  if (n < 2) return () => (n ? y[0] : 0)
  if (periodic) y[n - 1] = y[0]
  const h: number[] = [], d: number[] = []
  for (let i = 0; i < n - 1; i++) { h.push(x[i + 1] - x[i]); d.push(h[i] > 1e-12 ? (y[i + 1] - y[i]) / h[i] : 0) }
  const m = new Array<number>(n).fill(0)
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2
  if (periodic) m[0] = m[n - 1] = d[n - 2] * d[0] <= 0 ? 0 : (d[n - 2] + d[0]) / 2
  else { m[0] = d[0]; m[n - 1] = d[n - 2] }
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b
    if (s > 9) { const q = 3 / Math.sqrt(s); m[i] = q * a * d[i]; m[i + 1] = q * b * d[i] }
  }
  return t => {
    t = Math.min(x[n - 1], Math.max(x[0], t))
    let i = 0; while (i < n - 2 && t > x[i + 1]) i++
    if (h[i] <= 1e-12) return y[i]
    const u = (t - x[i]) / h[i], u2 = u * u, u3 = u2 * u
    return (2 * u3 - 3 * u2 + 1) * y[i] + (u3 - 2 * u2 + u) * h[i] * m[i] + (-2 * u3 + 3 * u2) * y[i + 1] + (u3 - u2) * h[i] * m[i + 1]
  }
}

// the shapes a curve can start from, `at(f)` = the spacing at f of the way from the least to the most
export const SHAPES = {
  even: (at: (f: number) => number) => [[0, at(.5)], [.5, at(.5)], [1, at(.5)]],
  ends: (at: (f: number) => number) => [[0, at(.1)], [.5, at(.8)], [1, at(.1)]],
  mid: (at: (f: number) => number) => [[0, at(.8)], [.5, at(.1)], [1, at(.8)]],
  start: (at: (f: number) => number) => [[0, at(.1)], [1, at(.8)]],
}
export type Shape = keyof typeof SHAPES

// a point in the widest stretch, on the curve; its index
export function addPoint(pts: Curve, periodic: boolean): [Curve, number] {
  let b = 0
  for (let k = 1; k < pts.length - 1; k++) if (pts[k + 1][0] - pts[k][0] > pts[b + 1][0] - pts[b][0]) b = k
  const t = (pts[b][0] + pts[b + 1][0]) / 2, out = pts.map(p => [...p])
  out.splice(b + 1, 0, [+t.toFixed(4), +spline(pts, periodic)(t).toFixed(3)])
  return [out, b + 1]
}
export const smooth = (pts: Curve): Curve =>
  pts.map(([t, v], k) => [t, k && k < pts.length - 1 ? +((pts[k - 1][1] + 2 * v + pts[k + 1][1]) / 4).toFixed(3) : v])
// the fan closes on itself: the last spacing is the first
export const closed = (pts: Curve, periodic: boolean): Curve =>
  periodic && pts.length > 1 ? pts.map((p, k) => (k === pts.length - 1 ? [p[0], pts[0][1]] : p)) : pts

type Spread = { param: string; positions: number[]; length: number }
// The widths of the slices a curve spread, in its order: the group of slices as many as the curve's positions (the
// n-th curve of that many takes the n-th such group).
// shortcut: matched by count, so a slice dropped by the checks means no widths; the planner could send them with the positions
export function widths(spread: Spread[], slices: { group: string; extents?: number[] }[], param: string): number[] | null {
  const sp = spread.find(s => s.param === param); if (!sp) return null
  const by: Record<string, typeof slices> = {}
  for (const s of slices) (by[s.group] ??= []).push(s)
  const n = sp.positions.length, fit = Object.values(by).filter(a => a.length === n), k = spread.filter(s => s.positions.length === n).indexOf(sp)
  const a = fit[Math.min(k, fit.length - 1)]
  return a && n > 1 && a.every(s => s.extents) ? a.map(s => Math.max(...s.extents!)) : null
}
// "follow the model": small gaps where the model's width changes fast between neighbouring slices, large where it
// does not, at 7 places. Read off the slices on screen: a finer first slicing gives a finer proposal.
export function follow(at: (f: number) => number, sp: Spread, w: number[]): Curve | null {
  if (w.length < 4) return null
  const q = sp.positions, r = w.slice(1).map((x, i) => Math.abs(x - w[i]) / Math.max(1e-6, q[i + 1] - q[i]))
  const t = r.map((_, i) => (q[i] + q[i + 1]) / 2 / sp.length), mx = Math.max(...r, 1e-9)
  return [0, 1, 2, 3, 4, 5, 6].map(k => {
    const u = k / 6, near = r.filter((_, i) => Math.abs(t[i] - u) <= 1 / 6)   // the mean over a sixth of the way either side
    return [+u.toFixed(4), at(0.85 - 0.75 * (near.length ? near.reduce((a, b) => a + b) / near.length : 0) / mx)]
  })
}
