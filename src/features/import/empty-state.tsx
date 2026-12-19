import { FileText, FlaskConical, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { de } from '@/i18n/de'
import { ExportGuide, FeedbackNote } from './export-guide'
import { FilePickerButton } from './file-picker-button'

/** Centre of the empty Stand: drop field look, file selection, „Beispiel laden“, privacy notes, export guide and Feedback-Satz. */
export function EmptyState({ onFiles, onLoadExample }: { onFiles: (files: File[]) => void; onLoadExample: () => void }) {
  return (
    <div className="flex max-w-md flex-col items-center gap-3 rounded-lg border-2 border-dashed p-6 text-center sm:p-10">
      <FileText className="size-8 text-muted-foreground" aria-hidden />
      <h2 className="text-base font-medium">{de.emptyState.title}</h2>
      <FilePickerButton onFiles={onFiles}>
        <Upload aria-hidden />
        {de.emptyState.pickFiles}
      </FilePickerButton>
      <p className="text-sm text-muted-foreground">{de.emptyState.hint}</p>
      <p className="text-sm text-muted-foreground">{de.emptyState.noStorage}</p>
      <div className="mt-2 flex flex-col items-center gap-2 border-t pt-4">
        <p className="text-sm text-muted-foreground">{de.emptyState.exampleHint}</p>
        <Button variant="outline" onClick={onLoadExample}>
          <FlaskConical aria-hidden />
          {de.emptyState.loadExample}
        </Button>
      </div>
      <div className="mt-2 flex w-full flex-col gap-3 border-t pt-4">
        <ExportGuide />
        <FeedbackNote />
      </div>
    </div>
  )
}
