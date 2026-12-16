import { join } from 'node:path'

/**
 * `npm run accept:pr -- <Nummer>`: checks the pushed head of a pull request locally. A detached Git worktree in a fresh
 * temp folder gets `npm ci`, then `accept:real` and `accept:real:ui`; the calling checkout keeps branch and files.
 * Everything outside (gh, git, npm, file system, Strg+C) comes in through {@link AcceptPrDeps}, so tests need neither
 * network nor a real PR. The CLI entry is `scripts/accept-pr.ts`.
 */

export interface CommandResult {
  readonly code: number
  readonly stdout: string
  readonly stderr: string
}

export interface RunOptions {
  /** Working directory; default: the calling checkout. */
  readonly cwd?: string
  /** Extra environment variables on top of the current environment. */
  readonly env?: Readonly<Record<string, string>>
  /** Show the output live instead of capturing it (npm). */
  readonly inherit?: boolean
  /** When aborted (Strg+C), the runner stops the program; the promise still settles only once it has ended. */
  readonly signal?: AbortSignal
}

/** What the checked PR looks like to the hooks. */
export interface PrRunContext {
  readonly number: number
  readonly sha: string
  /** The detached worktree on the PR head. */
  readonly worktree: string
}

/** Optional steps around the runs (#101: free port for the UI run, copying the screenshots). */
export interface AcceptPrHooks {
  /** Extra environment for `accept:real:ui`. Throwing counts as a red UI run (with the error as message). */
  uiEnv?(ctx: PrRunContext): Promise<Readonly<Record<string, string>>>
  /** After both runs, before the worktree is removed; also when a run was red. Errors are logged, not fatal. */
  afterRuns?(ctx: PrRunContext & { readonly results: RunResults }): Promise<void>
}

export interface AcceptPrDeps {
  /** Runs a program. A program that does not exist yields {@link NOT_FOUND}. */
  run(cmd: string, args: readonly string[], opts?: RunOptions): Promise<CommandResult>
  makeTempDir(): Promise<string>
  removeDir(dir: string): Promise<void>
  log(msg: string): void
  /** Registers a handler for Strg+C; returns the function that unregisters it. */
  onInterrupt(handler: () => void): () => void
  readonly hooks?: AcceptPrHooks
}

/** Exit code of the runner when the program does not exist (as in a shell). */
export const NOT_FOUND = 127
/** Exit code after Strg+C (as in a shell: 128 + SIGINT). */
export const INTERRUPTED = 130

export type Verdict = 'grün' | `rot (Exit-Code ${number})` | 'nicht gelaufen'
export interface RunResults {
  readonly real: Verdict
  readonly ui: Verdict
}

const USAGE = 'Aufruf: npm run accept:pr -- <Nummer>'

class Interrupted extends Error {}

export async function acceptPr(args: readonly string[], deps: AcceptPrDeps): Promise<number> {
  if (args.length !== 1 || !/^[1-9]\d*$/.test(args[0])) {
    deps.log(
      args.length === 0
        ? `Die Nummer des Pull Requests fehlt. ${USAGE}`
        : `Ungültige Nummer des Pull Requests: ${args.join(' ')}. ${USAGE}`,
    )
    return 1
  }

  let interrupt: () => void = () => {}
  let isInterrupted = false
  const abort = new AbortController()
  const interrupted = new Promise<never>((_, reject) => {
    interrupt = () => {
      isInterrupted = true
      abort.abort()
      reject(new Interrupted())
    }
  })
  // Avoids an unhandled rejection when Strg+C comes while nothing is waiting on it.
  interrupted.catch(() => {})
  const off = deps.onInterrupt(() => interrupt())
  const pending = new Set<Promise<unknown>>()
  const guard: Guard = {
    signal: abort.signal,
    race: (promise) => {
      const settled = promise.then(
        () => {},
        () => {},
      )
      pending.add(settled)
      void settled.then(() => pending.delete(settled))
      return Promise.race([interrupted, promise])
    },
    stopIfInterrupted: () => {
      if (isInterrupted) throw new Interrupted()
    },
    settle: async () => {
      while (pending.size > 0) await Promise.all(pending)
    },
  }

  try {
    return await check(deps, Number(args[0]), guard)
  } catch (error) {
    if (error instanceof Interrupted) {
      // Programs started before Strg+C (e.g. before the worktree existed) end before the process exits.
      await guard.settle()
      deps.log('Abgebrochen (Strg+C).')
      return INTERRUPTED
    }
    deps.log(unexpected(error))
    return 1
  } finally {
    off()
  }
}

interface Guard {
  /** Aborted on Strg+C: tells the runner to stop the running program. */
  readonly signal: AbortSignal
  /** Waits for `promise` unless Strg+C comes first. The promise is still tracked until it settles. */
  race<T>(promise: Promise<T>): Promise<T>
  /** Waits until every promise given to {@link race} has settled, also those Strg+C left behind. */
  settle(): Promise<void>
  /** Throws {@link Interrupted} if Strg+C came: after that nothing new starts. */
  stopIfInterrupted(): void
}

const NOT_RUN: RunResults = { real: 'nicht gelaufen', ui: 'nicht gelaufen' }

async function check(raw: AcceptPrDeps, number: number, guard: Guard): Promise<number> {
  // Every command races against Strg+C and does not start after it, except the cleanup, which uses `raw` and must
  // finish.
  const deps: AcceptPrDeps = {
    ...raw,
    run: (cmd, args, opts) => {
      guard.stopIfInterrupted()
      return guard.race(raw.run(cmd, args, { ...opts, signal: guard.signal }))
    },
  }
  const pr = await findPr(number, deps)
  if (typeof pr === 'string') {
    deps.log(pr)
    return 1
  }
  const title = `accept:pr: Pull Request #${pr.number}, Commit ${pr.sha}`
  deps.log(`${title}${pr.branch ? ` (${pr.branch})` : ''}`)

  let results = NOT_RUN
  try {
    results = await inWorktree(deps, raw, pr, guard)
  } catch (error) {
    if (error instanceof Interrupted) throw error
    deps.log(unexpected(error))
  }

  const green = results.real === 'grün' && results.ui === 'grün'
  deps.log(title)
  deps.log(`  accept:real: ${results.real}`)
  deps.log(`  accept:real:ui: ${results.ui}`)
  deps.log(green ? 'Ergebnis: beide Läufe grün.' : 'Ergebnis: nicht grün.')
  return green ? 0 : 1
}

/** Fetches the PR head, runs everything in a detached worktree on it and removes worktree and temp folder again. */
async function inWorktree(deps: AcceptPrDeps, raw: AcceptPrDeps, pr: PrHead, guard: Guard): Promise<RunResults> {
  const fetch = await deps.run('git', ['fetch', 'origin', `pull/${pr.number}/head`])
  if (fetch.code !== 0) {
    deps.log(`Der Kopf von Pull Request #${pr.number} konnte nicht geholt werden (git fetch: ${fetch.stderr.trim()}).`)
    return NOT_RUN
  }
  // gh named the head a moment ago; a push in between would put another commit under the checked name.
  const fetched = (await deps.run('git', ['rev-parse', 'FETCH_HEAD'])).stdout.trim()
  if (fetched !== pr.sha) {
    deps.log(
      `Pull Request #${pr.number} hat inzwischen einen neuen Stand (${fetched || 'unbekannt'} statt ${pr.sha}). ` +
        'Bitte accept:pr erneut starten.',
    )
    return NOT_RUN
  }

  // Not raced against Strg+C: the folder must exist to be removed again, and mkdtemp is quick.
  const tmp = await raw.makeTempDir()
  const worktree = join(tmp, 'worktree')
  const ctx: PrRunContext = { number: pr.number, sha: pr.sha, worktree }
  let added: 'no' | 'started' | 'yes' = 'no'
  try {
    guard.stopIfInterrupted()
    added = 'started'
    const add = await deps.run('git', ['worktree', 'add', '--detach', worktree, pr.sha])
    if (add.code !== 0) {
      deps.log(`Der Worktree für Commit ${pr.sha} konnte nicht angelegt werden (git: ${add.stderr.trim()}).`)
      return NOT_RUN
    }
    added = 'yes'
    const results = await runAll(deps, ctx)
    if (deps.hooks?.afterRuns) {
      try {
        await guard.race(deps.hooks.afterRuns({ ...ctx, results }))
      } catch (error) {
        if (error instanceof Interrupted) throw error
        deps.log(`Warnung: ${message(error)}`)
      }
    }
    return results
  } finally {
    // After Strg+C the interrupted program (e.g. `npm ci`) may still be writing into the worktree: removing it now
    // would fail with ENOTEMPTY. The runner stops it (signal), and the cleanup waits until it has ended.
    await guard.settle()
    // Also after a failed or interrupted `git worktree add`: it may have registered the worktree already.
    if (added !== 'no') {
      const remove = await quietly(raw.run('git', ['worktree', 'remove', '--force', worktree]))
      if (added === 'yes' && remove.code !== 0) {
        raw.log(`Warnung: Worktree ${worktree} konnte nicht entfernt werden (${remove.stderr.trim()}).`)
      }
    }
    try {
      await raw.removeDir(tmp)
    } catch (error) {
      // Not fatal: the result of the runs (or "Abgebrochen") stays, and the prune below still happens.
      raw.log(`Warnung: Der temporäre Ordner ${tmp} konnte nicht entfernt werden (${message(error)}).`)
    }
    // After the folder is gone: drops the entry of a worktree that `remove` did not get (add still running).
    if (added !== 'no') await quietly(raw.run('git', ['worktree', 'prune']))
  }
}

/** A cleanup command that throws counts as failed, so the rest of the cleanup still happens. */
const quietly = (promise: Promise<CommandResult>): Promise<CommandResult> =>
  promise.catch((error: unknown) => ({ code: 1, stdout: '', stderr: message(error) }))

const unexpected = (error: unknown) => `Unerwarteter Fehler: ${message(error)}`

/** `npm ci`, then `accept:real` and `accept:real:ui` in the worktree; the UI run also when `accept:real` is red. */
async function runAll(deps: AcceptPrDeps, ctx: PrRunContext): Promise<RunResults> {
  const opts = { cwd: ctx.worktree, inherit: true }
  const ci = await step(deps, 'npm', ['ci'], opts)
  if (ci !== 0) {
    deps.log(`npm ci ist im Worktree fehlgeschlagen (Exit-Code ${ci}). accept:real und accept:real:ui laufen nicht.`)
    return { real: 'nicht gelaufen', ui: 'nicht gelaufen' }
  }
  const real = verdict(await step(deps, 'npm', ['run', 'accept:real'], opts))
  let env: Readonly<Record<string, string>> | undefined
  try {
    env = deps.hooks?.uiEnv && (await deps.hooks.uiEnv(ctx))
  } catch (error) {
    if (error instanceof Interrupted) throw error
    deps.log(message(error))
    return { real, ui: verdict(1) }
  }
  const ui = verdict(await step(deps, 'npm', ['run', 'accept:real:ui'], env ? { ...opts, env } : opts))
  return { real, ui }
}

const verdict = (code: number): Verdict => (code === 0 ? 'grün' : `rot (Exit-Code ${code})`)
const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** Runs one step; a runner that throws counts as a failed step, so the next step and the cleanup still happen. */
async function step(deps: AcceptPrDeps, cmd: string, args: readonly string[], opts: RunOptions): Promise<number> {
  try {
    return (await deps.run(cmd, args, opts)).code
  } catch (error) {
    if (error instanceof Interrupted) throw error
    deps.log(`${cmd} ${args.join(' ')} ist abgebrochen: ${message(error)}`)
    return 1
  }
}

interface PrHead {
  readonly number: number
  readonly sha: string
  readonly branch: string
}

/** The head of PR `number`, or a German message why it cannot be checked. Rejects forks: their code is not ours. */
async function findPr(number: number, deps: AcceptPrDeps): Promise<PrHead | string> {
  const auth = await deps.run('gh', ['auth', 'status'])
  if (auth.code === NOT_FOUND) return 'Das GitHub-Kommandozeilenwerkzeug gh wurde nicht gefunden. Bitte installieren.'
  if (auth.code !== 0) return 'gh ist nicht angemeldet. Bitte zuerst `gh auth login` ausführen.'

  const fields = 'number,headRefOid,headRefName,isCrossRepository,headRepositoryOwner'
  const view = await deps.run('gh', ['pr', 'view', String(number), '--json', fields])
  if (view.code !== 0) {
    const detail = view.stderr.trim()
    return `Pull Request #${number} nicht gefunden${detail ? ` (gh: ${detail})` : ''}.`
  }
  let data: {
    headRefOid?: unknown
    headRefName?: unknown
    isCrossRepository?: unknown
    headRepositoryOwner?: { login?: unknown } | null
  }
  try {
    data = JSON.parse(view.stdout)
  } catch {
    return `Die Antwort von gh zu Pull Request #${number} ist kein gültiges JSON.`
  }
  // Only an explicit `false` counts as "not a fork": anything else is not run.
  if (data.isCrossRepository !== false) {
    const owner = typeof data.headRepositoryOwner?.login === 'string' ? data.headRepositoryOwner.login : 'unbekannt'
    return (
      `Pull Request #${number} kommt aus einem Fork (${owner}) und wird nicht geprüft: ` +
      'Das Skript würde fremden Code lokal ausführen.'
    )
  }
  if (typeof data.headRefOid !== 'string' || !/^[0-9a-f]{40}$/.test(data.headRefOid)) {
    return `gh nennt für Pull Request #${number} keinen gültigen Commit.`
  }
  return { number, sha: data.headRefOid, branch: typeof data.headRefName === 'string' ? data.headRefName : '' }
}
