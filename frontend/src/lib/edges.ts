import type { Edge, EdgeKind, Pt } from './plan.ts'

// What edges are, without three.js: the sheets in the page's own chunk read them too.
// Okabe-Ito colours, and the line's style says the same (thin, dashed, thick, hatched)
export const EDGE = { fold: '#c9cad0', seam: '#E69F00', chosen: '#56B4E9', hover: '#F0E442' }

// A seam is kept by its two ends, either way round.
export const sameEnds = (l: Pt[], e: Edge) => {
  const near = (p: number[], q: number[]) => Math.max(...p.map((v, i) => Math.abs(v - q[i]))) < 0.05
  return (near(l[0], e[2]) && near(l[1], e[3])) || (near(l[0], e[3]) && near(l[1], e[2]))
}
// What an edge is now: the user's seams are what the form holds, so one just put shows at once, before the re-slice.
export const edgeKind = (e: Edge, seams: Pt[][]): EdgeKind =>
  seams.some(l => sameEnds(l, e)) ? 'chosen' : e[1] === 'chosen' ? 'seam' : e[1]
