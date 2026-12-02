import { useCallback, useRef, useState } from 'react'
import { toast } from 'sonner'
import { de } from '@/i18n/de'
import { emptyStand, type Stand } from '@/model'
import { loadFiles } from './load-files'

/**
 * Holds the current Stand in React state (never persisted) and adds files
 * to it, reporting a summary toast and one error toast per rejected file.
 */
export function useImport() {
  const [stand, setStand] = useState<Stand>(emptyStand)
  const latest = useRef(stand)
  const queue = useRef(Promise.resolve())

  const addFiles = useCallback((files: readonly File[]) => {
    queue.current = queue.current.then(async () => {
      const { stand: next, outcomes } = await loadFiles(latest.current, files)
      latest.current = next
      setStand(next)
      for (const { fileName, result } of outcomes) {
        if (result.status === 'rejected') {
          toast.error(de.import.rejected(fileName), { description: de.import.reasons[result.reason] })
        } else if (result.status === 'read-error') {
          toast.error(de.import.rejected(fileName), { description: de.import.readError })
        }
      }
      if (outcomes.some((o) => o.result.status === 'accepted')) {
        toast.success(
          de.import.summary({
            exports: next.exports.length,
            schemas: next.schemas.size,
            pcrs: next.pcrs.size,
            diagnoses: next.diagnoses.length,
          }),
        )
      }
    })
  }, [])

  const reset = useCallback(() => {
    latest.current = emptyStand()
    setStand(latest.current)
  }, [])

  return { stand, addFiles, reset }
}
