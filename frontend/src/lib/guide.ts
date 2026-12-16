// The printable assembly guide (the original page's js/guide.js): one card per build step, a 3D picture of the model
// as built so far from one fixed camera, the part that goes in now framed and numbered. Drawn by a renderer of its
// own, off screen, from the plan: the 3D view is not touched. Opened in a new tab as one self-contained HTML file.
import * as THREE from 'three'
import type { TFunction } from 'i18next'
import { COLORS, pieceGeometry } from '@/components/Viewer3D'
import type { Plan, Slice } from '@/lib/plan'

const W = 600, H = 304, PER_PAGE = 6, PALE = 0xd2d2d2, BLUE = '#0072B2'   // Okabe-Ito blue; W:H is the shape of the card's picture

// what the guide reads of the plan beyond what the 3D view does
type Mark = [number, number, string]
type GPiece = Slice['pieces'][number] & { marks?: Mark[]; kerfed?: [number, number][][][] }
type GSlice = Omit<Slice, 'pieces'> & { pieces: GPiece[]; engages?: string[] }
export type GuidePlan = Omit<Plan, 'slices'> & { slices: GSlice[]; codes?: Record<string, string>; params: Record<string, unknown> }
type Shot = { img: string; box: [number, number, number, number]; slice: string; piece: string }

const esc = (s: unknown) => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)

// Step k shows parts 1..k, earlier ones pale with edge lines, the new one in its family's colour. `box` is the new
// part's frame in picture pixels
function pictures(plan: GuidePlan): Shot[] {
  const P: { mesh: THREE.Mesh; slice: string; piece: string; color: number }[] = []
  const scene = new THREE.Scene()
  for (const s of plan.slices) {
    if (s.group === 'B') continue                                   // a lobe plane: outside the build order
    for (const pc of s.pieces) {
      const g = pieceGeometry(s as Slice, pc); if (!g) continue
      const color = COLORS[s.group] ?? 0xaaaaaa
      const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.05 }))
      mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 25), new THREE.LineBasicMaterial({ color: 0x444444 })))
      scene.add(mesh); P.push({ mesh, slice: s.label, piece: pc.label, color })
    }
  }
  if (!P.length) return []
  scene.background = new THREE.Color(0xffffff)
  scene.add(new THREE.HemisphereLight(0xffffff, 0x334455, 1.1))
  const sun = new THREE.DirectionalLight(0xffffff, 1.2); sun.position.set(1, -1, 2); scene.add(sun)
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
  // where parts built before hide the new one, it shows through them as blue stripes in screen pixels (a pattern, not
  // only a colour): drawn again only where something is nearer (GreaterDepth); the offset keeps its own faces clean
  const xray = new THREE.Mesh(undefined, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthFunc: THREE.GreaterDepth,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
    vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: 'void main(){gl_FragColor=vec4(0.0,0.447,0.698,mod(gl_FragCoord.x+gl_FragCoord.y,8.0)<3.0?0.9:0.25);}' }))
  try {
    renderer.setPixelRatio(1); renderer.setSize(W, H, false)
    // the 3D view's own starting direction, the whole model filling the frame, the same for every card
    const all = new THREE.Box3().setFromObject(scene), c = all.getCenter(new THREE.Vector3()), size = all.getSize(new THREE.Vector3()).length() || 1
    const cam = new THREE.PerspectiveCamera(40, W / H, size / 200, size * 20); cam.up.set(0, 0, 1)
    cam.position.copy(c).add(new THREE.Vector3(300, -400, 250).normalize().multiplyScalar(size * 1.6)); cam.lookAt(c); cam.updateMatrixWorld()
    const corners = (b: THREE.Box3) => [b.min.x, b.max.x].flatMap(x => [b.min.y, b.max.y].flatMap(y => [b.min.z, b.max.z].map(z => new THREE.Vector3(x, y, z).project(cam))))
    // the parts' own boxes, not the whole model's: an oblique box's far corners reach well past the model
    const boxes = P.map(p => new THREE.Box3().setFromObject(p.mesh))
    cam.zoom = 0.92 / Math.max(...boxes.flatMap(b => corners(b).flatMap(v => [Math.abs(v.x), Math.abs(v.y)]))); cam.updateProjectionMatrix()
    const frames = P.map(p => {
      const q = corners(boxes[P.indexOf(p)]), xs = q.map(v => (v.x + 1) / 2 * W), ys = q.map(v => (1 - v.y) / 2 * H)
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as Shot['box']
    })
    return P.map((p, k) => {
      xray.geometry = p.mesh.geometry; p.mesh.add(xray)
      P.forEach((m, j) => {
        m.mesh.visible = j <= k; (m.mesh.material as THREE.MeshStandardMaterial).color.setHex(j === k ? m.color : PALE)
        m.mesh.children[0].visible = j !== k
      })
      renderer.render(scene, cam)
      xray.removeFromParent()
      return { img: renderer.domElement.toDataURL('image/jpeg', 0.82), box: frames[k], slice: p.slice, piece: p.piece }
    })
  } finally {
    (xray.material as THREE.Material).dispose()
    scene.traverse(o => { if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) { if (o !== xray) o.geometry.dispose(); (o.material as THREE.Material).dispose() } })
    renderer.dispose(); renderer.forceContextLoss()
  }
}

// the step's cut outline from the kerfed rings (holes show: even-odd), 88 px square, and its size
function outline(kerfed: [number, number][][][], S = 88) {
  const pts = kerfed.flat(2), xs = pts.map(q => q[0]), ys = pts.map(q => q[1]); if (!pts.length) return { svg: '', w: 0, h: 0 }
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), k = (S - 8) / Math.max(x1 - x0, y1 - y0, 1e-6), ox = (S - (x1 - x0) * k) / 2, oy = (S - (y1 - y0) * k) / 2
  const d = kerfed.flatMap(g => g.map(r => 'M' + r.map(([x, y]) => `${((x - x0) * k + ox).toFixed(1)},${((y1 - y) * k + oy).toFixed(1)}`).join('L') + 'Z')).join(' ')
  return { svg: `<svg viewBox="0 0 ${S} ${S}" width="${S}" height="${S}"><rect x=".5" y=".5" width="${S - 1}" height="${S - 1}" fill="none" stroke="#bbb"/><path d="${d}" fill="#e3e3e3" fill-rule="evenodd" stroke="#111" stroke-width="1.4"/></svg>`, w: x1 - x0, h: y1 - y0 }
}

// what the picture adds to the 3D shot: a dashed frame round the new part and a numbered arrow to it (never colour alone)
function marks(k: number, [x0, y0, x1, y1]: Shot['box']) {
  const cx = Math.max(24, Math.min(W - 24, x0 - 38)), cy = Math.max(24, Math.min(H - 24, y0 - 38)), tx = Math.max(x0, Math.min(x1, cx)), ty = Math.max(y0, Math.min(y1, cy)),
    d = Math.hypot(tx - cx, ty - cy) || 1, ux = (tx - cx) / d, uy = (ty - cy) / d, bx = tx - ux * 16, by = ty - uy * 16
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><rect x="${(x0 - 4).toFixed(0)}" y="${(y0 - 4).toFixed(0)}" width="${(x1 - x0 + 8).toFixed(0)}" height="${(y1 - y0 + 8).toFixed(0)}" fill="none" stroke="${BLUE}" stroke-width="4" stroke-dasharray="14 8"/>`
    + `<line x1="${cx}" y1="${cy}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="${BLUE}" stroke-width="4"/><polygon points="${tx.toFixed(1)},${ty.toFixed(1)} ${(bx - uy * 9).toFixed(1)},${(by + ux * 9).toFixed(1)} ${(bx + uy * 9).toFixed(1)},${(by - ux * 9).toFixed(1)}" fill="${BLUE}"/>`
    + `<circle cx="${cx}" cy="${cy}" r="21" fill="#fff" stroke="${BLUE}" stroke-width="4"/><text x="${cx}" y="${cy + 8}" text-anchor="middle" font-size="${k > 99 ? 17 : 23}" font-weight="800" fill="#111">${k}</text></svg>`
}

const CSS = `@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;background:#888;font:12px/1.35 system-ui,Segoe UI,Arial,sans-serif;color:#111}
.bar{position:sticky;top:0;z-index:1;background:#222;color:#fff;padding:8px 16px;display:flex;gap:16px;align-items:center}.bar button,.bar a{font:inherit;color:#fff;background:#0072B2;border:0;border-radius:4px;padding:5px 12px;text-decoration:none;cursor:pointer}
.page{width:210mm;height:296mm;background:#fff;margin:12px auto;padding:28px;position:relative;overflow:hidden;break-after:page}
@media print{body{background:#fff}.bar{display:none}.page{margin:0}}
h1{font-size:22px;margin:0 0 2px}.sub{color:#333;font-size:13px;margin-bottom:8px}
.head{display:grid;grid-template-columns:1.15fr 1fr;gap:16px;height:156px;border-bottom:2px solid #111;padding-bottom:8px;margin-bottom:8px}
.facts{display:grid;grid-template-columns:auto 1fr;gap:1px 10px}.facts b{font-weight:600}
.how ol{margin:2px 0 4px 16px;padding:0}.leg{display:flex;flex-direction:column;gap:3px;font-size:11px}.leg span{display:inline-flex;gap:4px;align-items:center}
.grid{display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:285px;gap:8px}
.card{border:1.5px solid #111;border-radius:6px;overflow:hidden;display:flex;flex-direction:column;background:#fff}
.pic{height:185px;position:relative;border-bottom:1px solid #999}.pic svg,.pic img{position:absolute;inset:0;width:100%;height:100%}
.info{flex:1;display:grid;grid-template-columns:auto 1fr 92px;gap:8px;padding:6px 8px;align-items:start}
.num{font-weight:800;border:2.5px solid #111;border-radius:50%;width:54px;height:54px;display:flex;align-items:center;justify-content:center;font-size:24px}
.t{font-size:15px;font-weight:700;overflow-wrap:anywhere}.m{font-size:11.5px;color:#222}.m b{font-weight:600}.cap{font-size:9.5px;color:#444;text-align:center;line-height:1.2}
.foot{position:absolute;left:28px;right:28px;bottom:10px;font-size:9.5px;color:#444;border-top:1px solid #bbb;padding-top:3px;display:flex;justify-content:space-between}`

type Opts = { plan: GuidePlan; mode: string; tech: string; title: string; printed: boolean; slotMarks: boolean; len: (mm: number) => string; t: TFunction; lang: string }

// Everything on one card comes from the plan's piece, found by its own slice and piece labels, never by position
function stepsOf(shots: Shot[], { plan: P, mode, slotMarks, t }: Opts) {
  const stacked = mode === 'stacked', radial = mode === 'radial', codes = P.codes || {}
  const name = (l: string) => radial ? l.slice(l.indexOf('-') + 1) : l
  let below: string[] = [], now: string[] = [], at: string | null = null
  return shots.map((s, k) => {
    const sl = P.slices.find(x => x.label === s.slice)!, pc = sl.pieces.find(x => x.label === s.piece)!
    if (sl.label !== at) { below = now; now = []; at = sl.label }; now.push(pc.label)   // the layer before this one, for a stacked job
    const onto = stacked ? (below.length ? below.join(', ') : t('guide.firstLayer')) : [...new Set(sl.engages || [])].join(', ')
    // the slot marks the part carries, and the parts that mark the slots it goes into: on a grid or a band only the
    // first two and the last of a family are marked, so not every part it goes onto carries its mark
    const eng = [...new Set(slotMarks ? sl.engages || [] : [])]
    let own = (pc.marks || []).map(m => m[2]).filter(x => eng.some(e => name(e) === x))
    const tag = name(sl.label)
    // a radial half-slice carries no marks: the first card is told the marks the rings it goes through carry
    if (radial && !k && !own.length) own = (P.slices.find(x => x.label === eng[0])?.pieces[0].marks || []).map(m => m[2]).filter(x => /^\d+[ab]$/.test(x))
    const markedOn = eng.filter(e => P.slices.find(x => x.label === e)?.pieces.some(q => (q.marks || []).some(m => m[2] === tag)))
    return { k: k + 1, ...s, label: pc.label, code: codes[pc.label], start: !k && (radial || own.length > 0), radial, own,
      slot: markedOn.length ? tag : '', slotOn: markedOn.length < eng.length ? markedOn : null,
      sheet: (pc.place?.[0] ?? 0) + 1, thickness: sl.thickness, onto: onto || t('guide.nothing'),
      ...outline(pc.kerfed || (pc.facets[0]?.rings as unknown as [number, number][][][]) || []) }   // no kerfed: it was this one facet
  })
}
type Step = ReturnType<typeof stepsOf>[number]

function startHere(s: Step, t: TFunction) {
  if (s.radial) return s.own.length > 1 ? t(s.own.length > 2 ? 'guide.startRadialPast' : 'guide.startRadial', { first: s.own[0], past: s.own[1], last: s.own.at(-1) }) : ''
  const fams: Record<string, string[]> = {}; for (const x of s.own) (fams[x.split('-')[0]] ??= []).push(x)
  return t('guide.startGrid', { slots: Object.values(fams).map(f => f.join(', ')).join('; ') })
}
const slotNote = (s: Step, t: TFunction) => !s.slot ? '' : s.slotOn ? t('guide.slotSome', { on: s.slotOn.join(', '), slot: s.slot }) : t('guide.slotAll', { slot: s.slot })

function card(s: Step, o: Opts) {
  const { t, len } = o
  return `<div class="card"><div class="pic"><img src="${s.img}" alt="${esc(t('guide.stepAlt', { k: s.k, label: s.label }))}">${marks(s.k, s.box)}</div><div class="info"><div class="num">${s.k}</div>`
    + `<div><div class="t">${esc(s.code || s.label)}</div>${s.code ? `<div class="m"><b>${esc(t('guide.part'))}</b> ${esc(s.label)}</div>` : ''}`
    + `${s.start ? `<div class="m"><b>${esc(t('guide.startHere'))}</b>${esc(startHere(s, t))}</div>` : ''}`
    + `<div class="m"><b>${esc(t(o.printed ? 'guide.plate' : 'guide.sheet'))}</b> ${s.sheet} &nbsp;·&nbsp; ${esc(t('guide.thick', { len: len(s.thickness) }))}</div>`
    + `<div class="m"><b>${esc(t('guide.onto'))}</b> ${esc(s.onto)}${esc(slotNote(s, t))}</div></div>`
    + `<div>${s.svg}<div class="cap">${esc(t('guide.outline', { w: len(s.w), h: len(s.h) }))}</div></div></div></div>`
}

export function guideHtml(o: Opts) {
  const { plan: P, t, title, tech } = o
  const steps = stepsOf(pictures(P), o), n = steps.length, pages = Math.ceil(n / PER_PAGE)
  const sheets = t(o.printed ? 'guide.plates' : 'guide.sheets', { count: P.sheets })
  const sw = `<svg width="26" height="14"><rect x="1" y="1" width="24" height="12" fill="#d2d2d2" stroke="#111" stroke-width="1.5"/></svg>`
  const head = `<div class="head"><div><h1>${esc(t('guide.title', { name: title }))}</h1><div class="sub">${esc(tech)} · ${esc(t('guide.parts', { count: n }))} · ${esc(sheets)}</div>`
    + `<div class="facts"><b>${esc(t('guide.project'))}</b><span>${esc(title)}</span><b>${esc(t('guide.technique'))}</b><span>${esc(tech)}</span>`
    + `<b>${esc(t('guide.partsLabel'))}</b><span>${esc(t('guide.steps', { count: n }))}</span><b>${esc(t(o.printed ? 'guide.platesLabel' : 'guide.sheetsLabel'))}</b><span>${P.sheets}</span></div></div>`
    + `<div class="how"><b>${esc(t('guide.how'))}</b><ol><li>${esc(t('guide.how1', { count: n }))}</li><li>${esc(t('guide.how2'))}</li><li>${esc(t('guide.how3'))}</li>${P.params.hole_marks === 'tick' ? `<li>${esc(t('guide.how4'))}</li>` : ''}</ol>`
    + `<div class="leg"><span>${sw} ${esc(t('guide.legBuilt'))}</span><span><svg width="26" height="14"><rect x="1" y="1" width="24" height="12" fill="#b58f4e" stroke="${BLUE}" stroke-width="2.5" stroke-dasharray="5 2"/></svg> ${esc(t('guide.legNew'))}</span>`
    + `<span><svg width="26" height="14"><defs><pattern id="hid" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="5" fill="${BLUE}"/></pattern></defs><rect x="1" y="1" width="24" height="12" fill="#d2d2d2" stroke="#111" stroke-width="1.5"/><rect x="1" y="1" width="24" height="12" fill="url(#hid)"/></svg> ${esc(t('guide.legHidden'))}</span></div></div></div>`
  const body = Array.from({ length: pages }, (_, p) => `<div class="page">${p ? '' : head}<div class="grid">${steps.slice(p * PER_PAGE, (p + 1) * PER_PAGE).map(s => card(s, o)).join('')}</div>`
    + `<div class="foot"><span>${esc(t('guide.foot', { name: title }))}</span><span>${esc(t('guide.page', { p: p + 1, n: pages }))}</span></div></div>`).join('')
  return `<!doctype html><html lang="${esc(o.lang)}"><head><meta charset="utf-8"><title>${esc(t('guide.title', { name: title }))}</title><style>${CSS}</style></head><body>`
    + `<div class="bar"><button onclick="print()">${esc(t('guide.print'))}</button><a id="save" download="assembly-guide.html">${esc(t('guide.save'))}</a><span>${esc(t('guide.pages', { count: pages, steps: n }))}</span></div>${body}`
    + `<script>document.getElementById('save').href=location.href</script></body></html>`
}

// a tab opened at the click (a pop-up blocker allows nothing later), filled when the pictures are done
export async function openGuide(o: Opts) {
  const tab = window.open('', '_blank'); if (!tab) throw new Error(o.t('guide.blocked'))
  await new Promise(r => setTimeout(r, 30))   // the button's "building" shows before the pictures block the page
  try { tab.location.href = URL.createObjectURL(new Blob([guideHtml(o)], { type: 'text/html' })) }
  catch (e) { tab.close(); throw e }
}
