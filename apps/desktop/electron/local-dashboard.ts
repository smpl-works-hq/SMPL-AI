import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rmdir } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { resolvePortAnnounceTimeoutMs } from './backend-ready.ts'

interface DashboardRuntime {
  command: string | null
  args: string[]
  env: NodeJS.ProcessEnv
  bootstrap: boolean
  shell: boolean
}

function localLink(value: string) {
  try {
    const url = new URL(value)
    if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || url.username || url.password) return null
    if (url.pathname === '/' && !url.hash && !url.searchParams.has('ticket')) return url.href
    if (url.pathname !== '/webapp/launch' || url.search) return null
    const ticket = new URLSearchParams(url.hash.slice(1)).get('ticket') ?? ''
    return /^[A-Za-z0-9_-]{43}$/.test(ticket) ? url.href : null
  } catch {
    return null
  }
}

/** Ask the CLI to start or reattach to the verified loopback server. A private
 * one-shot pipe keeps the handoff out of stdout, files and process arguments. */
export function createLocalDashboardLauncher(
  resolveRuntime: (args: string[]) => Promise<DashboardRuntime>,
  home: string
) {
  let opening: Promise<string | null> | undefined

  async function launch() {
    const runtime = await resolveRuntime(['dashboard', '--host', '127.0.0.1', '--no-open'])
    if (!runtime.command || runtime.bootstrap || runtime.shell) return null
    const command = runtime.command
    const name = 'smpl-dashboard-' + randomUUID()
    const dir = process.platform === 'win32' ? null : await mkdtemp(join(tmpdir(), 'smpl-'))
    const pipe = dir ? join(dir, name) : '\\\\.\\pipe\\' + name
    const server = createServer()
    try {
      return await new Promise<string | null>(resolve => {
        const timeout = setTimeout(() => finish(null), resolvePortAnnounceTimeoutMs())
        function finish(value: string | null) {
          clearTimeout(timeout)
          resolve(value)
        }
        server.once('error', () => finish(null))
        server.once('connection', socket => {
          let link = ''
          socket.setEncoding('utf8')
          socket.setTimeout(5000, () => socket.destroy())
          socket.on('error', () => finish(null))
          socket.on('data', chunk => {
            link += chunk
            if (link.length > 2048) socket.destroy()
          })
          socket.once('close', () => finish(localLink(link)))
        })
        server.listen(pipe, () => {
          const env: NodeJS.ProcessEnv = {
            ...process.env, ...runtime.env, HERMES_HOME: home, SMPL_DASHBOARD_PIPE: pipe
          }
          for (const key of ['HERMES_DESKTOP', 'HERMES_DASHBOARD_SESSION_TOKEN', 'HERMES_WEB_DIST',
            'HERMES_SERVE_HEADLESS', 'HERMES_DESKTOP_ISOLATED_BACKEND', 'HERMES_DESKTOP_READY_FILE']) delete env[key]
          try {
            const child = spawn(command, runtime.args, {
              cwd: home, env, detached: true, windowsHide: true, stdio: 'ignore'
            })
            child.once('error', () => finish(null))
            child.once('exit', code => {
              if (code !== 0) finish(null)
              else setTimeout(() => finish(null), 500).unref()
            })
            child.unref()
          } catch {
            finish(null)
          }
        })
      })
    } finally {
      server.close()
      if (dir) await rmdir(dir).catch(() => undefined)
    }
  }

  return () => {
    opening ??= launch().catch(() => null).finally(() => { opening = undefined })
    return opening
  }
}
