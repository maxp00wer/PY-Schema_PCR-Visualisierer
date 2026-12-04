import type { Locator, Page } from '@playwright/test'
import type { Theme, ViewId } from './plan'

/** One screenshot just taken: the page still shows the view in this theme and width. */
export interface Shot {
  readonly page: Page
  /** The part of the page the view is about (the whole page for „start“). */
  readonly target: Locator
  readonly exportName: string
  readonly view: ViewId
  readonly theme: Theme
  readonly width: number
  /** Absolute path of the screenshot. */
  readonly file: string
}

/** A check run after each screenshot; returns its findings (empty: nothing found). Findings never fail the run. */
export type ViewCheck = (shot: Shot) => Promise<readonly string[]>

/** Checks run after every view (#38 adds the Überlauf-Erkennung here). */
export const viewChecks: readonly ViewCheck[] = []
