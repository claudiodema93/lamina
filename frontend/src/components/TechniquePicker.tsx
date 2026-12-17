import { useTranslation } from 'react-i18next'
import type { Mode } from '@/api/client'
import { TechniqueIcon } from '@/components/TechniqueIcon'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { ui } from '@/i18n'

// The technique, as the original page chose it: a card per technique with its drawing, and what it does under them
export function TechniquePicker({ modes, mode, onMode }: { modes: Mode[]; mode?: Mode; onMode: (name: string) => void }) {
  const { t } = useTranslation()
  return (
    <div className="grid gap-2">
      <ToggleGroup aria-label={t('technique')} type="single" variant="outline" spacing={1} value={mode?.name ?? ''}
        onValueChange={v => v && onMode(v)} className="grid w-full grid-cols-3 gap-1.5">
        {modes.map(m => (
          <ToggleGroupItem key={m.name} value={m.name}
            className="group/item h-auto w-full cursor-pointer flex-col gap-1.5 px-1 py-2.5 text-xs leading-tight whitespace-normal data-[state=on]:border-primary data-[state=on]:bg-primary/15 data-[state=on]:text-foreground">
            <TechniqueIcon name={m.name} className="size-[unset] h-10 w-16 shrink-0 text-foreground group-data-[state=on]/item:text-primary" />
            <span className="text-center">{ui(`${m.name}.title`, m.title)}</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {mode && <p className="line-clamp-3 text-xs text-muted-foreground" title={ui(`${mode.name}.description`)}>{ui(`${mode.name}.description`)}</p>}
    </div>
  )
}
