import { useMemo, useState } from 'react'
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
import { de } from '@/i18n/de'
import { downloadFile } from '@/lib/download'
import type { Stand } from '@/model'
import { createDocumentation, documentationCounts, type StartObject } from './documentation'

const MIME_TYPES = { markdown: 'text/markdown;charset=utf-8' } as const

/**
 * „Dokumentation erstellen“ in the detail column: opens the dialog with the Anzahlen of the Aufrufhülle and downloads
 * the file. „Abbrechen“ (and Esc) download nothing.
 */
export function DocumentationButton({ stand, start }: { stand: Stand; start: StartObject }) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <FileDown aria-hidden />
          {de.documentation.create}
        </Button>
      </DialogTrigger>
      {open && <DocumentationDialogContent stand={stand} start={start} onDone={() => setOpen(false)} />}
    </Dialog>
  )
}

function DocumentationDialogContent({ stand, start, onDone }: { stand: Stand; start: StartObject; onDone: () => void }) {
  const t = de.documentation.dialog
  const counts = useMemo(() => documentationCounts(stand, start), [stand, start])
  const download = () => {
    const doc = createDocumentation(stand, { start, format: 'markdown' })
    downloadFile(doc.content, doc.fileName, MIME_TYPES.markdown)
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
        <dt className="text-muted-foreground">{t.format}</dt>
        <dd>{t.markdown}</dd>
      </dl>
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="outline">{t.cancel}</Button>
        </DialogClose>
        <Button onClick={download}>
          <FileDown aria-hidden />
          {t.download}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
