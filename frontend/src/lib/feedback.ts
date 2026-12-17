// "Report a problem", "share your machine", "share your material", "show what you made" (the original page's
// static/feedback.js). It hosts nothing and posts nowhere: the report is gathered here and handed to the way out the
// reporter prefers — an email, or the GitHub issue form — both opened prefilled, both sent by them. A machine or a
// material goes the same two ways and is added to the built-in list by hand: the numbers are read, never run.
export const ISSUE = 'https://github.com/claudiodema93/lamina/issues/new'
export const MAIL = 'lamina.3d.app@gmail.com'   // the project's own address: a report never depends on holding an account
export const LINKS = { discord: 'https://discord.gg/N66bCQxmt3', reddit: 'https://www.reddit.com/r/Lamina3D', github: 'https://github.com/claudiodema93/lamina' }

export type Kind = 'bug' | 'machine' | 'material' | 'made'
// the issue template each one lands in, with its field ids
export const KIND: Record<Kind, { template: string; field?: string; kind?: string; subject: string }> = {
  bug: { template: 'bug_report.yml', field: 'report', subject: 'Lamina report: ' },
  machine: { template: 'preset.yml', field: 'settings', kind: 'Machine', subject: 'Lamina machine: ' },
  material: { template: 'preset.yml', field: 'settings', kind: 'Material', subject: 'Lamina material: ' },
  made: { template: 'made.yml', subject: 'Made with Lamina: ' },
}
export type Report = { what: string; page: string; agent: string; technique?: string; summary?: string; file?: File }

// the same record either way, as plain text
export const asText = (r: Report) => [r.what, '', `technique: ${r.technique || '—'}`, `page: ${r.page}`, `browser: ${r.agent}`, '', r.summary || ''].join('\n')
const cut = (v: unknown, n: number) => String(v ?? '').slice(0, n)
// long mailto bodies are cut by some clients (~2000 characters as sent, escapes included): the text is trimmed to fit,
// by code point (half an emoji will not encode); the attached project file has it all
const fit = (s: string, n: number) => { while (encodeURIComponent(s).length > n) s = [...s].slice(0, -40).join(''); return s }
export const mailto = (kind: Kind, r: Report, attach = '') =>
  `mailto:${MAIL}?subject=${encodeURIComponent(KIND[kind].subject + cut(r.what.split(/\r?\n/)[0], 80))}`
  + `&body=${encodeURIComponent(fit(asText(r), 1550) + (attach ? `\n\n(${attach})` : ''))}`
// GitHub prefills an issue form by field id and refuses a URL over roughly 8 kB, so this is trimmed as encoded:
// an accented letter takes six characters there
export function issueUrl(kind: Kind, r: Report) {
  const k = KIND[kind], q = new URLSearchParams({ template: k.template, what: fit(cut(r.what, 3000), 2000) })
  if (r.technique) q.set('technique', r.technique)
  if (r.summary && k.field) q.set(k.field, fit(cut(r.summary, 2500), 4500))
  if (k.kind) q.set('kind', k.kind)                              // the template's dropdown, prefilled by option text
  if (kind === 'bug') q.set('repro', r.file ? `The attached project file (${r.file.name}) carries the model and every setting.` : '')
  q.set('version', cut(r.agent, 300))
  return ISSUE + '?' + q
}

// any part of the page asks for the dialog (the machine panel's share buttons): the app listens
const bus = new EventTarget()
export const askFeedback = (kind: Kind) => bus.dispatchEvent(new CustomEvent('ask', { detail: kind }))
export const onFeedback = (f: (k: Kind) => void) => {
  const h = (e: Event) => f((e as CustomEvent<Kind>).detail); bus.addEventListener('ask', h); return () => bus.removeEventListener('ask', h)
}
