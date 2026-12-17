import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Camera, Copy, Lightbulb, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Panel, PartValue } from '@/components/Editor'
import { planBox } from '@/components/Lamp3D'
import { angles, FLOOR, fresh, type Lamp, type Light, LIKE, listOf, MARK, MAX, roomOf, setLight, WALLS, WHITES } from '@/lib/light'
import type { Plan } from '@/lib/plan'
import { picture } from '@/lib/preview'
import { cn } from '@/lib/utils'

// The Light panel (the original page's Light tab): the lights, the one picked, the room, and a picture of the view.
// Every change shows at once; none of them slices again.
// sel: the light picked, which the 3D view gives arrows to drag it by (Editor holds it)
export function LightPanel({ plan, lamp, setLamp, onClose, name, sel, setSel }: { plan: Plan; lamp: Lamp; setLamp: (l: Lamp) => void; onClose: () => void; name: string; sel: number; setSel: (i: number) => void }) {
  const { t } = useTranslation()
  const { h, r } = useMemo(() => { const b = planBox(plan); return b.isEmpty() ? { h: 0, r: 300 } : { h: b.max.z - b.min.z, r: b.min.distanceTo(b.max) } }, [plan])
  const list = listOf(lamp, h), room = roomOf(lamp), i = Math.max(0, Math.min(sel, list.length - 1)), l = list[i] as Light | undefined
  const put = (lights: Light[]) => setLamp({ ...lamp, lights })     // the first change makes the list the project's own
  const set = (k: keyof Light | 'like', v: unknown) => put(setLight(list, i, k, v, h))
  const setRoom = (k: string, v: unknown) => setLamp({ ...lamp, room: { ...room, [k]: v } })
  const lim = Math.ceil(r * 2)
  const pick = (id: string, label: string, value: string, opts: [string, string][], on: (v: string) => void) => (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={on}>
        <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent>{opts.map(([k, x]) => <SelectItem key={k} value={k}>{x}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  )
  const summary = (x: Light) => [t(`light.kind.${x.kind}`), x.like !== 'own' ? t(`light.like.${x.like}`) : null, `${x.lm} lm`].filter(Boolean).join(' · ')
  const [tilt, turn] = l ? angles(l, h) : [0, 0]
  return (
    <Panel title={t('light.title')} icon={<Lightbulb />} onClose={onClose} closeLabel={t('close')}>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-1" aria-label={t('light.lights')}>
        {list.map((x, k) => (
          <li key={k} className={cn('flex items-center gap-2 rounded-md border px-2 py-1.5', k === i && 'border-primary bg-primary/5', !x.on && 'opacity-60')}>
            <Switch checked={x.on} onCheckedChange={on => put(setLight(list, k, 'on', on, h))} aria-label={t('light.on', { n: k + 1 })} />
            <button type="button" className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left" onClick={() => setSel(k)} aria-pressed={k === i}>
              <span className="grid size-6 shrink-0 place-items-center rounded-full border-2 text-xs font-bold" style={{ borderColor: MARK[k] }}>{k + 1}</span>
              <span className="truncate text-xs">{summary(x)}</span>
            </button>
            <Button variant="ghost" size="icon" className="size-7 cursor-pointer" disabled={list.length >= MAX} aria-label={t('light.copy')} title={t('light.copy')}
              onClick={() => { const c = structuredClone(x); c.pos[0] += Math.round(r * 0.2); put([...list, c]); setSel(list.length) }}><Copy /></Button>
            <Button variant="ghost" size="icon" className="size-7 cursor-pointer text-destructive" aria-label={t('light.remove')} title={t('light.remove')}
              onClick={() => put(list.filter((_, j) => j !== k))}><Trash2 /></Button>
          </li>
        ))}
      </ul>
      <Button variant="outline" size="sm" className="cursor-pointer" disabled={list.length >= MAX} title={list.length >= MAX ? t('light.max', { n: MAX }) : undefined}
        onClick={() => { put([...list, fresh(+(h / 2).toFixed(1))]); setSel(list.length) }}><Plus />{t('light.add')}</Button>

      {l && <section className="grid grid-cols-[minmax(0,1fr)] gap-3 border-t pt-3" aria-label={t('light.one', { n: i + 1 })}>
        <h3 className="text-sm font-semibold">{t('light.one', { n: i + 1 })}</h3>
        {pick('light_like', t('light.likeLabel'), l.like in LIKE ? l.like : 'own', Object.keys(LIKE).map(k => [k, t(`light.like.${k}`)]), v => set('like', v))}
        {pick('light_kind', t('light.kindLabel'), l.kind, [['bulb', t('light.kind.bulbLong')], ['spot', t('light.kind.spotLong')]], v => set('kind', v))}
        {l.kind === 'spot' && <>
          <PartValue label={t('light.angle')} unit="°" value={l.angle} min={5} max={160} step={1} onCommit={v => set('angle', v)} onPreview={v => set('angle', v)} />
          <PartValue label={t('light.soft')} unit="%" value={l.soft} min={0} max={100} step={1} onCommit={v => set('soft', v)} onPreview={v => set('soft', v)} />
          {pick('light_aim', t('light.aimLabel'), l.aim, (['up', 'down', 'middle', 'free'] as const).map(k => [k, t(`light.aim.${k}`)]), v => set('aim', v))}
          <PartValue label={t('light.tilt')} unit="°" value={tilt} min={0} max={180} step={1} onCommit={v => set('tilt', v)} onPreview={v => set('tilt', v)} />
          <PartValue label={t('light.turn')} unit="°" value={turn} min={0} max={360} step={1} onCommit={v => set('turn', v)} onPreview={v => set('turn', v)} />
        </>}
        <PartValue label={t('light.size')} unit="mm" value={l.size} min={1} max={120} step={1} onCommit={v => set('size', v)} onPreview={v => set('size', v)} />
        <PartValue label={t('light.lm')} unit="lm" value={l.lm} min={10} max={1600} step={10} onCommit={v => set('lm', v)} onPreview={v => set('lm', v)} />
        <div className="grid gap-1.5">
          {pick('light_color', t('light.color'), WHITES.includes(l.color) ? l.color : 'pick',
            [...WHITES.map((c, k) => [c, t(`light.white.${k}`)] as [string, string]), ['pick', t('light.pickColor')]],
            v => set('color', v === 'pick' ? (WHITES.includes(l.color) ? '#ff8040' : l.color) : v))}
          {!WHITES.includes(l.color) && <input type="color" value={l.color} onChange={e => set('color', e.target.value)} aria-label={t('light.color')} className="h-8 w-full cursor-pointer rounded-md border" />}
        </div>
        {(['x', 'y', 'z'] as const).map((a, j) => (
          <PartValue key={a} label={t('light.pos', { axis: a })} unit="mm" value={l.pos[j]} min={j < 2 ? -lim : 0} max={lim} step={1}
            onCommit={v => set('pos', l.pos.map((p, q) => q === j ? v : p))} onPreview={v => set('pos', l.pos.map((p, q) => q === j ? v : p))} />
        ))}
        <p className="text-xs text-muted-foreground">{t('light.drag')}</p>
      </section>}

      <section className="grid grid-cols-[minmax(0,1fr)] gap-3 border-t pt-3" aria-label={t('light.room')}>
        <h3 className="text-sm font-semibold">{t('light.room')}</h3>
        <div className="flex items-center gap-2"><Switch id="room_show" checked={room.show} onCheckedChange={v => setRoom('show', v)} /><Label htmlFor="room_show">{t('light.roomShow')}</Label></div>
        <PartValue label={t('light.roomSize')} unit="×" value={room.size} min={1} max={6} step={0.5} onCommit={v => setRoom('size', v)} onPreview={v => setRoom('size', v)} />
        {pick('room_walls', t('light.walls'), room.walls, Object.keys(WALLS).map(k => [k, t(`light.wall.${k}`)]), v => setRoom('walls', v))}
        {pick('room_floor', t('light.floor'), room.floor, Object.keys(FLOOR).map(k => [k, t(`light.floors.${k}`)]), v => setRoom('floor', v))}
        <PartValue label={t('light.back')} unit="%" value={room.back} min={0} max={40} step={1} onCommit={v => setRoom('back', v)} onPreview={v => setRoom('back', v)} />
      </section>
      <Button variant="outline" size="sm" className="cursor-pointer" onClick={() => picture(`${(name || 'lamina').replace(/\W+/g, '_')}_light.png`)}><Camera />{t('light.picture')}</Button>
    </Panel>
  )
}
