import type { SessionInfo } from '@/hermes'
import { cleanPath, comparisonPath } from '@/lib/path-compare'
import { Codecs, persistentAtom } from '@/lib/persisted'

/** These folders belong to this desktop. An agent profile only determines who runs a chat. */
export interface LocalFolderProject {
  path: string
  name: string
}

const pathKey = (path: string) => comparisonPath(cleanPath(path).normalize('NFC'))

function readProjects(value: unknown): LocalFolderProject[] {
  const projects = new Map<string, LocalFolderProject>()
  if (Array.isArray(value)) {
    for (const entry of value) {
      if (typeof entry?.path === 'string' && entry.path.trim() && typeof entry.name === 'string' && entry.name.trim()) {
        projects.set(pathKey(entry.path), { path: entry.path, name: entry.name })
      }
    }
  }
  return [...projects.values()]
}

export const $localFolderProjects = persistentAtom<LocalFolderProject[]>(
  'smpl.desktop.localFolderProjects.v1', [], Codecs.json(readProjects)
)

export function addLocalFolder(path: string) {
  const projects = $localFolderProjects.get()
  if (!path.trim() || projects.some(project => pathKey(project.path) === pathKey(path))) return
  const name = cleanPath(path).split('/').pop() || path
  $localFolderProjects.set([...projects, { name, path }])
}

export function forgetLocalFolder(path: string) {
  $localFolderProjects.set($localFolderProjects.get().filter(project => project.path !== path))
}

export function renameLocalFolder(path: string, name: string) {
  if (name.trim()) {
    $localFolderProjects.set($localFolderProjects.get().map(project => project.path === path ? { ...project, name: name.trim() } : project))
  }
}

/** A nested project wins over its parent. A remote chat can have exactly the same absolute cwd. */
export function groupFolderChats(
  projects: readonly LocalFolderProject[], rows: readonly SessionInfo[],
  servingConnection: string | null, localConnections: ReadonlySet<string>, localServing: boolean
) {
  const roots = projects.map(project => ({ path: project.path, key: pathKey(project.path) }))
    .sort((a, b) => b.key.length - a.key.length)
  const grouped = new Map(projects.map(project => [project.path, [] as SessionInfo[]]))
  const loose: SessionInfo[] = []
  for (const row of rows) {
    const source = row.connection_id || servingConnection
    const local = source ? localConnections.has(source) : localServing
    const cwd = local && row.cwd ? pathKey(row.cwd) : null
    const root = cwd && roots.find(({ key }) => cwd === key || cwd.startsWith(key === '/' ? '/' : key + '/'))
    if (root) grouped.get(root.path)!.push(row)
    else loose.push(row)
  }
  return { grouped, loose }
}
