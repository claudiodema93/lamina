import { Box, MapPin, MousePointer2, RotateCcw, Scissors, Trash2, Triangle, X } from 'lucide-react'
import { memo, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useUnit } from '@/lib/unit-context'
import { inU, niceStep, toMM, UNIT } from '@/lib/units'
import type { Param } from '@/api/client'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Kbd } from '@/components/ui/kbd'
import { Slider } from '@/components/ui/slider'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ViewBar } from '@/components/ViewBar'
import { LightPanel } from '@/components/LightPanel'
import type { Lamp } from '@/lib/light'
import { EDGE, LOOK, Viewer3D, type Edits, type Look, type Tool } from '@/components/Viewer3D'
import { sentence, ui } from '@/i18n'
import { handles, moveHandle, moveLine, pointAt } from '@/lib/points'
import { edgeKind, faceTriangles, sliceCentre, synthetic, toFile, type Plan, type Pt, type Slice } from '@/lib/plan'
import type { Said } from '@/lib/say'

type Values = Record<string, unknown>
type Props = {
  plan: Plan | null; model?: string; showModel: boolean
  mode: string; params: Param[]; values: Values; set: (changes: Values) => void
  messages: Record<string, Said>
  selected: string | null; onSelect: (label: string | null) => void   // the page's: a message selects its part too
  lamp: Lamp; setLamp: (l: Lamp) => void; name: string               // the project's lights (LightPanel), and its name for a picture
}

const typing = (e: KeyboardEvent) => e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable=true]')

// The 3D view and what acts on it: the tools at its left, and the panel of the selected part or of the tool in hand
// at its right. Its own chunk, with three.js: the page shows before it arrives.
function Editor({ plan, model, showModel, mode, params, values, set, messages, selected, onSelect: setSelected, lamp, setLamp, name }: Props) {
  const [lighting, setLighting] = useState(false)   // the Light panel open
  const [lightSel, setLightSel] = useState(0)        // the light it has picked: the 3D view gives it arrows to drag
  const { t } = useTranslation()
  const [tool, setTool] = useState<Tool>('select')
  const [faces, setFaces] = useState<Set<number>>(new Set())
  const folded = !!plan?.edges3d && !plan.partial
  const slice = plan?.slices.find(s => s.label === selected)

  // a new plan numbers its faces again; a part that is gone is not selected; a tool without its data puts itself away
  // how the parts are looked at (ViewBar); orthographic and one colour stay between visits, under the original page's keys
  const [look, setLook] = useState<Look>(() => ({ ...LOOK, ortho: stored('slicer_ortho'), one: stored('slicer_onecolour') }))
  useEffect(() => { localStorage.setItem('slicer_ortho', JSON.stringify(look.ortho)); localStorage.setItem('slicer_onecolour', JSON.stringify(look.one)) }, [look.ortho, look.one])
  const [moved, setMoved] = useState<Edits['moved']>(null)   // a part being slid, until the plan cut with it arrives
  useEffect(() => { setFaces(new Set()); setMoved(null) }, [plan])
  useEffect(() => { if (plan && !plan.partial && selected && !plan.slices.some(s => s.label === selected)) setSelected(null) }, [plan, selected])
  const pointable = mode === 'stacked' || mode === 'curve' || mode === 'radial'   // the techniques a click can put a point on (lib/points.ts)
  useEffect(() => {
    if (plan && !plan.partial && ((tool === 'points' && !pointable) || ((tool === 'seams' || tool === 'faces') && !plan.edges3d))) setTool('select')
  }, [plan, tool, pointable])

  const choose = useCallback((next: Tool) => { setTool(next); setSelected(null) }, [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'Escape') { setSelected(null); setTool('select') }
      else if (e.key === 'v') choose('select')
      else if (folded && e.key === 's') choose('seams')
      else if (folded && e.key === 'f') choose('faces')
      else if (pointable && e.key === 'a') choose('points')
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [folded, pointable, choose])

  const seams = (values.seams as Pt[][] | undefined) ?? []
  const removed = (values.removed as Pt[][] | undefined) ?? []
  const value = useCallback((k: string) => (k in values ? values[k] : params.find(p => p.name === k)?.default), [values, params])
  const edits: Edits = useMemo(() => ({
    selected, onSelect: setSelected,
    seams, onSeams: s => set({ seams: s }),
    faces, onFaces: setFaces,
    removed, onRestore: i => set({ removed: removed.filter((_, j) => j !== i) }),
    moved,
    handles: tool === 'points' && plan && !plan.partial ? handles(plan, mode, value) : [],
    onHandle: (id, P) => { if (plan) set(moveHandle(plan, mode, value, id, P)) },
    onLine: (name, i, by) => { if (plan) set(moveLine(plan, mode, value, name, i, by)) },
    onPoint: (P, label, shift) => {
      const changes = plan && pointAt(plan, mode, value, P, label, shift)
      if (changes) set(changes)
    },
  }), [selected, seams, faces, removed, set, moved, plan, mode, value, tool])

  const tools: [Tool, ReactNode, string][] = [['select', <MousePointer2 />, 'V'], ['points', <MapPin />, 'A'], ['seams', <Scissors />, 'S'], ['faces', <Triangle />, 'F']]
  const usable = (id: Tool) => id === 'select' || (id === 'points' ? pointable : folded)
  return (
    <div className="relative size-full">
      <Viewer3D plan={plan} model={model} showModel={showModel} tool={tool} edits={edits} look={look} lamp={lamp}
        moveLight={tool === 'select' && lighting && lamp.light ? { pick: lightSel, setLamp } : undefined} />
      {/* the tools, at the view's left: the one in hand is pressed */}
      <ToggleGroup type="single" orientation="vertical" variant="outline" value={tool} onValueChange={v => v && choose(v as Tool)}
        className="absolute top-3 left-3 flex-col bg-card/90 shadow-md" aria-label={t('view3d')} data-tour="tools">
        {tools.map(([id, icon, key]) => (
          <Tooltip key={id}>
            <TooltipTrigger asChild>
              <ToggleGroupItem value={id} aria-label={t(`tool.${id}`)} disabled={!usable(id)} className="size-9">{icon}</ToggleGroupItem>
            </TooltipTrigger>
            <TooltipContent side="right">
              {t(`tool.${id}`)} <Kbd>{key}</Kbd>{!usable(id) && <span className="block text-xs opacity-80">{t(id === 'points' ? 'tool.pointsOnly' : 'tool.foldedOnly')}</span>}
            </TooltipContent>
          </Tooltip>
        ))}
      </ToggleGroup>
      {tool !== 'select' && <p className="pointer-events-none absolute bottom-3 left-3 rounded bg-card/90 px-2 py-1 text-xs text-muted-foreground">{t('esc')}</p>}
      {tool === 'select' && plan && !plan.partial && (
        <div className="absolute bottom-3 left-1/2 w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2"><ViewBar plan={plan} look={look} setLook={setLook} lit={!!lamp.light}
          onLit={on => { setLamp({ ...lamp, light: on }); setLighting(on) }} onLighting={() => setLighting(v => !v)} /></div>
      )}
      <div className="absolute top-3 right-3 bottom-16 flex w-80 flex-col justify-start gap-3 overflow-y-auto pointer-events-none *:pointer-events-auto">
        {tool === 'select' && lighting && lamp.light && plan && !plan.partial && (
          <LightPanel plan={plan} lamp={lamp} setLamp={setLamp} onClose={() => setLighting(false)} name={name} sel={lightSel} setSel={setLightSel} />
        )}
        {tool === 'select' && slice && plan && (
          <Inspector key={slice.label} slice={slice} plan={plan} mode={mode} params={params} values={values} set={set}
            messages={messages} onClose={() => setSelected(null)} onMove={setMoved} />
        )}
        {tool === 'points' && plan && (
          <Panel title={t('tool.points')} icon={<MapPin />} onClose={() => choose('select')} closeLabel={t('close')}>
            <p className="text-xs text-muted-foreground">{t(mode === 'radial' ? 'pointsHelp.radial' : mode === 'curve' ? 'pointsHelp.curve' : values.placement === 'lines' ? 'pointsHelp.lines' : 'pointsHelp.dowels')}</p>
            {(mode === 'radial' || mode === 'curve') && <p className="text-xs text-muted-foreground">{t('pointsHelp.drag')}</p>}
          </Panel>
        )}
        {tool === 'seams' && plan && <SeamPanel plan={plan} seams={seams} onClear={() => set({ seams: [] })} onDone={() => choose('select')} />}
        {tool === 'faces' && plan && (
          <FacePanel plan={plan} values={values} set={set} faces={faces} setFaces={setFaces} onDone={() => choose('select')} />
        )}
      </div>
    </div>
  )
}

export function Panel({ title, icon, children, onClose, closeLabel }: { title: ReactNode; icon: ReactNode; children: ReactNode; onClose: () => void; closeLabel: string }) {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-lg border bg-card/95 p-3 shadow-lg" aria-label={typeof title === 'string' ? title : undefined}>
      <header className="flex items-center gap-2">
        <span className="text-muted-foreground [&_svg]:size-4" aria-hidden>{icon}</span>
        <h2 className="flex-1 font-semibold">{title}</h2>
        <Button variant="ghost" size="icon" className="size-7" aria-label={closeLabel} onClick={onClose}><X /></Button>
      </header>
      {children}
    </section>
  )
}

// A number of the selected part, as a slider and a box: the slider shows while it moves, and the part is cut again
// when it is let go (or the box is left), not at every step.
export function PartValue(mm: {
  label: string; unit: string; value: number; min: number; max: number; step: number; onCommit: (v: number) => void
  onPreview?: (v: number) => void   // while it slides: the value, in mm or degrees
}) {
  // a length is given in mm and shown, slid and typed in the unit on show
  const u = useUnit(), len = mm.unit === 'mm' && u !== 'mm'
  const { label, unit, value, min, max, step, onCommit, onPreview } = len
    ? { ...mm, unit: u, value: inU(mm.value, u), min: inU(mm.min, u), max: inU(mm.max, u), step: niceStep(mm.step * UNIT[u]), onCommit: (v: number) => mm.onCommit(toMM(v, u)), onPreview: mm.onPreview && ((v: number) => mm.onPreview!(toMM(v, u))) }
    : mm
  const [now, setNow] = useState(value)
  useEffect(() => setNow(value), [value])
  const id = `part_${label}`
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm first-letter:uppercase">{label} <span className="text-muted-foreground">({unit})</span></label>
      <div className="flex items-center gap-3">
        <Slider min={min} max={max} step={step} value={[now]} onValueChange={([v]) => { setNow(v); onPreview?.(v) }} onValueCommit={([v]) => onCommit(v)} aria-label={label} />
        <Input id={id} type="number" className="h-8 w-20" step={step} value={now}
          onChange={e => { setNow(+e.target.value); onPreview?.(+e.target.value) }} onBlur={() => now !== value && onCommit(now)}
          onKeyDown={e => { if (e.key === 'Enter') onCommit(now) }} />
      </div>
    </div>
  )
}

// The selected part and the values of its own: where it sits (offset, tilt, roll), how thick it is and, for the
// techniques that have them, its wall and cut shift. Stored by its label in the settings of the same name.
function Inspector({ slice, plan, mode, params, values, set, messages, onClose, onMove }: {
  slice: Slice; plan: Plan; mode: string; params: Param[]; values: Values; set: (c: Values) => void
  messages: Record<string, Said>; onClose: () => void; onMove: (m: Edits['moved']) => void
}) {
  const { t } = useTranslation()
  const own = (k: string) => (values[k] as Record<string, number> | undefined) ?? {}
  const value = (k: string) => (values[k] ?? params.find(p => p.name === k)?.default) as number
  const has = (k: string) => params.some(p => p.name === k)
  const label = (k: string) => {
    const scope = params.find(p => p.name === k && ui(`${mode}.${k}.label`)) ? mode : 'common'
    return ui(`${scope}.${k}.label`, k.replace(/_/g, ' '))
  }
  const L = slice.label, ext = Math.max(...plan.bbox), bound = slice.group === 'B', made = synthetic(slice.group)
  const walled = has('wall') && (!!values.ring_slices || !has('ring_slices'))
  const edit = (k: string, v: number, neutral = 0) => {
    const map = { ...own(k) }
    if (Math.abs(v - neutral) > 1e-9) map[L] = +v.toPrecision(12); else delete map[L]
    const changes: Values = { [k]: map }
    if (k === 'tilt' || k === 'roll') {                  // a turned part turns about its own middle, which only the page knows
      const tilt = k === 'tilt' ? v : own('tilt')[L] ?? 0, roll = k === 'roll' ? v : own('roll')[L] ?? 0
      const pivot = { ...own('pivot') } as Record<string, unknown>
      if (tilt || roll) pivot[L] = sliceCentre(slice); else delete pivot[L]
      changes.pivot = pivot
    }
    set(changes)
  }
  // the part moves in the view as it slides; the server cuts it again when the slider is let go
  const move = (k: 'offset' | 'tilt' | 'roll') => (v: number) =>
    onMove({ label: L, k, by: v - (own(k)[L] ?? 0), pivot: (own('pivot')[L] as unknown as Pt | undefined) ?? sliceCentre(slice) })
  const reset = () => {
    const changes: Values = {}
    for (const k of ['offset', 'tilt', 'roll', 'thick', 'wall', 'cut_shift', 'pivot']) {
      if (L in own(k)) { const m = { ...own(k) }; delete m[L]; changes[k] = m }
    }
    set(changes)
  }
  const said = (x: string) => sentence(x, messages[x])
  return (
    <Panel title={<>{t('part')} <span className="font-mono">{L}</span></>} icon={<Box />} onClose={onClose} closeLabel={t('close')}>
      {slice.note && <p className="text-xs text-muted-foreground">{slice.note}</p>}
      {[...slice.errors.map(x => ['err', x]), ...slice.warnings.map(x => ['warn', x])].map(([k, x]) => (
        <p key={x} className={k === 'err' ? 'text-xs text-destructive' : 'text-xs text-warning'}>{said(x)}</p>
      ))}
      <PartValue label={label('offset')} unit="mm" value={own('offset')[L] ?? 0} min={-ext / 2} max={ext / 2} step={0.5} onCommit={v => edit('offset', v)} onPreview={move('offset')} />
      <PartValue label={label('tilt')} unit="°" value={own('tilt')[L] ?? 0} min={-60} max={60} step={1} onCommit={v => edit('tilt', v)} onPreview={move('tilt')} />
      <PartValue label={label('roll')} unit="°" value={own('roll')[L] ?? 0} min={-60} max={60} step={1} onCommit={v => edit('roll', v)} onPreview={move('roll')} />
      {!bound && <PartValue label={label('thick')} unit="mm" value={own('thick')[L] ?? value('thickness')} min={0.1} max={20} step={0.1}
        onCommit={v => edit('thick', v, value('thickness'))} />}
      {walled && !bound && !made && <PartValue label={label('wall')} unit="mm" value={own('wall')[L] ?? value('ring_wall')} min={0.5} max={100} step={0.5}
        onCommit={v => edit('wall', v, value('ring_wall'))} />}
      {has('cut_shift') && !bound && !made && <PartValue label={label('cut_shift')} unit="mm" value={own('cut_shift')[L] ?? 0} min={-100} max={100} step={0.5}
        onCommit={v => edit('cut_shift', v)} />}
      <p className="text-xs text-muted-foreground">{t('partHelp')}</p>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={reset}><RotateCcw aria-hidden /> {t('reset')}</Button>
        {!made && (
          <Button variant="outline" size="sm" className="text-destructive"
            onClick={() => { set({ skip: [...((values.skip as string[]) ?? []), L] }); onClose() }}>
            <Trash2 aria-hidden /> {t('deletePart')}
          </Button>
        )}
      </div>
    </Panel>
  )
}

function Legend({ color, kind }: { color: string; kind: 'fold' | 'seam' | 'chosen' }) {
  const { t } = useTranslation()
  const line = { fold: { w: 1, dash: '' }, seam: { w: 2.5, dash: '6 4' }, chosen: { w: 5, dash: '' } }[kind]
  return (
    <li className="flex items-center gap-2 text-xs">
      <svg width="34" height="10" aria-hidden><line x1="2" y1="5" x2="32" y2="5" stroke={color} strokeWidth={line.w} strokeDasharray={line.dash} strokeLinecap="round" /></svg>
      {t(`edge.${kind}`)}
    </li>
  )
}

function SeamPanel({ plan, seams, onClear, onDone }: { plan: Plan; seams: Pt[][]; onClear: () => void; onDone: () => void }) {
  const { t } = useTranslation()
  const n = (k: string) => (plan.edges3d ?? []).filter(e => edgeKind(e, seams) === k).length
  return (
    <Panel title={t('seamsTitle')} icon={<Scissors />} onClose={onDone} closeLabel={t('done')}>
      <p className="text-xs text-muted-foreground">{t('seamsHelp')}</p>
      <ul className="grid gap-1">
        {(['fold', 'seam', 'chosen'] as const).map(k => (
          <div key={k} className="flex items-center justify-between"><Legend color={EDGE[k]} kind={k} /><Badge variant="secondary">{n(k)}</Badge></div>
        ))}
      </ul>
      <Button variant="outline" size="sm" disabled={!seams.length} onClick={onClear}>{t('clearSeams')}</Button>
    </Panel>
  )
}

// Faces taken off the surface (a mask from a head) or merged into one flat face. A removed or merged face is kept by
// its place, in the model file's coordinates, so it stays when the faces are made again.
function FacePanel({ plan, values, set, faces, setFaces, onDone }: {
  plan: Plan; values: Values; set: (c: Values) => void; faces: Set<number>; setFaces: (f: Set<number>) => void; onDone: () => void
}) {
  const { t } = useTranslation()
  const F = plan.faces3d!
  const tris = useMemo(() => faceTriangles(plan), [plan])
  const seams = (values.seams as Pt[][] | undefined) ?? []
  const removed = (values.removed as Pt[][] | undefined) ?? []
  const merged = (values.merged as Pt[][][] | undefined) ?? []
  const under = new Set([...faces].map(i => F.merged?.[i] ?? -1).filter(g => g >= 0))   // the merged groups the selection touches
  const inFile = () => toFile(plan, [...faces].map(i => tris[i]))
  // the faces across an edge of the selection: one ring, or (`all`) on until nothing is added; never across a seam of yours
  const grow = (all: boolean) => {
    const walls = new Set((plan.edges3d ?? []).filter(e => edgeKind(e, seams) === 'chosen').map(e => e[0]))
    const nb: [number, number][][] = F.f.map(() => [])
    F.adj.forEach(([a, b], k) => { nb[a].push([b, k]); nb[b].push([a, k]) })
    const sel = new Set(faces)
    let edge = [...sel]
    do {
      const next: number[] = []
      for (const i of edge) for (const [j, k] of nb[i]) if (!walls.has(k) && !sel.has(j)) { sel.add(j); next.push(j) }
      edge = next
    } while (all && edge.length)
    setFaces(sel)
  }
  // a seam of yours on an edge of a face that goes has done its work: it goes with the face
  const remove = () => {
    const dead = (plan.edges3d ?? []).filter(e => edgeKind(e, seams) === 'chosen' && F.adj[e[0]]?.some(i => faces.has(i)))
    set({ removed: [...removed, ...inFile()], seams: seams.filter(l => !dead.some(e => edgeKind(e, [l]) === 'chosen')) })
    setFaces(new Set())
  }
  const merge = () => { set({ merged: [...merged.filter((_, g) => !under.has(g)), inFile()] }); setFaces(new Set()) }
  const unmerge = () => set({ merged: merged.filter((_, g) => !under.has(g)) })
  const off = F.removed ?? removed.length, made = merged.length - (merged.length ? F.unmade ?? 0 : 0)
  return (
    <Panel title={t('facesTitle')} icon={<Triangle />} onClose={onDone} closeLabel={t('done')}>
      <p className="text-xs text-muted-foreground">{t('facesHelp')}</p>
      <p className="text-sm font-medium" aria-live="polite">{t('nFaces', { count: faces.size })}</p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" size="sm" disabled={!faces.size} onClick={() => grow(false)}>{t('grow')}</Button>
        <Button variant="outline" size="sm" disabled={!faces.size} onClick={() => grow(true)}>{t('connected')}</Button>
        <Button variant="outline" size="sm" disabled={faces.size < 2} onClick={merge}>{t('merge')}</Button>
        <Button variant="outline" size="sm" disabled={!under.size} onClick={unmerge}>{t('unmerge')}</Button>
        <Button variant="destructive" size="sm" disabled={!faces.size} onClick={remove}>{t('remove')}</Button>
        <Button variant="ghost" size="sm" disabled={!faces.size} onClick={() => setFaces(new Set())}>{t('clearSelection')}</Button>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <Badge variant="secondary">{t('nRemoved', { count: off })}</Badge>
        <Badge variant="secondary">{t('nMerged', { count: made })}</Badge>
        <Button variant="link" size="sm" className="ml-auto h-auto p-0" disabled={!removed.length} onClick={() => set({ removed: [] })}>{t('putBack')}</Button>
      </div>
    </Panel>
  )
}

// the page re-renders as a slice progresses and as dialogs open: the 3D view only when what it shows changes
export default memo(Editor)

const stored = (key: string) => { try { return JSON.parse(localStorage.getItem(key) ?? 'false') === true } catch { return false } }
