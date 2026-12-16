import * as THREE from 'three'

// What the page reads of a built plan (lamina/core/plan.py). Lengths are mm, in the plan's frame: the model file's
// coordinates through `frame`.
export type Pt = [number, number, number]
export type Ring = [number, number][]
// hinge: [parent facet, point x, y, z, axis x, y, z, angle] — how a folded panel unfolds (lamina/core/modes/folded.py)
export type Facet = { M: number[][]; rings: Ring[][]; t?: number; hinge?: number[] | null }
export type Piece = { label: string; facets: Facet[] }
// the changes that fix a message, one click each: `set` is merged into the settings (App applyFix)
export type Fix = { error: string; options: { title: string; set: Record<string, unknown>; note?: string }[] }
export type Slice = {
  label: string; group: string; M: number[][]; thickness: number; note?: string
  errors: string[]; warnings: string[]; pieces: Piece[]; fixes?: Fix[]
}
// an edge of a folded model: its number, what the unfolder made it, its two ends and the way out of the surface
export type EdgeKind = 'fold' | 'seam' | 'chosen'
export type Edge = [number, EdgeKind, Pt, Pt, Pt]
// the faces of a folded model: corners, triangles (three corners each), the two faces across each edge (by the edge's
// number), the merged group each face is in (-1: none), how many removed and how many merges could not be made
export type Faces = { v: Pt[]; f: [number, number, number][]; adj: [number, number][]; merged?: number[]; removed?: number; unmade?: number }
export type Plan = {
  mode: string; bbox: number[]; slices: Slice[]; frame?: number[][]; clip?: [Pt, Pt]
  edges3d?: Edge[]; faces3d?: Faces; partial?: boolean
  counts: { parts: number; errors: number; warnings: number }; sheets: number
  errors: string[]; warnings: string[]; notes: string[]
  fixes?: Fix[]
  dropped?: { label: string; errors: string[] }[]   // parts left out of the sheets, and why
}

export const matrix = (M: number[][]) => new THREE.Matrix4().set(...(M.flat() as Parameters<THREE.Matrix4['set']>))
export const vec = (p: number[]) => new THREE.Vector3(p[0], p[1], p[2])
const round = (v: THREE.Vector3) => v.toArray().map(x => +x.toFixed(4)) as Pt

// Parts made by the technique itself (a peg, a joint plane, a lobe boundary): no wall, no cut shift, never deleted.
export const synthetic = (group: string) => 'JPB'.includes(group)

// A slice's own middle, on its plane: the centroid of the outlines it is cut to (shoelace, in each facet's own 2D), so
// a half-slice or a crescent turns about its material and not about the empty middle of its box. What the server
// turns a tilted or rolled part about (`pivot`): it cannot know, the plane it cuts on crosses the whole model.
export function sliceCentre(s: Slice): Pt {
  const n = vec([s.M[0][2], s.M[1][2], s.M[2][2]]), o = vec([s.M[0][3], s.M[1][3], s.M[2][3]])
  let A = 0, cx = 0, cy = 0, M0: number[][] | null = null
  for (const pc of s.pieces) for (const f of pc.facets) {
    const r = f.rings[0]?.[0]
    if (!r || r.length < 3) continue
    M0 ??= f.M
    for (let i = 0; i < r.length; i++) {
      const [x0, y0] = r[i], [x1, y1] = r[(i + 1) % r.length], w = x0 * y1 - x1 * y0
      A += w; cx += (x0 + x1) * w; cy += (y0 + y1) * w
    }
  }
  const C = M0 && Math.abs(A) > 1e-9 ? new THREE.Vector3(cx / (3 * A), cy / (3 * A), 0).applyMatrix4(matrix(M0)) : o.clone()
  return round(C.addScaledVector(n, -C.clone().sub(o).dot(n)))   // onto the plane
}

// A seam is kept by its two ends, either way round.
export const sameEnds = (l: Pt[], e: Edge) => {
  const near = (p: number[], q: number[]) => Math.max(...p.map((v, i) => Math.abs(v - q[i]))) < 0.05
  return (near(l[0], e[2]) && near(l[1], e[3])) || (near(l[0], e[3]) && near(l[1], e[2]))
}
// What an edge is now: the user's seams are what the form holds, so one just put shows at once, before the re-slice.
export const edgeKind = (e: Edge, seams: Pt[][]): EdgeKind =>
  seams.some(l => sameEnds(l, e)) ? 'chosen' : e[1] === 'chosen' ? 'seam' : e[1]

// Faces in the model file's coordinates (what `removed` and `merged` hold), and back.
export const toFile = (plan: Plan, tris: THREE.Triangle[]) => {
  const back = matrix(plan.frame!).invert()
  return tris.map(t => [t.a, t.b, t.c].map(p => round(p.clone().applyMatrix4(back))))
}
export const fromFile = (plan: Plan, tris: Pt[][]) => {
  const M = matrix(plan.frame!)
  return tris.map(t => new THREE.Triangle(...(t.map(p => vec(p).applyMatrix4(M)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3])))
}

// The faces of a folded plan as triangles, in the plan's frame (index = the face's number in faces3d).
export const faceTriangles = (plan: Plan) => {
  const F = plan.faces3d
  if (!F) return []
  const v = F.v.map(vec)
  return F.f.map(f => new THREE.Triangle(v[f[0]], v[f[1]], v[f[2]]))
}
