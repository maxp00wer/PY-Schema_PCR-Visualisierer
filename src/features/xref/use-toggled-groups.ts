import { useCallback, useState } from 'react'

/**
 * Open state of the groups of one Fundstellenliste. The Startzustand (`expanded`) is decided when the list opens
 * (the component mounts for its item) and stays for later renders, also when an added export changes the line count;
 * so a group the user toggled keeps its meaning. Returns whether a group is open, and the toggle.
 */
export function useToggledGroups(expanded: boolean): [(key: string) => boolean, (key: string) => void] {
  const [startExpanded] = useState(expanded)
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
  const isOpen = (key: string) => startExpanded !== toggled.has(key)
  return [isOpen, toggle]
}
