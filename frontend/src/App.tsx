import { CircleAlert, CircleX, Download, Eye, EyeOff, Layers, MessageSquareText, Redo2, Undo2, X } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, CLIENT, detail, type Mode, type Preset, type SliceResult } from '@/api/client'
import { SettingsSidebar, type Source, type Values } from '@/components/SettingsSidebar'
import { MessagesDialog } from '@/components/MessagesDialog'
import { ModelDialog } from '@/components/ModelDialog'
import { KINDS } from '@/lib/kinds'
import { empty, record, redo, undo } from '@/lib/history'
import { entries } from '@/lib/messages'
import { UnitContext } from '@/lib/unit-context'
import { inUnit, unitOf } from '@/lib/units'
import { SheetViewer } from '@/components/SheetViewer'
import { SliceStatus, useStage } from '@/components/SliceStatus'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { Toggle } from '@/components/ui/toggle'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ThemeMenu } from '@/components/ThemeMenu'
import { HelpMenu } from '@/components/HelpMenu'
import { Tour } from '@/components/Tour'
import { FeedbackDialog, type Gather } from '@/components/FeedbackDialog'
import { type Kind as FeedbackKind, onFeedback } from '@/lib/feedback'
import { news } from '@/lib/news'
import { ExportSheet } from '@/components/ExportSheet'
import { density, machineOf, mine, type S, settle, thicknesses } from '@/lib/machine'
import { ProjectMenu } from '@/components/ProjectMenu'
import { LibraryDialog, useClash } from '@/components/LibraryDialog'
import * as lib from '@/lib/library/library'
import { setHost } from '@/lib/library/host'
import { preview } from '@/lib/preview'
import type { Lamp } from '@/lib/light'
import { fileName, fromB64, nameOf, nextFree, type ProjectFile, revOf, stateOf, toB64, valuesOf } from '@/lib/project'
import { LANGUAGES, sentence, setLanguage, ui, type Language } from '@/i18n'
import type { Plan, Pt } from '@/lib/plan'
import { cn } from '@/lib/utils'

// three.js is most of the page's weight: the 3D view and its tools come in their own file, after the page shows
const Editor = lazy(() => import('@/components/Editor'))

type Step = { mode: string; values: Values; lamp?: Lamp }   // what undo goes back to: the lights too, which never slice

export default function App() {
  const { t, i18n } = useTranslation()
  const [modes, setModes] = useState<Mode[]>([])
  const [examples, setExamples] = useState<string[]>([])
  const [presets, setPresets] = useState<Record<string, Preset>>({})
  const [modeName, setModeName] = useState('stacked')
  const [values, setValues] = useState<Values>({})     // the settings changed from their defaults
  const [source, setSource] = useState<Source | null>(null)   // none until the model dialog, open at the start, names one
  const [choosing, setChoosing] = useState(false)    // the model dialog: opened by the start when it has nothing to open
  const [project, setProject] = useState({ name: '', rev: '1.0' })   // the project in hand (ProjectMenu)
  const [version, setVersion] = useState(4)                          // the project file's layout, as the server writes it
  const [problem, setProblem] = useState('')                         // what went wrong opening a project
  const memo = useRef<Record<string, Values>>({})                    // each technique's settings as they were left
  const [lamp, setLamp] = useState<Lamp>({})                         // the lights of the 3D view, saved with the project (lib/light.ts)
  const lampNow = useRef(lamp)
  useEffect(() => {                                    // a change of the lights is a step of its own, a slider drag one step
    lampNow.current = lamp
    const id = setTimeout(() => setHist(h => (h.now ? record(h, { ...h.now, lamp }) : h)), 400)
    return () => clearTimeout(id)
  }, [lamp])
  const [hist, setHist] = useState(empty<Step>)
  const model = source && ('example' in source ? source.example : source.file)
  useEffect(() => { setHist(empty<Step>()) }, [model])   // another model: its steps start over
  const [ghost, setGhost] = useState(true)             // the model, see-through behind the parts
  const [result, setResult] = useState<SliceResult | null>(null)
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false })
  const seq = useRef(0)
  const stage = useStage(state.busy)
  // what the slice under way has finished with, before the rest of it: its model, then its parts before nesting
  const [early, setEarly] = useState<{ model?: string; plan?: Plan }>({})
  useEffect(() => { if (!state.busy) setEarly({}) }, [state.busy])
  useEffect(() => {   // a download web/static/browser.js could not make (no server here): said, nothing saved
    const failed = (e: Event) => setProblem(t('downloadFailed', { why: (e as CustomEvent<string>).detail }))
    window.addEventListener('lamina-download-failed', failed)
    return () => window.removeEventListener('lamina-download-failed', failed)
  }, [t])
  useEffect(() => { if (stage?.model) setEarly(e => (e.model === stage.model ? e : { ...e, model: stage.model! })) }, [stage?.model])
  useEffect(() => {
    const url = stage?.parts, my = seq.current
    if (!url) return
    fetch(url).then(r => (r.ok ? r.json() : null)).then(p => { if (p && my === seq.current) setEarly(e => ({ ...e, plan: p })) }).catch(() => {})
      .finally(() => { if (url.startsWith('blob:')) URL.revokeObjectURL(url) })   // the browser build hands the parts over as a blob
  }, [stage?.parts])

  const [loaded, setLoaded] = useState(false)          // the techniques, examples and presets are in: the page can start
  useEffect(() => {
    Promise.all([
      api.GET('/api/modes').then(r => r.data && setModes(r.data)),
      api.GET('/api/examples').then(r => r.data && setExamples(r.data as string[])),
      api.GET('/api/presets').then(r => r.data && setPresets(r.data as Record<string, Preset>)),
    ]).finally(() => setLoaded(true))
    fetch('api/project').then(r => r.json()).then(j => j?.version && setVersion(j.version)).catch(() => {})
  }, [])

  const mode = modes.find(m => m.name === modeName)
  const params = useMemo(() => (mode ? [...mode.params, ...mode.common] : []), [mode])

  // every change slices again, half a second after the last one; an answer to an older slice is dropped
  useEffect(() => {
    if (!mode || !source) return
    const my = ++seq.current
    const timer = setTimeout(async () => {
      setHist(h => record(h, { mode: mode.name, values, lamp: lampNow.current }))   // what is sliced is a step to come back to
      const fd = new FormData()
      // the project's name and revision name the files the job exports; the other techniques' settings go in its zips
      fd.append('client', CLIENT); fd.append('mode', mode.name); fd.append('params', JSON.stringify({ ...values, project: project.name, rev: project.rev }))
      fd.append('memo', JSON.stringify(memo.current))
      if ('example' in source) fd.append('example', source.example)
      else if (source.job) fd.append('job', source.job)
      else fd.append('model', source.file)
      setState({ busy: true })
      try {
        const r = await fetch('api/slice', { method: 'POST', body: fd })
        const j = await r.json().catch(() => ({}))
        if (my !== seq.current) return
        if (!r.ok) return setState({ busy: false, error: detail(j, r.status) })
        setResult(j as SliceResult); setState({ busy: false })
        if ('file' in source && !source.job) setSource({ ...source, job: (j as SliceResult).job })   // the upload is a job now
      } catch (e) {
        if (my === seq.current) setState({ busy: false, error: String(e) })
      }
    }, 500)
    return () => clearTimeout(timer)
    // a job id arriving is not a change to slice again for
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, values, model, project])

  const pickExample = (name: string) => {
    const preset = presets[name]
    if (preset) { setModeName(preset.mode); setValues(preset.params as Values) } else setValues({})
    setSource({ example: name }); setProject({ name: '', rev: '1.0' }); setLamp(l => ({ ...l, light: false }))
    // an example as it opened is nobody's revision: unsaved changes count from here, and a save of it is a new project
    rendered().then(lib.baseline)
  }
  // ---- the start, as the original page's (js/main.js): a link that names an example (#folded/cow, the site's guides)
  // opens it; else this tab's last slice comes back (api/session: a reload resumes the work); else a #technique opens that
  // technique on an example of its own; else the model dialog asks. The page writes only #technique, so a reload or the
  // back button never opens a linked example over the work again
  const started = useRef(false)
  useEffect(() => {
    if (!loaded || started.current) return
    if (!modes.length) { setChoosing(true); return }
    started.current = true
    const [tech, named] = decodeURIComponent(location.hash.slice(1)).split('/')
    const asked = modes.find(m => m.name === tech)?.name
    const open = (ex: string) => { pickExample(ex); if (asked) setModeName(asked); setChoosing(false) }
    if (asked && examples.includes(named)) { history.replaceState(null, '', '#' + asked); return open(named) }
    ;(async () => {
      type Sess = { mode?: string; params?: Values; memo?: Record<string, Values>; example?: string; job?: string; alive?: boolean }
      const sess: Sess = await fetch(`api/session?client=${encodeURIComponent(CLIENT)}`).then(r => (r.ok ? r.json() : {})).catch(() => ({}))
      const m = modes.find(x => x.name === sess.mode)
      if (m) {
        const prm = (sess.params ?? {}) as Values
        memo.current = sess.memo ?? {}
        setModeName(m.name); setValues(valuesOf(prm, [...m.params, ...m.common], version))
        setProject({ name: String(prm.project ?? ''), rev: String(prm.rev ?? '1.0') })
        if (sess.example) { setSource({ example: sess.example }); setChoosing(false); return }
        // an upload: the server still has it, and gives it back with its name
        const got = sess.alive && sess.job ? await api.GET('/api/job/{client}/{job}/source', { params: { path: { client: CLIENT, job: sess.job } } }).catch(() => null) : null
        if (got?.data) { setSource({ file: fromB64(got.data.b64, got.data.name), job: sess.job }); setChoosing(false); return }
        setProblem(t('session.gone')); setChoosing(true)    // the model is gone: the settings are back, the dialog asks for it
        return
      }
      if (asked) open(Object.keys(presets).find(k => presets[k].mode === asked && examples.includes(k)) ?? examples[0])
      else setChoosing(true)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded])
  // the technique in the address, so a reload or a shared link keeps it; a link to an example opens it in this tab too
  // (and when the start dialog opens or closes: dismissed, it opens the bunny on the technique already in hand)
  useEffect(() => { if (started.current && modeName) history.replaceState(null, '', '#' + modeName) }, [modeName, choosing])
  useEffect(() => {
    const f = () => { if (location.hash.includes('/')) location.reload() }
    addEventListener('hashchange', f); return () => removeEventListener('hashchange', f)
  }, [])

  // another technique: what this one had is kept for coming back to it, what that one had comes back
  // the settings every technique shares (sheet, machine, units…) stay as they are
  const pickMode = (name: string) => {
    const own = new Set(mode?.params.map(p => p.name)), kept = Object.entries(values)
    memo.current[modeName] = Object.fromEntries(kept.filter(([k]) => own.has(k)))
    setModeName(name); setValues({ ...Object.fromEntries(kept.filter(([k]) => !own.has(k))), ...memo.current[name] })
  }

  // ---- the project file (lib/project.ts)
  const modelName = source ? ('example' in source ? source.example : source.file.name.replace(/\.[^.]*$/, '')) : ''
  // the project as a file holds it: every setting, each technique's own, and the model (the file itself, or the example's name)
  const projectFile = async (): Promise<ProjectFile> => {
    const { mode, source, project, version, modelName } = live.current
    if (!mode || !source) throw new Error(t('project.nothing'))
    const name = project.name || modelName || 'model'
    const file: ProjectFile = { version, name, rev: project.rev, ...body() }
    if ('example' in source) file.example = source.example
    else file.model = { name: source.file.name, b64: await toB64(source.file) }
    return file
  }
  const saveProject = async () => {
    const file = await projectFile()
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(file)], { type: 'application/json' })); a.download = fileName(file.name, file.rev); a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  // label: the file's name, for what is said when it cannot be read. Resolves once the page shows what it opened
  const openText = async (text: string, label: string) => {
    let s: Partial<ProjectFile>
    try { s = JSON.parse(text) } catch { throw new Error(t('project.unreadable', { name: label })) }
    const m = modes.find(x => x.name === (s.mode || 'interlocked'))
    if (!m || !s.state) throw new Error(t('project.unreadable', { name: label }))
    const all = [...m.params, ...m.common], next = valuesOf(s.state, all, s.version ?? 0)
    if (s.unit && !('units' in next) && s.unit !== 'mm') next.units = s.unit
    memo.current = Object.fromEntries(Object.entries(s.memo ?? {}).map(([k, v]) => {
      const mm = modes.find(x => x.name === k); return [k, mm ? valuesOf(v, mm.params, s.version ?? 0) : v]
    }))
    for (const k of ['light', 'lights', 'room', 'light_video']) delete next[k]   // the view's, not the slicer's
    setProblem(''); setProject({ name: nameOf(s), rev: revOf(s) }); setModeName(m.name); setValues(next); setResult(null)
    const st = s.state as Lamp
    setLamp(Object.fromEntries((['light', 'lights', 'room', 'light_video'] as const).filter(k => st[k] !== undefined).map(k => [k, st[k]])))
    if (s.model?.b64) setSource({ file: fromB64(s.model.b64, s.model.name) })
    else if (s.example) setSource({ example: s.example })
    else { setSource(null); setChoosing(true); setProblem(t('project.noModel', { name: s.missing_model || t('project.theModel') })) }
    await rendered()
  }
  const openProject = (f: File) => f.text().then(text => openText(text, f.name)).catch((e: Error) => setProblem(e.message))
  const go = useCallback((move: typeof undo) => {
    const next = move(hist)
    if (next === hist || !next.now) return
    const to = next.now
    setHist(next); setModeName(to.mode); setLamp(to.lamp ?? {})
    setValues(v => (JSON.stringify(v) === JSON.stringify(to.values) ? v : to.values))   // a step of the lights alone slices nothing
  }, [hist])
  // Ctrl+Z, Ctrl+Y or Ctrl+Shift+Z; a box being typed in keeps its own undo
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || (e.target instanceof HTMLElement && e.target.closest('input, textarea, [contenteditable=true]'))) return
      const k = e.key.toLowerCase()
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); go(undo) } else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); go(redo) }
    }
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key)
  }, [go])
  const [selected, setSelected] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  const [exporting, setExporting] = useState(false)
  // every setting by name, the defaults filled in, and the machine a page that never chose one cuts with
  const full = useMemo(() => { const x: S = { ...Object.fromEntries(params.map(p => [p.name, p.default])), ...values }; settle(x, mine()); return x }, [params, values])
  const setOne = useCallback((name: string, v: unknown) => setValues(vs => ({ ...vs, [name]: v })), [])
  const setMany = useCallback((changes: Values) => setValues(vs => ({ ...vs, ...changes })), [])

  const plan = result?.plan as unknown as Plan | undefined
  const messages = useMemo(() => result?.messages ?? {}, [result])
  const all = useMemo(() => (plan ? entries(plan) : []), [plan])
  const counts = KINDS.map(([k]) => all.filter(e => e.kind === k).length)
  const unit = unitOf(values.units)
  // what the library reads of the page at any moment, as it stands after the last render
  const live = useRef({ mode, source, project, values, params, unit, version, lamp, modelName })
  live.current = { mode, source, project, values, params, unit, version, lamp, modelName }
  // the project without its model: what a save keeps and what "unsaved changes" compares
  const body = () => {
    const { mode, project, values, params, unit, modelName } = live.current
    if (!mode) return { mode: '', unit: 'mm', state: {}, memo: {} }
    const name = project.name || modelName || 'model'
    return { mode: mode.name, unit, state: { ...stateOf(values, params, name, project.rev), ...live.current.lamp },
      memo: { ...memo.current, [mode.name]: Object.fromEntries(mode.params.map(p => [p.name, p.name in values ? values[p.name] : p.default])) } }
  }
  // resolves after the next render has committed: what was just set is then what live holds
  const waiting = useRef<(() => void)[]>([])
  const rendered = () => new Promise<void>(ok => { waiting.current.push(ok) })
  useEffect(() => { const w = waiting.current.splice(0); w.forEach(f => f()) })

  // ---- the library (lib/library): reads the page through its host, set again every render so it reads this one's
  const [library, setLibrary] = useState(false)
  const [, libChanged] = useState(0)
  const [ask, clash] = useClash()
  useEffect(() => {
    setHost({ name: () => live.current.project.name, setName: name => setProject(p => ({ ...p, name })), setRev: rev => setProject(p => ({ ...p, rev })),
      body, projectObj: projectFile, openText, preview,
      model: () => { const s = live.current.source; return !s ? { up: false, f: null, job: '', example: '' }
        : 'example' in s ? { up: false, f: null, job: '', example: s.example } : { up: true, f: s.file, job: s.job ?? '', example: '' } } })
  })
  useEffect(() => { lib.restoreStore(); lib.onChange(() => libChanged(n => n + 1)) }, [])
  const keep = async () => {
    try { const ok = await lib.saveCurrent(ask('save', false)); if (ok) setProblem('') }
    catch (e) { setProblem((e as Error & { saved?: boolean }).saved ? (e as Error).message : t('library.notSaved', { why: (e as Error).message })) }
  }
  const unsaved = !!mode && !!source && lib.unsaved()

  // ---- a report, or a machine or material to share (lib/feedback): what this page can attach to each
  const [feedback, setFeedback] = useState<FeedbackKind | null>(null)
  useEffect(() => onFeedback(setFeedback), [])
  const report = useRef({ full, plan, modeTitle: mode ? ui(`${mode.name}.title`, mode.title) : '' })
  report.current = { full, plan, modeTitle: mode ? ui(`${mode.name}.title`, mode.title) : '' }
  const gather = useCallback<Gather>(async (kind, withModel) => {
    const { mode, source } = live.current, { full: s, plan, modeTitle } = report.current, m = mine()
    if (kind === 'made') return null
    if (kind === 'machine') {
      const x = machineOf(s.machine, m)
      return { summary: JSON.stringify({ name: x?.name, base: x?.base || s.machine, kerf: s.kerf, slot_offset: s.slot_offset, relief: s.relief, tool_d: s.tool_d,
        bed: x?.beds?.length === 1 ? x.beds[0][1] : s.sheet }, null, 1) }
    }
    if (kind === 'material') return { summary: JSON.stringify({ material: s.material, density_g_cm3: density(s, m), thickness: s.thickness,
      thicknesses: thicknesses(s.material, m).map(([v]) => v), sheet: s.sheet, sheets: m.sheets.map(([n, z]) => [n, z]), units: s.units }, null, 1) }
    if (!mode || !source) return null
    const file = await projectFile()
    if (!withModel && file.model) { file.missing_model = file.model.name; delete file.model }
    const version = (await news())[0]?.v ?? 'unknown', n = (v: number) => +(+v).toPrecision(4)
    const lines = [`lamina         ${version}, ${document.documentElement.dataset.static ? 'in the browser (Pyodide)' : 'against a local server'}`]
    if (!plan) lines.push('nothing sliced yet')
    else {
      const P = plan as Plan & { notes?: string[]; errors?: string[] }
      const msgs = [...(P.notes ?? []).map(x => 'note: ' + x), ...(P.errors ?? []).map(x => 'error: ' + x),
        ...(P.dropped ?? []).flatMap(d => d.errors.map(e => `error ${d.label}: ${e}`)),
        ...P.slices.flatMap(x => [...x.errors.map(e => `error ${x.label}: ${e}`), ...x.warnings.map(w => `warning ${x.label}: ${w}`)])]
      lines.push(`technique      ${mode.name}`,
        `model          ${'example' in source ? 'bundled example ' + source.example : 'uploaded by the reporter'}, ${P.bbox.map(n).join(' × ')} mm`,
        `result         ${P.counts.parts} parts, ${P.sheets} sheet(s), ${P.counts.errors} errors, ${P.counts.warnings} warnings`,
        `material       ${s.material} ${s.thickness} mm (${density(s, mine())} g/cm³) on ${s.machine}, kerf ${s.kerf}, slot offset ${s.slot_offset}, relief ${s.relief}`,
        `units          ${s.units ?? 'mm'}`, '', ...(msgs.length ? msgs.slice(0, 60) : ['the checks reported nothing']))
    }
    return { technique: modeTitle, summary: lines.join('\n'), file: new File([JSON.stringify(file)], fileName(file.name, file.rev), { type: 'application/json' }) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const keepNow = useRef(keep); keepNow.current = keep
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 's') { e.preventDefault(); keepNow.current() } }
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key)
  }, [])
  const said = useCallback((text: string) => inUnit(sentence(text, messages[text]), unit), [messages, unit])
  // a fix's changes, as the original page applied them: a map is merged into the one set, a list of parts left out
  // or of extra slices gains its new entries, anything else is replaced
  const applyFix = useCallback((sets: Record<string, unknown>[]) => setValues(vs => {
    const out = { ...vs }
    for (const [k, v] of sets.flatMap(Object.entries)) {
      const now = k in out ? out[k] : params.find(p => p.name === k)?.default
      if (v && typeof v === 'object' && !Array.isArray(v)) out[k] = { ...(now as object ?? {}), ...v }
      else if (Array.isArray(v) && ['skip', 'extra_x', 'extra_y'].includes(k)) out[k] = [...new Set([...((now as unknown[]) ?? []), ...v])]
      else out[k] = v
    }
    return out
  }), [params])

  return (
    <UnitContext.Provider value={unit}>
    <SidebarProvider style={{ '--sidebar-width': '24rem' } as React.CSSProperties} className="h-svh">
      <SettingsSidebar modes={modes} mode={mode} onMode={pickMode} source={source} plan={plan} onChoose={() => setChoosing(true)}
        values={values} set={setOne} project={
          <ProjectMenu name={project.name} placeholder={modelName || t('project.untitled')} rev={project.rev} canSave={!!source && !!mode}
            onName={name => setProject(p => ({ ...p, name }))} onBump={major => setProject(p => ({ ...p, rev: nextFree([], p.rev, major) }))}
            onSave={saveProject} onOpen={openProject} onKeep={keep} onLibrary={() => setLibrary(true)} unsaved={unsaved} />} />
      <ModelDialog open={choosing} examples={examples} presets={presets} modes={modes} source={source}
        onExample={pickExample} onFile={f => { if (/\.json$/i.test(f.name)) openProject(f); else { setSource({ file: f }); setLamp(l => ({ ...l, light: false })) } }}
        onOpenChange={setChoosing} onDismiss={() => { if (!source) pickExample('bunny') }} />
      <Tour ready={!choosing && !!plan && !plan.partial} />
      <FeedbackDialog kind={feedback} onClose={() => setFeedback(null)} gather={gather} />
      <LibraryDialog open={library} onOpenChange={setLibrary} ask={ask} unsaved={() => unsaved} />
      {clash}
      <SidebarInset className="min-w-0">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b px-3">
          <Tooltip>
            <TooltipTrigger asChild><SidebarTrigger aria-label={t('toggleSidebar')} /></TooltipTrigger>
            <TooltipContent>{t('toggleSidebar')} <kbd className="ml-1 opacity-70">Ctrl B</kbd></TooltipContent>
          </Tooltip>
          <Separator orientation="vertical" className="mr-1 h-5!" />
          {([[undo, Undo2, 'undo', 'Ctrl Z', !hist.past.length], [redo, Redo2, 'redo', 'Ctrl Y', !hist.future.length]] as const).map(([move, Icon, k, keys, off]) => (
            <Tooltip key={k}>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon-sm" className="cursor-pointer" disabled={off} onClick={() => go(move)} aria-label={t(k)}><Icon aria-hidden /></Button>
              </TooltipTrigger>
              <TooltipContent>{t(k)} <kbd className="ml-1 opacity-70">{keys}</kbd></TooltipContent>
            </Tooltip>
          ))}
          <div className="min-w-0 flex-1">
            <SliceStatus busy={state.busy} stage={stage} done={state.error || !plan ? '' : t('ready', {
              parts: t('nParts', { count: plan.counts.parts }), sheets: t('nSheets', { count: plan.sheets }), took: result!.took })} />
          </div>

          {/* errors, warnings and notes: counted on the button, read in the popover */}
          <Button variant="outline" size="sm" disabled={!plan} onClick={() => setReading(true)} aria-label={t('messages')} data-tour="messages"
            className={cn('cursor-pointer', counts[0] > 0 && 'border-destructive/60')}>
            <MessageSquareText aria-hidden />
            {KINDS.map(([k, Icon, color], i) => counts[i] > 0 && (
              <span key={k} className={cn('flex items-center gap-0.5 tabular-nums', color)}><Icon className="size-3.5" aria-hidden />{counts[i]}</span>
            ))}
          </Button>
          {plan && <MessagesDialog plan={plan} open={reading} onOpenChange={setReading} said={said} onSelect={setSelected} onFix={applyFix} />}

          {/* the sheets: a drawer from below, the 3D view stays where it is behind it */}
          <Drawer>
            <DrawerTrigger asChild>
              <Button variant="outline" size="sm" disabled={!result} data-tour="sheets"><Layers aria-hidden /> {t('sheets')}{plan ? ` (${plan.sheets})` : ''}</Button>
            </DrawerTrigger>
            <DrawerContent className="h-[80vh]">
              <DrawerHeader className="text-left">
                <DrawerTitle>{t('sheets')}{plan ? ` (${plan.sheets})` : ''}</DrawerTitle>
                <DrawerDescription className="line-clamp-2" title={ui(`${modeName}.legend`)}>{ui(`${modeName}.legend`)}</DrawerDescription>
              </DrawerHeader>
              <div className="overflow-y-auto px-4 pb-4">{result && <SheetViewer sheets={result.sheets} folded={plan?.edges3d ? { plan, seams: (values.seams as Pt[][] | undefined) ?? [], onSeams: s => setOne('seams', s) } : undefined} />}</div>
            </DrawerContent>
          </Drawer>

          <Button size="sm" className="cursor-pointer" disabled={!result || !plan} onClick={() => setExporting(true)} data-tour="download"><Download aria-hidden /> {t('download')}</Button>
          {plan && result && mode && <ExportSheet open={exporting} onOpenChange={setExporting} plan={plan as never} job={result.job} mode={modeName}
            s={full} legend={ui(`${modeName}.legend`)} onShowErrors={() => { setExporting(false); setReading(true) }}
            guide={{ tech: ui(`${modeName}.title`, mode.title), title: project.name || modelName || 'Lamina', slotMarks: mode.common.some(p => p.name === 'slot_marks') }} />}

          <Tooltip>
            <TooltipTrigger asChild>
              <Toggle size="sm" pressed={ghost} onPressedChange={setGhost} aria-label={t('showModel')}>{ghost ? <Eye /> : <EyeOff />}</Toggle>
            </TooltipTrigger>
            <TooltipContent>{t('showModel')}</TooltipContent>
          </Tooltip>
          {/* the unit lengths are shown in: the `units` setting itself (Sheet), which the DXF is written in too */}
          <Select value={unit} onValueChange={v => setOne('units', v)}>
            <SelectTrigger size="sm" aria-label={t('unit')} className="w-auto font-mono"><SelectValue /></SelectTrigger>
            <SelectContent align="end">{(['mm', 'cm', 'in'] as const).map(k => <SelectItem key={k} value={k} className="font-mono">{k}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={i18n.language} onValueChange={l => setLanguage(l as Language)}>
            <SelectTrigger size="sm" aria-label={t('language')} className="w-auto"><SelectValue /></SelectTrigger>
            <SelectContent align="end">{Object.entries(LANGUAGES).map(([k, name]) => <SelectItem key={k} value={k}>{name}</SelectItem>)}</SelectContent>
          </Select>
          <HelpMenu />
          <ThemeMenu />
        </header>

        <main className="relative min-h-0 flex-1">
          {problem && (
            <Alert className="absolute top-3 left-1/2 z-20 flex w-auto max-w-xl -translate-x-1/2 items-start shadow-lg">
              <CircleAlert aria-hidden /><AlertTitle className="line-clamp-none">{problem}</AlertTitle>
              <Button variant="ghost" size="icon-sm" className="-my-1 ml-auto cursor-pointer" aria-label={t('close')} onClick={() => setProblem('')}><X /></Button>
            </Alert>
          )}
          {state.error && (
            <Alert variant="destructive" className="absolute top-3 left-1/2 z-10 w-auto max-w-xl -translate-x-1/2 shadow-lg">
              <CircleX aria-hidden /><AlertTitle className="line-clamp-none">{t('failed', { detail: state.error })}</AlertTitle>
            </Alert>
          )}
          <Suspense fallback={null}>
            <Editor plan={early.plan ?? plan ?? null} model={early.model ?? result?.model} showModel={ghost}
              mode={modeName} params={params} values={values} set={setMany} messages={messages}
              selected={selected} onSelect={setSelected} lamp={lamp} setLamp={setLamp} name={project.name || modelName} />
          </Suspense>
        </main>
      </SidebarInset>
    </SidebarProvider>
    </UnitContext.Provider>
  )
}
