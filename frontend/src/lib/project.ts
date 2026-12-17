// A project file (.lamina.json), the one the original page saved (web/static/js/project.js) and every export zip carries:
// { version, name, rev, mode, unit, state, memo, example | model {name, b64} | missing_model }. `state` holds every
// setting by name, `memo` each technique's settings as they were left when another was picked.
import { sizeAxes } from './size.ts'

export type Values = Record<string, unknown>
export type ProjectFile = {
  version: number; name: string; rev: string; mode: string; unit: string; state: Values; memo: Record<string, Values>
  example?: string; model?: { name: string; b64: string }; missing_model?: string
}
type Param = { name: string; default?: unknown }

export const nameOf = (p: Partial<ProjectFile>) => String(p.name || p.state?.project || p.model?.name || p.example || 'model')
export const revOf = (p: Partial<ProjectFile>) => String(p.rev || '1.0')
export const fileName = (name: string, rev: string) => `${name.replace(/[\\/:*?"<>|]+/g, '_') || 'model'}_v${rev}.lamina.json`

// minor: the lowest a.n with n > b that is not taken; major: the lowest m.0 with m > a that is not taken
export function nextFree(taken: string[], cur: string, major: boolean) {
  const [a, b] = String(cur).split('.').map(x => +x || 0), has = new Set(taken)
  let n = major ? a + 1 : b + 1
  while (has.has(major ? `${n}.0` : `${a}.${n}`)) n++
  return major ? `${n}.0` : `${a}.${n}`
}

export const toB64 = async (f: Blob) => {
  const u8 = new Uint8Array(await f.arrayBuffer()); let bin = ''
  for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode(...u8.subarray(i, i + 0x8000))
  return btoa(bin)
}
export const fromB64 = (b64: string, name: string) => {
  const bin = atob(b64), u8 = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i)
  return new File([u8], name)
}

// The settings as the page holds them (only what differs from the defaults), from a file's `state`: every one of the
// technique's settings that is not at its default, and any name the technique does not know (an older name the
// server still reads: cloth, label_inside, simplify). Its name and revision are the project's, not settings.
export function valuesOf(state: Values, params: Param[], version: number, upAxis?: string): Values {
  const out: Values = {}, known = new Map(params.map(p => [p.name, p]))
  for (const [k, v] of Object.entries(state)) {
    if (k === 'project' || k === 'rev') continue
    const p = known.get(k)
    if (!p || JSON.stringify(v) !== JSON.stringify(p.default)) out[k] = v
  }
  const size = out.size as number[] | undefined
  if (version < 4 && size?.some(Boolean)) {   // before 0.3.2 a size ran along the view's axes, from then along the model's
    const m = sizeAxes(String(state.up_axis ?? upAxis ?? 'z'), (state.rotate as number[]) ?? [0, 0, 0]), s = [0, 0, 0]
    for (let j = 0; j < 3; j++) if (size[j]) s[m[j]] = size[j]
    out.size = s
  }
  return out
}

// every setting by name, for the file: the defaults with the changes over them, so another version reads it whole
export const stateOf = (values: Values, params: Param[], name: string, rev: string): Values =>
  ({ ...Object.fromEntries(params.map(p => [p.name, p.default])), ...values, project: name, rev })
