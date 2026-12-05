import { Button } from '@/components/ui/button'
import { de } from '@/i18n/de'

export type PcrMode = 'readable' | 'raw'

const MODES: readonly [PcrMode, string][] = [
  ['readable', de.pcrView.readable],
  ['raw', de.pcrView.raw],
]

/** Umschalter „Lesbar | Rohzeilen“ of the PCR detail view. */
export function ModeToggle({ mode, onChange }: { mode: PcrMode; onChange: (mode: PcrMode) => void }) {
  return (
    <div role="group" aria-label={de.pcrView.mode} className="inline-flex self-start rounded-md border p-0.5">
      {MODES.map(([value, label]) => (
        <Button
          key={value}
          size="xs"
          variant={mode === value ? 'secondary' : 'ghost'}
          aria-pressed={mode === value}
          onClick={() => onChange(value)}
        >
          {label}
        </Button>
      ))}
    </div>
  )
}
