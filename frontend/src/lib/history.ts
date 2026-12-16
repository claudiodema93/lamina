// Undo and redo: the states the page sliced, in order. A state is recorded when it is sliced (half a second after the
// last change), so a slider dragged is one step; going back or forward is not recorded again, as it equals `now`.
export type History<S> = { past: S[]; now: S | null; future: S[] }
export const LIMIT = 100   // steps kept

const same = <S,>(a: S | null, b: S) => JSON.stringify(a) === JSON.stringify(b)
export const empty = <S,>(): History<S> => ({ past: [], now: null, future: [] })

export function record<S>(h: History<S>, s: S): History<S> {
  if (same(h.now, s)) return h
  return { past: h.now === null ? h.past : [...h.past, h.now].slice(-LIMIT), now: s, future: [] }
}
export function undo<S>(h: History<S>): History<S> {
  if (!h.past.length || h.now === null) return h
  return { past: h.past.slice(0, -1), now: h.past[h.past.length - 1], future: [h.now, ...h.future] }
}
export function redo<S>(h: History<S>): History<S> {
  if (!h.future.length || h.now === null) return h
  return { past: [...h.past, h.now], now: h.future[0], future: h.future.slice(1) }
}
