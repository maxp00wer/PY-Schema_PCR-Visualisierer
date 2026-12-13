import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { de } from '@/i18n/de'
import type { StandSide } from './compare'

/**
 * Zielabfrage (Vergleich): asks which Stand the added or dropped files go to. Open while `files` are pending;
 * „Abbrechen“ (and Escape) loads nothing.
 */
export function TargetDialog({
  files,
  onChoose,
  onCancel,
}: {
  files: readonly File[] | undefined
  onChoose: (target: StandSide) => void
  onCancel: () => void
}) {
  return (
    <AlertDialog open={files !== undefined} onOpenChange={(open) => !open && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{de.targetDialog.title}</AlertDialogTitle>
          <AlertDialogDescription>{de.targetDialog.description(files?.length ?? 0)}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{de.targetDialog.cancel}</AlertDialogCancel>
          <AlertDialogAction variant="outline" onClick={() => onChoose('base')}>
            {de.targetDialog.base}
          </AlertDialogAction>
          <AlertDialogAction onClick={() => onChoose('compare')}>{de.targetDialog.compare}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
