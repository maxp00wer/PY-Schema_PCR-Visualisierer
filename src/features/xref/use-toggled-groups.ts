import { useCallback, useState } from 'react'

/** Keys of the groups the user toggled away from the Startzustand, and the toggle. */
export function useToggledGroups(): [ReadonlySet<string>, (key: string) => void] {
  const [toggled, setToggled] = useState<ReadonlySet<string>>(new Set())
  const toggle = useCallback(
    (key: string) =>
      setToggled((current) => {
        const next = new Set(current)
        if (!next.delete(key)) next.add(key)
        return next
      }),
    [],
  )
  return [toggled, toggle]
}
