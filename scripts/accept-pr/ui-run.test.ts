import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { acceptPr, type AcceptPrDeps, type RunOptions } from './accept-pr'
import { chooseUiPort, copyScreenshots, localPorts, uiRunHooks, type PortProbe } from './ui-run'

/** A fake network: `busy` ports are taken, `free()` hands out the given ports in turn. */
function net(busy: number[], offers: number[] = []): PortProbe {
  const queue = [...offers]
  return {
    isFree: async (port) => !busy.includes(port),
    freePort: async () => {
      const port = queue.shift()
      if (port === undefined) throw new Error('keiner mehr')
      return port
    },
  }
}

describe('chooseUiPort', () => {
  it('keeps 4183 when nothing listens there', async () => {
    const logs: string[] = []
    expect(await chooseUiPort(net([]), (m) => logs.push(m))).toBe(4183)
    expect(logs).toEqual([])
  })

  it('takes a free port when 4183 is busy and says so', async () => {
    const logs: string[] = []
    expect(await chooseUiPort(net([4183], [51234]), (m) => logs.push(m))).toBe(51234)
    expect(logs).toEqual([
      'Port 4183 ist belegt (läuft dort schon ein Server?). accept:real:ui nutzt stattdessen Port 51234.',
    ])
  })

  it('skips an offered port that is taken again by the time it is checked', async () => {
    expect(await chooseUiPort(net([4183, 51234], [51234, 51235]), () => {})).toBe(51235)
  })

  it('aborts with a German message when no free port can be guaranteed', async () => {
    await expect(chooseUiPort(net([4183, 1, 2, 3], [1, 2, 3]), () => {})).rejects.toThrow(
      'Port 4183 ist belegt und es ließ sich kein freier Port für accept:real:ui finden. ' +
        'accept:real:ui läuft nicht, damit kein fremder Server geprüft wird.',
    )
  })

  it('aborts the same way when the system hands out no port at all', async () => {
    await expect(chooseUiPort(net([4183]), () => {})).rejects.toThrow(/kein freier Port für accept:real:ui/)
  })
})

describe('copyScreenshots', () => {
  const dirs: string[] = []
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
  })
  /** A fresh folder with the given files (relative paths). */
  function folder(files: string[] = []) {
    const dir = mkdtempSync(join(tmpdir(), 'ui-run-test-'))
    dirs.push(dir)
    for (const f of files) {
      mkdirSync(dirname(join(dir, f)), { recursive: true })
      writeFileSync(join(dir, f), f)
    }
    return dir
  }

  it('replaces an earlier accept-screenshots/pr-<Nummer>/, so no old files remain', async () => {
    const worktree = folder(['accept-screenshots/D000__start__hell__1440px.png'])
    const root = folder(['accept-screenshots/pr-42/alt.png', 'accept-screenshots/pr-7/anderer.png'])
    const logs: string[] = []
    await copyScreenshots({ worktree, root, number: 42 }, (m) => logs.push(m))
    expect(readdirSync(join(root, 'accept-screenshots/pr-42'))).toEqual(['D000__start__hell__1440px.png'])
    expect(readdirSync(join(root, 'accept-screenshots/pr-7'))).toEqual(['anderer.png'])
    expect(logs).toEqual([`Screenshots (1) liegen in ${join(root, 'accept-screenshots', 'pr-42')}.`])
  })

  it('copies only the screenshots, not the real exports', async () => {
    const worktree = folder(['accept-screenshots/a.png', 'fixtures/private/D000.txt'])
    const root = folder()
    await copyScreenshots({ worktree, root, number: 42 }, () => {})
    expect(readdirSync(root)).toEqual(['accept-screenshots'])
    expect(readdirSync(join(root, 'accept-screenshots/pr-42'))).toEqual(['a.png'])
  })

  it('copies the HTML file of the Dokumentation with the screenshots, not the real exports or other files', async () => {
    const worktree = folder([
      'accept-screenshots/D000__start__hell__1440px.png',
      'accept-screenshots/D000__dokumentation.html',
      'accept-screenshots/notiz.txt',
      'fixtures/private/D000.txt',
    ])
    const root = folder()
    const logs: string[] = []
    await copyScreenshots({ worktree, root, number: 42 }, (m) => logs.push(m))
    expect(readdirSync(root)).toEqual(['accept-screenshots'])
    expect(readdirSync(join(root, 'accept-screenshots/pr-42')).sort()).toEqual([
      'D000__dokumentation.html',
      'D000__start__hell__1440px.png',
    ])
    expect(logs).toEqual([
      `Screenshots (1) und HTML-Dateien der Dokumentation (1) liegen in ${join(root, 'accept-screenshots', 'pr-42')}.`,
    ])
  })

  it('leaves an earlier folder alone and says so when no screenshots came out', async () => {
    const worktree = folder()
    const root = folder(['accept-screenshots/pr-42/alt.png'])
    const logs: string[] = []
    await copyScreenshots({ worktree, root, number: 42 }, (m) => logs.push(m))
    expect(readdirSync(join(root, 'accept-screenshots/pr-42'))).toEqual(['alt.png'])
    expect(logs).toEqual(['Keine Screenshots entstanden; accept-screenshots/pr-42/ bleibt unverändert.'])
    expect(existsSync(join(worktree, 'accept-screenshots'))).toBe(false)
  })
})

describe('uiRunHooks in acceptPr', () => {
  const SHA = '0123456789abcdef0123456789abcdef01234567'
  const dirs: string[] = []
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
  })
  const tmp = () => {
    const dir = mkdtempSync(join(tmpdir(), 'ui-run-pr-'))
    dirs.push(dir)
    return dir
  }

  /** acceptPr on PR 42 with a fake runner; `ui` plays `npm run accept:real:ui` in the worktree. */
  async function check(probe: PortProbe, ui: (opts: RunOptions) => number) {
    const root = tmp()
    const logs: string[] = []
    const uiCalls: RunOptions[] = []
    const log = (m: string) => logs.push(m)
    const deps: AcceptPrDeps = {
      run: async (cmd, args, opts = {}) => {
        const line = [cmd, ...args].join(' ')
        if (line.startsWith('gh pr view')) {
          return { code: 0, stderr: '', stdout: JSON.stringify({ headRefOid: SHA, isCrossRepository: false }) }
        }
        if (line === 'git rev-parse FETCH_HEAD') return { code: 0, stderr: '', stdout: `${SHA}\n` }
        if (line.startsWith('git worktree add')) mkdirSync(args[3], { recursive: true })
        if (line === 'npm run accept:real:ui') {
          uiCalls.push(opts)
          return { code: ui(opts), stdout: '', stderr: '' }
        }
        return { code: line === 'npm run accept:real' ? 1 : 0, stdout: '', stderr: '' }
      },
      makeTempDir: async () => tmp(),
      removeDir: async (dir) => rmSync(dir, { recursive: true, force: true }),
      log,
      onInterrupt: () => () => {},
      hooks: uiRunHooks({ root, probe, log }),
    }
    const code = await acceptPr(['42'], deps)
    return { code, root, logs, uiCalls }
  }

  it('runs the UI on a free port without reusing a running server', async () => {
    const r = await check(net([4183], [51234]), () => 0)
    expect(r.uiCalls.map((o) => o.env)).toEqual([{ ACCEPT_UI_PORT: '51234', ACCEPT_UI_FRESH_SERVER: '1' }])
  })

  it('does not start the UI run when no free port is found', async () => {
    const r = await check(net([4183]), () => 0)
    expect(r.uiCalls).toEqual([])
    expect(r.code).toBe(1)
    expect(r.logs.join('\n')).toMatch(/kein freier Port für accept:real:ui/)
    expect(r.logs).toContain('  accept:real:ui: rot (Exit-Code 1)')
  })

  it('copies the screenshots although both runs are red, before the worktree is removed', async () => {
    const r = await check(net([]), (opts) => {
      mkdirSync(join(opts.cwd!, 'accept-screenshots'), { recursive: true })
      writeFileSync(join(opts.cwd!, 'accept-screenshots', 'D000__start__hell__1440px.png'), 'png')
      return 1
    })
    expect(r.code).toBe(1)
    expect(r.uiCalls.map((o) => o.env)).toEqual([{ ACCEPT_UI_PORT: '4183', ACCEPT_UI_FRESH_SERVER: '1' }])
    expect(readdirSync(join(r.root, 'accept-screenshots', 'pr-42'))).toEqual(['D000__start__hell__1440px.png'])
  })
})

describe('localPorts (real ports on 127.0.0.1 and ::1)', () => {
  it('sees a port as busy while a server listens there, and as free after it closed', async () => {
    const server = createServer()
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address() as { port: number }
    expect(await localPorts.isFree(port)).toBe(false)
    await new Promise((resolve) => server.close(resolve))
    expect(await localPorts.isFree(port)).toBe(true)
  })

  it('sees a port as busy while a server listens on ::1 only', async () => {
    const server = createServer()
    const listened = await new Promise<boolean>((resolve) => {
      server.once('error', () => resolve(false))
      server.listen(0, '::1', () => resolve(true))
    })
    // Without IPv6 on this machine there is nothing to check.
    if (!listened) return
    const { port } = server.address() as { port: number }
    expect(await localPorts.isFree(port)).toBe(false)
    await new Promise((resolve) => server.close(resolve))
  })

  it('hands out a port that is free', async () => {
    const port = await localPorts.freePort()
    expect(port).toBeGreaterThan(0)
    expect(await localPorts.isFree(port)).toBe(true)
  })
})
