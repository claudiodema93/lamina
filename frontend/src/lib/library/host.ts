// What the library (library.ts, ported from the original page) asks of the page: the project as it stands, the model
// in hand, a picture of it, and how to open a project's text. The app sets it once (setHost); `ST.saved` is what this
// tab opened or last saved, mirrored in sessionStorage as the original page's state.js did.
import type { ProjectFile, Values } from '../project.ts'

export type Body = { mode: string; unit: string; state: Values; memo: Record<string, Values> }
export type Host = {
  name: () => string; setName: (n: string) => void; setRev: (r: string) => void
  body: () => Body                                   // the project without its model and picture: what "unsaved" compares
  projectObj: () => Promise<ProjectFile>             // the project as a file holds it, model and all
  openText: (text: string, label: string) => Promise<void>   // resolved once the page holds what it opened
  model: () => { up: boolean; f: File | null; job: string; example: string }
  preview: () => string                              // a small picture of the 3D view, '' when there is none
}
const none = () => { throw new Error('the library has no page yet') }
export const host: Host = { name: () => '', setName: none, setRev: none, body: none, projectObj: none, openText: none, model: () => ({ up: false, f: null, job: '', example: '' }), preview: () => '' }
export const setHost = (h: Host) => { Object.assign(host, h) }

const read = () => { try { return JSON.parse(sessionStorage.lamina_saved || 'null') } catch { return null } }
export const ST: { saved: unknown } = {
  _saved: read(),
  get saved() { return (this as { _saved: unknown })._saved },
  set saved(v) { (this as { _saved: unknown })._saved = v; try { sessionStorage.lamina_saved = JSON.stringify(v) } catch { /* a full or refused store: kept for this page only */ } },
} as never
