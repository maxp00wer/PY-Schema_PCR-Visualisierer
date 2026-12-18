import { copyFile, mkdir, readdir, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { DEFAULT_UI_PORT, FRESH_SERVER_ENV, UI_PORT_ENV } from '../accept-ui-env.ts'
import type { AcceptPrHooks } from './accept-pr.ts'

/**
 * The steps of `accept:pr` around `accept:real:ui` (#101): a port on which no server listens yet, so the UI run checks
 * the worktree's dev server and not a foreign one, and copying the screenshots into the calling checkout.
 */

/** Looking at local ports; injected so tests need no real network. */
export interface PortProbe {
  /**
   * Whether nothing listens on `port`, neither on 127.0.0.1 (where the dev server listens) nor on ::1: a server on
   * `localhost` may have taken only one of them.
   */
  isFree(port: number): Promise<boolean>
  /** A port the system currently hands out as free. */
  freePort(): Promise<number>
}

/** Errors meaning the address family is missing on this machine (no IPv6), not that the port is taken. */
const NO_ADDRESS = ['EADDRNOTAVAIL', 'EAFNOSUPPORT']

/**
 * Listens briefly on `host`:`port` (0: any) and returns the port it got, `undefined` if it is taken, or `null` if
 * `host` does not exist on this machine.
 */
function tryListen(port: number, host: string): Promise<number | undefined | null> {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.once('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'EADDRINUSE' || error.code === 'EACCES') resolve(undefined)
      else if (NO_ADDRESS.includes(error.code ?? '')) resolve(null)
      else reject(error)
    })
    server.listen({ port, host, exclusive: true }, () => {
      const address = server.address()
      server.close(() => resolve(typeof address === 'object' && address ? address.port : undefined))
    })
  })
}

/** The real {@link PortProbe}: tries to listen on 127.0.0.1 and ::1 itself; ::1 is skipped without IPv6. */
export const localPorts: PortProbe = {
  isFree: async (port) => {
    if ((await tryListen(port, '127.0.0.1')) !== port) return false
    const v6 = await tryListen(port, '::1')
    return v6 === port || v6 === null
  },
  freePort: async () => {
    const port = await tryListen(0, '127.0.0.1')
    if (typeof port !== 'number') throw new Error('Das System hat keinen freien Port vergeben.')
    return port
  },
}

/** How many ports the system may offer before the UI run is given up. */
const ATTEMPTS = 3

/**
 * The port for `accept:real:ui`: {@link DEFAULT_UI_PORT} if nothing listens there, else a free one. Each offered port is
 * checked again; throws a German message when none is free, so the UI run never lands on a foreign server.
 */
export async function chooseUiPort(probe: PortProbe, log: (msg: string) => void): Promise<number> {
  if (await probe.isFree(DEFAULT_UI_PORT)) return DEFAULT_UI_PORT
  for (let i = 0; i < ATTEMPTS; i++) {
    let port: number
    try {
      port = await probe.freePort()
    } catch {
      break
    }
    if (port !== DEFAULT_UI_PORT && (await probe.isFree(port))) {
      log(`Port ${DEFAULT_UI_PORT} ist belegt (läuft dort schon ein Server?). accept:real:ui nutzt stattdessen Port ${port}.`)
      return port
    }
  }
  throw new Error(
    `Port ${DEFAULT_UI_PORT} ist belegt und es ließ sich kein freier Port für accept:real:ui finden. ` +
      'accept:real:ui läuft nicht, damit kein fremder Server geprüft wird.',
  )
}

/** Folder of the screenshots, in the worktree as in the calling checkout (`scripts/paths.ts`, gitignored). */
const SCREENSHOTS = 'accept-screenshots'

/**
 * Copies the screenshots of `accept:real:ui` and the downloaded HTML file of the Dokumentation from the worktree to
 * `accept-screenshots/pr-<Nummer>/` in the calling checkout `root`, replacing an earlier version of that folder. Only the
 * PNGs and HTML files of the screenshot folder: the real exports (`fixtures/private/`) stay where they are. Without
 * either an earlier folder is left as it is.
 */
export async function copyScreenshots(
  { worktree, root, number }: { readonly worktree: string; readonly root: string; readonly number: number },
  log: (msg: string) => void,
): Promise<void> {
  const from = join(worktree, SCREENSHOTS)
  const names = (await readdir(from, { withFileTypes: true }).catch(() => [])).filter((f) => f.isFile()).map((f) => f.name)
  const pngs = names.filter((f) => f.endsWith('.png'))
  const htmls = names.filter((f) => f.endsWith('.html'))
  if (pngs.length + htmls.length === 0) {
    log(`Keine Screenshots entstanden; ${SCREENSHOTS}/pr-${number}/ bleibt unverändert.`)
    return
  }
  const to = join(root, SCREENSHOTS, `pr-${number}`)
  await rm(to, { recursive: true, force: true })
  await mkdir(to, { recursive: true })
  for (const f of [...pngs, ...htmls]) await copyFile(join(from, f), join(to, f))
  const html = htmls.length > 0 ? ` und HTML-Dateien der Dokumentation (${htmls.length})` : ''
  log(`Screenshots (${pngs.length})${html} liegen in ${to}.`)
}

/** The hooks of {@link acceptPr}: a free port for `accept:real:ui`, then screenshots and HTML file into `root` (calling checkout). */
export function uiRunHooks({
  root,
  probe,
  log,
}: {
  readonly root: string
  readonly probe: PortProbe
  readonly log: (msg: string) => void
}): AcceptPrHooks {
  return {
    uiEnv: async () => ({ [UI_PORT_ENV]: String(await chooseUiPort(probe, log)), [FRESH_SERVER_ENV]: '1' }),
    afterRuns: ({ worktree, number }) => copyScreenshots({ worktree, root, number }, log),
  }
}
