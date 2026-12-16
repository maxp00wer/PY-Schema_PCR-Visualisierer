import { describe, expect, it } from 'vitest'
import { acceptPr, type AcceptPrDeps, type CommandResult, type RunOptions } from './accept-pr'

const SHA = '0123456789abcdef0123456789abcdef01234567'
const TMP = '/tmp/accept-pr-x'
const WORKTREE = `${TMP}/worktree`

type Responder = (opts: RunOptions) => CommandResult | Promise<CommandResult>
const ok = (stdout = ''): CommandResult => ({ code: 0, stdout, stderr: '' })
const fail = (stderr = '', code = 1): CommandResult => ({ code, stdout: '', stderr })

const prJson = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    number: 42,
    headRefOid: SHA,
    headRefName: 'factory/42',
    isCrossRepository: false,
    headRepositoryOwner: { login: 'maxp00wer' },
    ...over,
  })

/** A fake world: every command succeeds unless a responder overrides it (key: `cmd arg0 arg1 …`, prefix match). */
function world(responders: Record<string, Responder> = {}, { honorsAbort = true } = {}) {
  const calls: { line: string; opts: RunOptions }[] = []
  const logs: string[] = []
  const removedDirs: string[] = []
  let interrupt: (() => void) | undefined
  const defaults: Record<string, Responder> = {
    'gh auth status': () => ok(),
    'gh pr view': () => ok(prJson()),
    'git rev-parse FETCH_HEAD': () => ok(`${SHA}\n`),
  }
  const deps: AcceptPrDeps = {
    run: async (cmd, args, opts = {}) => {
      const line = [cmd, ...args].join(' ')
      calls.push({ line, opts })
      const all = { ...defaults, ...responders }
      const key = Object.keys(all)
        .filter((k) => line.startsWith(k))
        .sort((a, b) => b.length - a.length)[0]
      const result = Promise.resolve(key ? all[key](opts) : ok())
      const signal = opts.signal
      if (!honorsAbort || !signal) return result
      // Like the real runner: an aborted program is stopped and ends with 128 + SIGTERM.
      const stopped = new Promise<CommandResult>((resolve) => {
        if (signal.aborted) resolve(fail('', 143))
        signal.addEventListener('abort', () => resolve(fail('', 143)), { once: true })
      })
      return Promise.race([result, stopped])
    },
    makeTempDir: async () => TMP,
    removeDir: async (dir) => {
      removedDirs.push(dir)
    },
    log: (msg) => logs.push(msg),
    onInterrupt: (handler) => {
      interrupt = handler
      return () => {
        interrupt = undefined
      }
    },
  }
  return {
    deps,
    calls,
    lines: () => calls.map((c) => c.line),
    logs,
    output: () => logs.join('\n'),
    removedDirs,
    interrupt: () => interrupt?.(),
  }
}

describe('acceptPr: Aufruf', () => {
  it.each([[[]], [['abc']], [['0']], [['-3']], [['12x']], [['1', '2']]])(
    'rejects a missing or invalid number %j with a German message',
    async (args) => {
      const w = world()
      expect(await acceptPr(args, w.deps)).not.toBe(0)
      expect(w.output()).toMatch(/Nummer/)
      expect(w.output()).toMatch(/npm run accept:pr -- <Nummer>/)
      expect(w.calls).toEqual([])
    },
  )
})

describe('acceptPr: Pull Request ermitteln', () => {
  it('stops with a German message when gh is not logged in', async () => {
    const w = world({ 'gh auth status': () => fail('You are not logged into any GitHub hosts.') })
    expect(await acceptPr(['42'], w.deps)).not.toBe(0)
    expect(w.output()).toMatch(/gh ist nicht angemeldet.*gh auth login/)
    expect(w.lines()).toEqual(['gh auth status'])
  })

  it('stops with a German message when gh is not installed', async () => {
    const w = world({ 'gh auth status': () => fail('spawn gh ENOENT', 127) })
    expect(await acceptPr(['42'], w.deps)).not.toBe(0)
    expect(w.output()).toMatch(/gh .*nicht gefunden/)
  })

  it('stops with a German message when the PR does not exist', async () => {
    const w = world({ 'gh pr view': () => fail('GraphQL: Could not resolve to a PullRequest with the number of 4711.') })
    expect(await acceptPr(['4711'], w.deps)).not.toBe(0)
    expect(w.output()).toMatch(/Pull Request #4711 nicht gefunden/)
    expect(w.lines().some((l) => l.startsWith('git'))).toBe(false)
  })

  it('asks gh for the PR head and whether it comes from a fork', async () => {
    const w = world()
    await acceptPr(['42'], w.deps)
    const view = w.lines().find((l) => l.startsWith('gh pr view'))
    expect(view).toMatch(/^gh pr view 42 --json \S*headRefOid/)
    expect(view).toMatch(/isCrossRepository/)
  })

  it('rejects a PR from a fork before any worktree or install', async () => {
    const w = world({
      'gh pr view': () => ok(prJson({ isCrossRepository: true, headRepositoryOwner: { login: 'stranger' } })),
    })
    expect(await acceptPr(['42'], w.deps)).not.toBe(0)
    expect(w.output()).toMatch(/Fork.*stranger/)
    expect(w.lines()).toEqual(['gh auth status', expect.stringMatching(/^gh pr view 42/)])
    expect(w.removedDirs).toEqual([])
  })
})

const REMOVE = `git worktree remove --force ${WORKTREE}`
const PRUNE = 'git worktree prune'
/** The end of every run that started `git worktree add`. */
const CLEANUP = [REMOVE, PRUNE]

describe('acceptPr: Worktree und Läufe', () => {
  it('fetches the head, checks it out detached in a fresh temp folder and runs ci, accept:real, accept:real:ui there', async () => {
    const w = world()
    expect(await acceptPr(['42'], w.deps)).toBe(0)
    expect(w.lines().slice(2)).toEqual([
      'git fetch origin pull/42/head',
      'git rev-parse FETCH_HEAD',
      `git worktree add --detach ${WORKTREE} ${SHA}`,
      'npm ci',
      'npm run accept:real',
      'npm run accept:real:ui',
      ...CLEANUP,
    ])
    for (const c of w.calls.filter((c) => c.line.startsWith('npm'))) expect(c.opts.cwd).toBe(WORKTREE)
    // Git runs in the calling checkout (no cwd): it only adds a worktree, branch and files stay.
    for (const c of w.calls.filter((c) => c.line.startsWith('git'))) expect(c.opts.cwd).toBeUndefined()
    expect(w.lines().some((l) => /checkout|switch|reset/.test(l))).toBe(false)
    expect(w.removedDirs).toEqual([TMP])
  })

  it('names PR and commit at the start and at the end, at the end with both results', async () => {
    const w = world()
    await acceptPr(['42'], w.deps)
    expect(w.logs[0]).toContain('#42')
    expect(w.logs[0]).toContain(SHA)
    const end = w.logs.slice(-4).join('\n')
    expect(end).toContain('#42')
    expect(end).toContain(SHA)
    expect(end).toMatch(/accept:real: grün/)
    expect(end).toMatch(/accept:real:ui: grün/)
  })

  it.each([
    [0, 0, 0],
    [1, 0, 1],
    [0, 1, 1],
    [1, 1, 1],
  ])('accept:real exits %i, accept:real:ui exits %i → exit code %i', async (real, ui, expected) => {
    const w = world({
      'npm run accept:real:ui': () => (ui ? fail() : ok()),
      'npm run accept:real': () => (real ? fail() : ok()),
    })
    const code = await acceptPr(['42'], w.deps)
    expect(code === 0).toBe(expected === 0)
    expect(w.lines()).toContain('npm run accept:real:ui')
    expect(w.lines().slice(-2)).toEqual(CLEANUP)
    expect(w.removedDirs).toEqual([TMP])
    const end = w.logs.slice(-4).join('\n')
    expect(end).toMatch(real ? /accept:real: rot/ : /accept:real: grün/)
    expect(end).toMatch(ui ? /accept:real:ui: rot/ : /accept:real:ui: grün/)
  })

  it('starts accept:real:ui even when accept:real fails', async () => {
    const w = world({ 'npm run accept:real': () => fail('', 1), 'npm run accept:real:ui': () => ok() })
    await acceptPr(['42'], w.deps)
    expect(w.lines()).toContain('npm run accept:real:ui')
  })

  it('removes the worktree when a run throws', async () => {
    const w = world({
      'npm run accept:real:ui': () => {
        throw new Error('kaputt')
      },
    })
    expect(await acceptPr(['42'], w.deps)).not.toBe(0)
    expect(w.lines().slice(-2)).toEqual(CLEANUP)
    expect(w.removedDirs).toEqual([TMP])
  })

  it('removes the worktree and skips both runs when npm ci fails', async () => {
    const w = world({ 'npm ci': () => fail('', 1) })
    expect(await acceptPr(['42'], w.deps)).not.toBe(0)
    expect(w.lines()).not.toContain('npm run accept:real')
    expect(w.lines()).not.toContain('npm run accept:real:ui')
    expect(w.lines().slice(-2)).toEqual(CLEANUP)
    expect(w.removedDirs).toEqual([TMP])
    expect(w.output()).toMatch(/npm ci.*fehlgeschlagen/)
    expect(w.logs.slice(-4).join('\n')).toMatch(/accept:real: nicht gelaufen/)
  })

  it('stops with a German message before any worktree when fetching the head fails', async () => {
    const w = world({ 'git fetch': () => fail('fatal: could not read from remote') })
    expect(await acceptPr(['42'], w.deps)).not.toBe(0)
    expect(w.output()).toMatch(/Kopf von Pull Request #42 konnte nicht geholt werden/)
    expect(w.lines().some((l) => l.startsWith('npm'))).toBe(false)
    expect(w.lines().some((l) => l.startsWith('git worktree'))).toBe(false)
    expect(w.removedDirs).toEqual([])
  })

  it.each([
    ['git fetch', () => fail('fatal: could not read from remote')],
    ['git worktree add', () => fail('fatal: bad object')],
    ['git rev-parse FETCH_HEAD', () => ok('fedcba9876543210fedcba9876543210fedcba98\n')],
  ])('names PR, commit and both runs as not run at the end when %s goes wrong', async (cmd, responder) => {
    const w = world({ [cmd]: responder })
    expect(await acceptPr(['42'], w.deps)).toBe(1)
    expect(w.logs.slice(-4)).toEqual([
      `accept:pr: Pull Request #42, Commit ${SHA}`,
      '  accept:real: nicht gelaufen',
      '  accept:real:ui: nicht gelaufen',
      'Ergebnis: nicht grün.',
    ])
  })

  it('stops before any worktree when the PR got a new head after gh named it', async () => {
    const newer = 'fedcba9876543210fedcba9876543210fedcba98'
    const w = world({ 'git rev-parse FETCH_HEAD': () => ok(`${newer}\n`) })
    expect(await acceptPr(['42'], w.deps)).toBe(1)
    expect(w.output()).toContain(
      `Pull Request #42 hat inzwischen einen neuen Stand (${newer} statt ${SHA}). Bitte accept:pr erneut starten.`,
    )
    expect(w.lines().some((l) => l.startsWith('git worktree') || l.startsWith('npm'))).toBe(false)
    expect(w.removedDirs).toEqual([])
  })

  it('ends with a German message, exit code 1 and cleanup when something unexpected throws', async () => {
    const w = world({
      'git worktree add': () => {
        throw new TypeError('kaputt')
      },
    })
    expect(await acceptPr(['42'], w.deps)).toBe(1)
    expect(w.output()).toContain('Unerwarteter Fehler: kaputt')
    expect(w.lines().slice(-2)).toEqual(CLEANUP)
    expect(w.removedDirs).toEqual([TMP])
    expect(w.logs.slice(-4)).toEqual([
      `accept:pr: Pull Request #42, Commit ${SHA}`,
      '  accept:real: nicht gelaufen',
      '  accept:real:ui: nicht gelaufen',
      'Ergebnis: nicht grün.',
    ])
  })

  it('ends with a German message, exit code 1 and removes the temp folder when it cannot be created', async () => {
    const w = world()
    w.deps.makeTempDir = () => Promise.reject(new Error('ENOSPC: no space left on device'))
    expect(await acceptPr(['42'], w.deps)).toBe(1)
    expect(w.output()).toContain('Unerwarteter Fehler: ENOSPC: no space left on device')
    expect(w.lines().some((l) => l.startsWith('git worktree'))).toBe(false)
  })

  it('ends with a German message and exit code 1 when something throws before the PR is known', async () => {
    const w = world({
      'gh pr view': () => {
        throw new Error('kein Netz')
      },
    })
    expect(await acceptPr(['42'], w.deps)).toBe(1)
    expect(w.output()).toBe('Unerwarteter Fehler: kein Netz')
  })

  it('stops with a German message when the worktree cannot be created', async () => {
    const w = world({ 'git worktree add': () => fail('fatal: bad object') })
    expect(await acceptPr(['42'], w.deps)).not.toBe(0)
    expect(w.output()).toMatch(/Worktree.*konnte nicht angelegt werden/)
    expect(w.lines().some((l) => l.startsWith('npm'))).toBe(false)
    expect(w.lines().slice(-2)).toEqual(CLEANUP)
    expect(w.removedDirs).toEqual([TMP])
  })
})

describe('acceptPr: Abbruch mit Strg+C', () => {
  /** A command that only finishes when the test says so. */
  function pending() {
    let finish: (r: CommandResult) => void = () => {}
    let started: () => void = () => {}
    const startedP = new Promise<void>((r) => (started = r))
    const responder: Responder = () => {
      started()
      return new Promise<CommandResult>((r) => (finish = r))
    }
    return { responder, started: startedP, finish: (r: CommandResult) => finish(r) }
  }

  it.each(['npm ci', 'npm run accept:real'])('removes the worktree and exits non-zero on SIGINT during %s', async (cmd) => {
    const p = pending()
    const w = world({ [cmd]: p.responder })
    const result = acceptPr(['42'], w.deps)
    await p.started
    w.interrupt()
    const code = await result
    expect(code).not.toBe(0)
    expect(w.lines().slice(-2)).toEqual(CLEANUP)
    expect(w.removedDirs).toEqual([TMP])
    expect(w.output()).toMatch(/Abgebrochen/)
    // The stopped command reports late: nothing starts after the cleanup.
    p.finish(ok())
    await new Promise((r) => setTimeout(r, 0))
    expect(w.lines().slice(-2)).toEqual(CLEANUP)
  })

  it('stops the running command on SIGINT and waits until it has ended before removing anything', async () => {
    const p = pending()
    const w = world({ 'npm ci': p.responder }, { honorsAbort: false })
    const order: string[] = []
    let aborted = false
    const run = w.deps.run
    w.deps.run = (cmd, args, opts = {}) => {
      opts.signal?.addEventListener('abort', () => (aborted = true))
      return run(cmd, args, opts)
    }
    w.deps.removeDir = async (dir) => {
      order.push(`rm ${dir}`)
    }
    const result = acceptPr(['42'], w.deps)
    await p.started
    w.interrupt()
    await new Promise((r) => setTimeout(r, 10))
    // npm ci still writes into node_modules: nothing is removed yet.
    expect(aborted).toBe(true)
    expect(order).toEqual([])
    expect(w.lines()).not.toContain(REMOVE)
    p.finish(fail('', 130))
    expect(await result).toBe(130)
    expect(order).toEqual([`rm ${TMP}`])
    expect(w.lines().slice(-2)).toEqual(CLEANUP)
    expect(w.output()).toMatch(/Abgebrochen \(Strg\+C\)\./)
    expect(w.output()).not.toMatch(/Unerwarteter Fehler/)
  })

  it('keeps "Abgebrochen" and exit code 130 and still prunes when removing the temp folder fails', async () => {
    const p = pending()
    const w = world({ 'npm ci': p.responder })
    w.deps.removeDir = () => Promise.reject(new Error(`ENOTEMPTY: directory not empty, rmdir '${WORKTREE}/node_modules'`))
    const result = acceptPr(['42'], w.deps)
    await p.started
    w.interrupt()
    expect(await result).toBe(130)
    expect(w.output()).toMatch(/Abgebrochen \(Strg\+C\)\./)
    expect(w.output()).not.toMatch(/Unerwarteter Fehler/)
    expect(w.output()).toContain(`Warnung: Der temporäre Ordner ${TMP} konnte nicht entfernt werden (ENOTEMPTY`)
    expect(w.lines().slice(-2)).toEqual(CLEANUP)
  })

  it('keeps the result of both runs when removing the temp folder fails after a normal run', async () => {
    const w = world()
    w.deps.removeDir = () => Promise.reject(new Error('EBUSY'))
    expect(await acceptPr(['42'], w.deps)).toBe(0)
    expect(w.output()).toContain(`Warnung: Der temporäre Ordner ${TMP} konnte nicht entfernt werden (EBUSY)`)
    expect(w.logs.at(-1)).toBe('Ergebnis: beide Läufe grün.')
  })

  it('removes and prunes the worktree on SIGINT during git worktree add, after removing the temp folder', async () => {
    const p = pending()
    const w = world({ 'git worktree add': p.responder })
    const order: string[] = []
    const run = w.deps.run
    w.deps.run = async (cmd, args, opts) => {
      order.push([cmd, ...args].join(' '))
      return run(cmd, args, opts)
    }
    w.deps.removeDir = async (dir) => {
      order.push(`rm ${dir}`)
      w.removedDirs.push(dir)
    }
    const result = acceptPr(['42'], w.deps)
    await p.started
    w.interrupt()
    expect(await result).toBe(130)
    expect(w.output()).toMatch(/Abgebrochen/)
    // Prune last: it drops the entry of a worktree whose folder is gone.
    expect(order.slice(-3)).toEqual([REMOVE, `rm ${TMP}`, PRUNE])
    p.finish(ok())
    await new Promise((r) => setTimeout(r, 0))
    expect(w.lines().some((l) => l.startsWith('npm'))).toBe(false)
  })

  it('removes the temp folder that is created while SIGINT comes, and starts nothing after it', async () => {
    let created: () => void = () => {}
    let started: () => void = () => {}
    const startedP = new Promise<void>((r) => (started = r))
    const w = world()
    w.deps.makeTempDir = () =>
      new Promise<string>((resolve) => {
        started()
        created = () => resolve(TMP)
      })
    const result = acceptPr(['42'], w.deps)
    await startedP
    w.interrupt()
    created()
    expect(await result).toBe(130)
    expect(w.removedDirs).toEqual([TMP])
    expect(w.lines().some((l) => l.startsWith('git worktree add') || l.startsWith('npm'))).toBe(false)
  })

  it('exits non-zero on SIGINT before the worktree exists, without leaving anything behind', async () => {
    const p = pending()
    const w = world({ 'git fetch': p.responder })
    const result = acceptPr(['42'], w.deps)
    await p.started
    w.interrupt()
    expect(await result).not.toBe(0)
    p.finish(ok())
    await new Promise((r) => setTimeout(r, 0))
    expect(w.lines().some((l) => l.startsWith('git worktree add'))).toBe(false)
    expect(w.removedDirs).toEqual([])
  })

  it('unregisters its SIGINT handler when done', async () => {
    const w = world()
    let registered = 0
    const onInterrupt = w.deps.onInterrupt
    w.deps.onInterrupt = (h) => {
      registered++
      const off = onInterrupt(h)
      return () => {
        registered--
        off()
      }
    }
    await acceptPr(['42'], w.deps)
    expect(registered).toBe(0)
  })
})

describe('acceptPr: Haken für die Schritte um die Läufe', () => {
  it('passes the environment from uiEnv to accept:real:ui only', async () => {
    const w = world()
    const deps = { ...w.deps, hooks: { uiEnv: async () => ({ ACCEPT_UI_PORT: '4999' }) } }
    await acceptPr(['42'], deps)
    const ui = w.calls.find((c) => c.line === 'npm run accept:real:ui')
    expect(ui?.opts.env).toEqual({ ACCEPT_UI_PORT: '4999' })
    expect(w.calls.find((c) => c.line === 'npm run accept:real')?.opts.env).toBeUndefined()
  })

  it('counts a failing uiEnv as a red UI run and still cleans up', async () => {
    const w = world()
    const deps = { ...w.deps, hooks: { uiEnv: () => Promise.reject(new Error('Kein freier Port gefunden.')) } }
    expect(await acceptPr(['42'], deps)).not.toBe(0)
    expect(w.lines()).not.toContain('npm run accept:real:ui')
    expect(w.output()).toMatch(/Kein freier Port gefunden/)
    expect(w.lines().slice(-2)).toEqual(CLEANUP)
  })

  it('calls afterRuns with worktree and results before the worktree is removed, also when a run is red', async () => {
    const w = world({ 'npm run accept:real:ui': () => fail() })
    const seen: unknown[] = []
    const deps = {
      ...w.deps,
      hooks: {
        afterRuns: async (ctx: unknown) => {
          seen.push(ctx, w.lines().includes(REMOVE))
        },
      },
    }
    await acceptPr(['42'], deps)
    expect(seen).toEqual([
      { number: 42, sha: SHA, worktree: WORKTREE, results: { real: 'grün', ui: 'rot (Exit-Code 1)' } },
      false,
    ])
  })
})
