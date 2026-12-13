import { execFile, spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import { app } from 'electron'
import type { UpdaterApplyResultWire, UpdaterStatusWire } from './updater'
import type { PackageUpdateHandoff } from './updater/package-update-gateways'

const runFile = promisify(execFile)
const install = path.dirname(process.execPath)
const resources = path.join(process.resourcesPath || install, 'smpl')
const healthToken = process.env.SMPL_HEALTH_TOKEN
delete process.env.SMPL_HEALTH_TOKEN

export function confirmPortableBoot(): void {
  if (healthToken && /^[a-f0-9]{32}$/.test(healthToken)) {
    writeFileSync(path.join(app.getPath('appData'), 'SMPL AI', 'ready-' + healthToken), 'ready')
  }
}

// No URL, file path, tag or command is supplied by the renderer.
export function portableUpdater(python: string, handoff: PackageUpdateHandoff) {
  let offered: string | null = null
  const run = async (args: string[], timeout: number) => {
    const { stdout } = await runFile(python, ['-I', path.join(resources, 'portable.py'), ...args], {
      windowsHide: true, timeout, encoding: 'utf8', cwd: resources
    })
    return JSON.parse(stdout)
  }
  return {
    async check(): Promise<UpdaterStatusWire> {
      try {
        const status = await run(['check'], 100_000)
        offered = status.updateAvailable ? status.latestTag : null
        return { ...status, fetchedAt: Date.now() }
      } catch {
        offered = null
        return { supported: true, error: 'check-failed', message: 'Could not check for updates. Try again later.', fetchedAt: Date.now() }
      }
    },
    async apply(): Promise<UpdaterApplyResultWire> {
      if (!offered) return { ok: false, error: 'check-failed', message: 'Check for an update first.' }
      const { folder } = await run(['stage', offered], 45 * 60_000)
      if (typeof folder !== 'string' || path.dirname(folder) !== path.dirname(install) ||
          !path.basename(folder).startsWith('.smpl-update-')) throw new Error('Invalid staging location')
      try {
        await handoff.teardown()
        const shell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
        const child = spawn(shell, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'RemoteSigned', '-File', path.join(folder, 'swap.ps1'),
          '-Owner', String(process.pid), '-Install', install], {
          detached: true, stdio: 'ignore', windowsHide: true, cwd: folder
        })
        await new Promise<void>((resolve, reject) => {
          child.once('error', reject)
          child.once('spawn', resolve)
        })
        child.unref()
        setImmediate(() => app.quit())
        return { ok: true, handedOff: true, bundled: true }
      } catch (error) {
        await handoff.restore()
        throw error
      }
    }
  }
}
