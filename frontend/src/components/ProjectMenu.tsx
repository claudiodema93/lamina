import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { FolderOpen, FileDown, FolderKanban, Library, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'

// The project in hand: its name and revision, saved as a .lamina.json file (settings, technique and the model itself)
// or opened from one. A revision goes up by a tenth for a small change, to the next whole number for a big one.
type Props = {
  name: string; placeholder: string; rev: string
  onName: (name: string) => void; onBump: (major: boolean) => void
  onSave: () => void; onOpen: (f: File) => void; canSave: boolean
  onKeep: () => void; onLibrary: () => void; unsaved: boolean   // the library: save into it, show it
}
export function ProjectMenu({ name, placeholder, rev, onName, onBump, onSave, onOpen, canSave, onKeep, onLibrary, unsaved }: Props) {
  const { t } = useTranslation()
  const pick = useRef<HTMLInputElement>(null)
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="w-full min-w-0 cursor-pointer justify-start gap-1.5" aria-label={t('project.menu')} data-tour="project">
          <FolderKanban aria-hidden /><span className="truncate">{name || placeholder}</span><span className="ms-auto font-mono text-xs text-muted-foreground">v{rev}</span>
          {unsaved && <span className="size-2 rounded-full bg-amber-500" title={t('library.unsaved')}><span className="sr-only">{t('library.unsaved')}</span></span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="grid w-(--radix-popover-trigger-width) min-w-80 grid-cols-[minmax(0,1fr)] gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="project_name">{t('project.name')}</Label>
          <Input id="project_name" value={name} placeholder={placeholder} onChange={e => onName(e.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <span className="text-sm font-medium">{t('project.rev')}</span>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm tabular-nums">v{rev}</span>
            <Button variant="outline" size="sm" className="cursor-pointer" onClick={() => onBump(false)}>{t('project.minor')}</Button>
            <Button variant="outline" size="sm" className="cursor-pointer" onClick={() => onBump(true)}>{t('project.major')}</Button>
          </div>
          <p className="text-xs text-muted-foreground">{t('project.revHelp')}</p>
        </div>
        <Separator />
        <div className="grid gap-1.5">
          <Button className="cursor-pointer justify-start" disabled={!canSave} onClick={onKeep}><Save />{t('library.save')}<kbd className="ms-auto text-xs opacity-70">Ctrl S</kbd></Button>
          <Button variant="outline" className="cursor-pointer justify-start" onClick={onLibrary}><Library />{t('library.title')}…</Button>
          {unsaved && canSave && <p className="text-xs text-amber-600 dark:text-amber-400">{t('library.unsavedHelp')}</p>}
        </div>
        <Separator />
        <div className="grid gap-1.5">
          <Button variant="outline" className="cursor-pointer justify-start" disabled={!canSave} onClick={onSave}><FileDown />{t('project.save')}</Button>
          <Button variant="outline" className="cursor-pointer justify-start" onClick={() => pick.current?.click()}><FolderOpen />{t('project.open')}</Button>
          <input ref={pick} type="file" accept=".json,.lamina.json" className="sr-only" tabIndex={-1}
            onChange={e => { const f = e.target.files?.[0]; if (f) onOpen(f); e.target.value = '' }} />
          <p className="text-xs text-muted-foreground">{t('project.help')}</p>
        </div>
      </PopoverContent>
    </Popover>
  )
}
