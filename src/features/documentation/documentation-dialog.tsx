import { useId, useMemo, useState } from 'react'
import { FileDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Switch } from '@/components/ui/switch'
import { de } from '@/i18n/de'
import { downloadFile } from '@/lib/download'
import type { Stand } from '@/model'
import { createDocumentation, documentationCounts, type DocumentationFormat, type StartObject } from './documentation'

const MIME_TYPES: Readonly<Record<DocumentationFormat, string>> = {
  html: 'text/html;charset=utf-8',
  markdown: 'text/markdown;charset=utf-8',
}

const FORMATS: readonly DocumentationFormat[] = ['html', 'markdown']

/** The embedded fonts for HTML, loaded on demand so they stay out of the main bundle. */
const loadFonts = () => import('./fonts').then((module) => module.DOCUMENT_FONTS)

/**
 * „Dokumentation erstellen“ in the detail column: opens the dialog with the Anzahlen of the Aufrufhülle and downloads
 * the file. „Abbrechen“ (and Esc) download nothing. With `example` (the Stand is the Beispiel) the file says
 * „Beispieldaten“ in its Kopf.
 */
export function DocumentationButton({ stand, start, example = false }: { stand: Stand; start: StartObject; example?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <FileDown aria-hidden />
          {de.documentation.create}
        </Button>
      </DialogTrigger>
      {open && <DocumentationDialogContent stand={stand} start={start} example={example} onDone={() => setOpen(false)} />}
    </Dialog>
  )
}

function DocumentationDialogContent({
  stand,
  start,
  example,
  onDone,
}: {
  stand: Stand
  start: StartObject
  example: boolean
  onDone: () => void
}) {
  const t = de.documentation.dialog
  // „ohne PCRs“ only exists for a Schema as Startobjekt.
  const [withoutPcrs, setWithoutPcrs] = useState(false)
  const counts = useMemo(() => documentationCounts(stand, start, { withoutPcrs }), [stand, start, withoutPcrs])
  const [format, setFormat] = useState<DocumentationFormat>('html')
  const formatLabel = useId()
  const download = async () => {
    const fonts = format === 'html' ? await loadFonts() : undefined
    const doc = createDocumentation(stand, { start, format, fonts, withoutPcrs, example })
    downloadFile(doc.content, doc.fileName, MIME_TYPES[format])
    onDone()
  }
  return (
    <DialogContent showCloseButton={false}>
      <DialogHeader>
        <DialogTitle>{t.title}</DialogTitle>
        <DialogDescription>{t.description(start.name)}</DialogDescription>
      </DialogHeader>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        <dt className="text-muted-foreground">{t.counts}</dt>
        <dd>
          <ul>
            <li>{t.schemas(counts.schemas)}</li>
            <li>{t.pcrs(counts.pcrs)}</li>
            <li>{t.missing(counts.missing)}</li>
          </ul>
        </dd>
        <dt className="text-muted-foreground" id={formatLabel}>
          {t.format}
        </dt>
        <dd>
          <RadioGroup
            aria-labelledby={formatLabel}
            value={format}
            onValueChange={(value) => setFormat(value as DocumentationFormat)}
            className="flex flex-wrap gap-x-4 gap-y-2"
          >
            {FORMATS.map((value) => (
              <Label key={value} className="font-normal">
                <RadioGroupItem value={value} />
                {t.formats[value]}
              </Label>
            ))}
          </RadioGroup>
        </dd>
        {start.kind === 'schema' && (
          <dd className="col-start-2">
            <Label className="font-normal">
              <Switch checked={withoutPcrs} onCheckedChange={setWithoutPcrs} />
              {t.withoutPcrs}
            </Label>
          </dd>
        )}
      </dl>
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="outline">{t.cancel}</Button>
        </DialogClose>
        <Button onClick={() => void download()}>
          <FileDown aria-hidden />
          {t.download}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
