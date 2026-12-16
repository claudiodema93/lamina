// What's new (the original page's js/news.js). CHANGELOG.md is the one copy: the server serves it as changelog.md
// beside the page and the published build copies it there, and its first `## x.y.z` heading is the version. The
// dialog opens itself once when that version is not the one this browser last saw (the same key the original page
// kept), with every version since; a browser that has never seen Lamina is not shown it: for them none of it is new.
export type Version = { v: string; body: string }
const SEEN = 'slicer_seen_version'
const MDESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }
// a picture is written from the repo root (web/static/news/…) so GitHub shows it too; the page sits where web/ does not.
// A link may be http(s) or a path only
const url = (u: string) => /^[a-z][\w+.-]*:/i.test(u) && !/^https?:/i.test(u) ? '#' : u.replace(/^web\//, '')
const img = (alt: string, src: string) => `<img src="${url(src)}" alt="${alt}" title="${alt}" loading="lazy">`
const a = (body: string, href: string) => `<a href="${url(href)}" target="_blank" rel="noopener">${body}</a>`
// the notes as HTML, every character of them escaped first: a Windows checkout serves CRLF, so line ends are made one
export const md2html = (s: string) => s.replace(/\r\n?/g, '\n').replace(/[&<>"]/g, c => MDESC[c])
  .replace(/\[!\[([^\]]*)\]\(([^)\s]+)\)\]\(([^)\s]+)\)/g, (_, t, src, href) => a(img(t, src), href))   // a clip: its poster, linked to the mp4
  .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, t, src) => img(t, src))
  .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, href) => a(t, href))
  .replace(/^### +(.+)$/gm, '\n<h4>$1</h4>\n')
  .replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(?<!\*)\*([^*]+)\*/g, '<i>$1</i>')
  .split(/\n{2,}/).map(b => {
    b = b.trim(); if (!b) return ''
    if (b.startsWith('<h4>')) return b
    if (b.startsWith('- ')) return '<ul>' + b.split(/\n(?=- )/).map(li => `<li>${li.replace(/^- /, '').replace(/\s*\n\s+/g, ' ')}</li>`).join('') + '</ul>'
    return `<p>${b.replace(/\s*\n\s*/g, ' ')}</p>`
  }).join('')
export const versions = (txt: string): Version[] => txt.split(/^## +/m).slice(1).map(p => ({ v: p.slice(0, p.indexOf('\n')).trim(), body: p.slice(p.indexOf('\n') + 1) }))

let got: Promise<Version[]> | null = null
export const news = () => got ??= fetch('changelog.md', { cache: 'no-cache' }).then(r => r.ok ? r.text() : '').then(versions).catch(() => { got = null; return [] })

// how many of the newest versions to show at start-up (0: none), and the newest marked seen
export async function unseen(): Promise<number> {
  const vs = await news(); if (!vs.length) return 0
  let seen: string | null = null
  try { seen = localStorage.getItem(SEEN); seen = seen && JSON.parse(seen); localStorage.setItem(SEEN, JSON.stringify(vs[0].v)) } catch { /* a refused store: shown again next time */ }
  if (!seen) return 0
  // every version since the one this browser last saw, not only the newest: a fix a day later must not hide its release
  const i = vs.findIndex(s => s.v === seen)
  return i === 0 ? 0 : i < 0 ? vs.length : i
}
