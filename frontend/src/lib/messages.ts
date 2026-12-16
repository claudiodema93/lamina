import type { Fix, Plan } from './plan.ts'

export const ORDER = ['errors', 'warnings', 'notes'] as const
export type Kind = typeof ORDER[number]
// a change on offer: one set per part it fixes, so a message said by many parts is fixed in all of them at once
export type Option = { title: string; note?: string; sets: Record<string, unknown>[] }
// One message, or every part that says the same one: its parts (named ones select theirs) and the changes that fix it
export type Entry = { kind: Kind; text: string; parts: { label: string; pick: boolean }[]; options: Option[] }

// Every message of a plan, in the order the original page lists them: the plan's own, the parts left out, each part's.
export function entries(plan: Plan): Entry[] {
  const out: Entry[] = []
  const add = (kind: Kind, texts: string[], fixes: Fix[] | undefined, label?: string, pick = false) => {
    for (const text of texts) out.push({ kind, text, parts: label ? [{ label, pick }] : [], options: (fixes?.find(f => f.error === text)?.options ?? []).map(o => ({ title: o.title, note: o.note, sets: [o.set] })) })
  }
  add('errors', plan.errors, plan.fixes)
  for (const s of plan.dropped ?? []) add('errors', s.errors, undefined, s.label)
  for (const s of plan.slices) { add('errors', s.errors, s.fixes, s.label, true); add('warnings', s.warnings, s.fixes, s.label, true) }
  add('warnings', plan.warnings, plan.fixes)
  add('notes', plan.notes, plan.fixes)
  const rank = (k: Kind) => ORDER.indexOf(k)
  return out.sort((a, b) => rank(a.kind) - rank(b.kind))   // errors first; stable, so each kind keeps its order
}

// the same text said by several parts, as one entry: its parts together, each change offered once
export function grouped(list: Entry[]): Entry[] {
  const by = new Map<string, Entry>()
  for (const e of list) {
    const g = by.get(e.kind + e.text)
    if (!g) { by.set(e.kind + e.text, { ...e, parts: [...e.parts], options: e.options.map(o => ({ ...o, sets: [...o.sets] })) }); continue }
    g.parts.push(...e.parts)
    for (const o of e.options) {
      const same = g.options.find(x => x.title === o.title)
      if (!same) g.options.push({ ...o, sets: [...o.sets] })
      else for (const s of o.sets) if (!same.sets.some(x => JSON.stringify(x) === JSON.stringify(s))) same.sets.push(s)
    }
  }
  return [...by.values()]
}
