import type { ChangeKind } from './compare'

/** Hintergrundtönung per Änderungsart (design system); shared by the Änderungsliste, Gegenüberstellungen and diagram. */
export const CHANGE_TINT: Record<ChangeKind, string> = {
  unchanged: '',
  changed: 'bg-diff-changed-tint',
  added: 'bg-diff-added-tint',
  removed: 'bg-diff-removed-tint',
  noncomparable: 'bg-muted',
}
