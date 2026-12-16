import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Box, CircleX, Download, Info, Layers, TriangleAlert, Upload } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { api, CLIENT, detail, type Mode, type Param, type Preset, type SliceResult } from '@/api/client'
import { ParamField } from '@/components/ParamField'
import { SheetViewer } from '@/components/SheetViewer'
import { SliceStatus, useStage } from '@/components/SliceStatus'
import type { Plan3D } from '@/components/Viewer3D'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { LANGUAGES, sentence, setLanguage, ui, type Language } from '@/i18n'

// three.js is most of the page's weight: it comes in its own file, after the page shows
const Viewer3D = lazy(() => import('@/components/Viewer3D').then(m => ({ default: m.Viewer3D })))

const GROUPS = ['technique', 'model', 'slices', 'sheet', 'fit', 'checks'] as const
type Values = Record<string, unknown>
// What is sliced: an example by name, or a model of your own (its file until the server has it as a job).
type Source = { example: string } | { file: File; job?: string }

// a setting shows when the one it depends on has one of the values it names: show_if = [name, value | values]
const shown = (p: Param, values: Values, all: Param[]) => {
  if (!p.show_if) return true
  const [name, want] = p.show_if as [string, unknown]
  const v = name in values ? values[name] : all.find(q => q.name === name)?.default
  return ([] as unknown[]).concat(want).map(String).includes(String(v))
}
const changed = (p: Param, values: Values) => p.name in values && JSON.stringify(values[p.name]) !== JSON.stringify(p.default)

export default function App() {
  const { t, i18n } = useTranslation()
  const [modes, setModes] = useState<Mode[]>([])
  const [examples, setExamples] = useState<string[]>([])
  const [presets, setPresets] = useState<Record<string, Preset>>({})
  const [modeName, setModeName] = useState('stacked')
  const [values, setValues] = useState<Values>({})     // the settings changed from their defaults
  const [source, setSource] = useState<Source>({ example: 'bunny' })
  const [all, setAll] = useState(false)
  const [ghost, setGhost] = useState(true)          // the model, see-through behind the parts
  const [result, setResult] = useState<SliceResult | null>(null)
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false })
  const seq = useRef(0)
  const stage = useStage(state.busy)
  // what the slice under way has finished with, before the rest of it: its model, then its parts before nesting
  const [early, setEarly] = useState<{ model?: string; plan?: Plan3D }>({})
  useEffect(() => { if (!state.busy) setEarly({}) }, [state.busy])
  useEffect(() => { if (stage?.model) setEarly(e => (e.model === stage.model ? e : { ...e, model: stage.model! })) }, [stage?.model])
  useEffect(() => {
    const url = stage?.parts, my = seq.current
    if (!url) return
    fetch(url).then(r => (r.ok ? r.json() : null)).then(p => { if (p && my === seq.current) setEarly(e => ({ ...e, plan: p })) }).catch(() => {})
      .finally(() => { if (url.startsWith('blob:')) URL.revokeObjectURL(url) })   // the browser build hands the parts over as a blob
  }, [stage?.parts])

  useEffect(() => {
    api.GET('/api/modes').then(r => r.data && setModes(r.data))
    api.GET('/api/examples').then(r => r.data && setExamples(r.data as string[]))
    api.GET('/api/presets').then(r => r.data && setPresets(r.data as Record<string, Preset>))
  }, [])

  const mode = modes.find(m => m.name === modeName)
  const params = useMemo(() => (mode ? [...mode.params, ...mode.common] : []), [mode])

  // every change slices again, half a second after the last one; an answer to an older slice is dropped
  useEffect(() => {
    if (!mode) return
    const my = ++seq.current
    const timer = setTimeout(async () => {
      const fd = new FormData()
      fd.append('client', CLIENT); fd.append('mode', mode.name); fd.append('params', JSON.stringify(values))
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
  }, [mode, values, 'example' in source ? source.example : source.file])

  const pickExample = (name: string) => {
    const preset = presets[name]
    if (preset) { setModeName(preset.mode); setValues(preset.params as Values) } else setValues({})
    setSource({ example: name })
  }
  const pickMode = (name: string) => { setModeName(name); setValues({}) }
  const set = (name: string, v: unknown) => setValues(vs => ({ ...vs, [name]: v }))

  const plan = result?.plan as undefined | { counts: { parts: number }; sheets: number; errors: string[]; warnings: string[]; notes: string[] }
  const said = (text: string) => sentence(text, result?.messages[text])

  const fields = (group: string) => {
    const list = group === 'technique'
      ? [...(mode?.params ?? []), ...(mode?.common ?? []).filter(p => p.group === 'technique')]
      : (mode?.common ?? []).filter(p => p.group === group)
    let section = ''
    return list.filter(p => shown(p, values, params) && (all || !p.advanced || changed(p, values))).map(p => {
      const scope = mode!.params.includes(p) ? mode!.name : 'common'
      const s = ui(`${scope}.${p.name}.section`)
      const head = s && s !== section ? (section = s) : ''
      const [title, line] = head.split(' — ')
      return (
        <div key={p.name} className="grid gap-3">
          {head && <div className="pt-2"><h3 className="font-semibold">{title}</h3>{line && <p className="text-xs text-muted-foreground">{line}</p>}</div>}
          <ParamField scope={scope} param={p} value={values[p.name]} onChange={v => set(p.name, v)} />
        </div>
      )
    })
  }

  return (
    <div className="flex h-svh flex-col">
      <header className="flex items-center gap-3 border-b bg-sidebar px-4 py-2">
        <img src="./logo.svg" alt="" className="size-6" />
        <h1 className="text-lg font-semibold">Lamina</h1>
        <div className="ml-auto flex items-center gap-2">
          <Label htmlFor="lang">{t('language')}</Label>
          <Select value={i18n.language} onValueChange={l => setLanguage(l as Language)}>
            <SelectTrigger id="lang" size="sm"><SelectValue /></SelectTrigger>
            <SelectContent>{Object.entries(LANGUAGES).map(([k, name]) => <SelectItem key={k} value={k}>{name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </header>
      <div className="grid min-h-0 flex-1 lg:grid-cols-[400px_1fr]">
        <aside className="grid content-start gap-4 overflow-y-auto border-r bg-sidebar p-4">
          <div className="grid gap-1.5">
            <Label htmlFor="mode">{t('technique')}</Label>
            <Select value={modeName} onValueChange={pickMode}>
              <SelectTrigger id="mode" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{modes.map(m => <SelectItem key={m.name} value={m.name}>{ui(`${m.name}.title`, m.title)}</SelectItem>)}</SelectContent>
            </Select>
            {mode && <p className="text-xs text-muted-foreground">{ui(`${mode.name}.description`)}</p>}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="example">{t('example')}</Label>
            <Select value={'example' in source ? source.example : ''} onValueChange={pickExample}>
              <SelectTrigger id="example" className="w-full"><SelectValue placeholder={'file' in source ? source.file.name : ''} /></SelectTrigger>
              <SelectContent>{examples.map(e => <SelectItem key={e} value={e}>{t(`examples.${e}`, { defaultValue: e.replace(/_/g, ' ') })}</SelectItem>)}</SelectContent>
            </Select>
            <Button variant="outline" className="mt-2 cursor-pointer justify-start" onClick={() => document.getElementById('file')?.click()}>
              <Upload aria-hidden /> {'file' in source ? source.file.name : t('upload')}
            </Button>
            <input id="file" type="file" hidden accept=".stl,.obj,.ply,.off,.glb,.gltf,.3mf,.step,.stp"
              onChange={e => { const f = e.target.files?.[0]; if (f) setSource({ file: f }) }} />
          </div>
          <div className="flex items-center gap-2">
            <Switch id="all" checked={all} onCheckedChange={setAll} />
            <Label htmlFor="all">{t('advanced')}</Label>
          </div>
          <Tabs defaultValue="technique">
            <TabsList className="grid h-auto! w-full grid-cols-3">{GROUPS.map(g => <TabsTrigger key={g} value={g} className="data-[state=active]:bg-accent!">{t(`group.${g}`)}</TabsTrigger>)}</TabsList>
            {GROUPS.map(g => <TabsContent key={g} value={g} className="grid gap-4 pt-2">{fields(g)}</TabsContent>)}
          </Tabs>
        </aside>
        <main className="flex min-h-0 flex-col gap-3 p-4">
          <div className="flex items-start gap-4">
            <div className="flex-1">
              <SliceStatus busy={state.busy} stage={stage} done={state.error || !plan ? '' : t('ready', {
                parts: t('nParts', { count: plan.counts.parts }), sheets: t('nSheets', { count: plan.sheets }), took: result!.took })} />
            </div>
            {result && <Button asChild size="sm"><a href={`api/job/${CLIENT}/${result.job}/export?fmt=svg,dxf`} download><Download aria-hidden /> {t('download')}</a></Button>}
          </div>
          <div className="grid max-h-48 shrink-0 gap-2 overflow-y-auto">
            {state.error && <Alert variant="destructive"><CircleX aria-hidden /><AlertTitle>{t('failed', { detail: state.error })}</AlertTitle></Alert>}
            {plan && (['errors', 'warnings', 'notes'] as const).filter(k => plan[k].length).map(k => (
              <Alert key={k} variant={k === 'errors' ? 'destructive' : 'default'} className={k === 'warnings' ? 'text-warning *:data-[slot=alert-description]:text-foreground' : ''}>
                {k === 'errors' ? <CircleX aria-hidden /> : k === 'warnings' ? <TriangleAlert aria-hidden /> : <Info aria-hidden />}
                <AlertTitle>{t(k)} ({plan[k].length})</AlertTitle>
                <AlertDescription><ul className="list-disc pl-4">{plan[k].map(x => <li key={x}>{said(x)}</li>)}</ul></AlertDescription>
              </Alert>
            ))}
          </div>
          {/* both stay mounted: the 3D view keeps its camera while the sheets are looked at */}
          <Tabs defaultValue="3d" className="min-h-0 flex-1">
            <div className="flex items-center gap-4">
              <TabsList>
                <TabsTrigger value="3d" className="data-[state=active]:bg-accent!"><Box aria-hidden /> {t('view3d')}</TabsTrigger>
                <TabsTrigger value="sheets" className="data-[state=active]:bg-accent!"><Layers aria-hidden /> {t('sheets')}{plan ? ` (${plan.sheets})` : ''}</TabsTrigger>
              </TabsList>
              <div className="ml-auto flex items-center gap-2">
                <Switch id="ghost" checked={ghost} onCheckedChange={setGhost} />
                <Label htmlFor="ghost">{t('showModel')}</Label>
              </div>
            </div>
            <TabsContent value="3d" forceMount className="min-h-0 overflow-hidden rounded-md border data-[state=inactive]:hidden">
              <Suspense fallback={null}><Viewer3D plan={early.plan ?? (result?.plan as unknown as Plan3D) ?? null} model={early.model ?? result?.model} showModel={ghost} /></Suspense>
            </TabsContent>
            <TabsContent value="sheets" forceMount className="grid min-h-0 content-start gap-3 overflow-y-auto data-[state=inactive]:hidden">
              {result && <SheetViewer sheets={result.sheets} />}
              <p className="text-xs text-muted-foreground">{ui(`${modeName}.legend`)}</p>
            </TabsContent>
          </Tabs>
        </main>
      </div>
    </div>
  )
}
