// `npm run accept:pr -- <Nummer>`: checks the pushed head of a PR with real exports (docs/abnahme.md).
// Thin entry: the logic and its tests are in scripts/accept-pr/. Runs with Node's built-in type stripping.
import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { acceptPr, NOT_FOUND, type AcceptPrDeps, type CommandResult } from './accept-pr/accept-pr.ts'
import { localPorts, uiRunHooks } from './accept-pr/ui-run.ts'

const run: AcceptPrDeps['run'] = (cmd, args, opts = {}) =>
  new Promise<CommandResult>((resolve) => {
    const child = spawn(cmd, args, {
      cwd: opts.cwd,
      env: { ...process.env, ...opts.env },
      stdio: opts.inherit ? 'inherit' : ['ignore', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    child.stdout?.on('data', (chunk: Buffer) => (stdout += chunk.toString()))
    child.stderr?.on('data', (chunk: Buffer) => (stderr += chunk.toString()))
    // Strg+C: the child usually got the same SIGINT from the terminal; this also stops it when it did not (another
    // process group, an ignored SIGINT). The promise only settles on `close`, so the cleanup waits for its end.
    let killTimer: NodeJS.Timeout | undefined
    const stop = () => {
      child.kill('SIGTERM')
      killTimer = setTimeout(() => child.kill('SIGKILL'), 5000)
    }
    if (opts.signal?.aborted) stop()
    else opts.signal?.addEventListener('abort', stop, { once: true })
    const done = (result: CommandResult) => {
      clearTimeout(killTimer)
      opts.signal?.removeEventListener('abort', stop)
      resolve(result)
    }
    child.on('error', (error: NodeJS.ErrnoException) =>
      done({ code: error.code === 'ENOENT' ? NOT_FOUND : 1, stdout, stderr: stderr + error.message }),
    )
    child.on('close', (code, signal) => done({ code: code ?? (signal ? 128 : 1), stdout, stderr }))
    // After an abort, `exit` suffices: a grandchild (e.g. ssh under git fetch) may hold the pipes open, and `close`
    // would wait for it.
    child.on('exit', (code, signal) => {
      if (opts.signal?.aborted) done({ code: code ?? (signal ? 128 : 1), stdout, stderr })
    })
  })

const log = (msg: string) => console.log(msg)
// The calling checkout: the screenshots land in its accept-screenshots/pr-<Nummer>/.
const root = join(import.meta.dirname, '..')

const deps: AcceptPrDeps = {
  run,
  makeTempDir: () => mkdtemp(join(tmpdir(), 'accept-pr-')),
  // Retries: a program that just ended may leave files behind for a moment (ENOTEMPTY, EBUSY).
  removeDir: (dir) => rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }),
  log,
  onInterrupt: (handler) => {
    process.on('SIGINT', handler)
    return () => process.off('SIGINT', handler)
  },
  hooks: uiRunHooks({ root, probe: localPorts, log }),
}

// process.exit: an interrupted child may still be running; it got the same Strg+C from the terminal.
process.exit(await acceptPr(process.argv.slice(2), deps))
