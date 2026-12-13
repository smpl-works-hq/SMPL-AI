import { randomUuid } from '@hermes/shared'
import type { SessionInfo } from '@/hermes'
import { cleanPath, comparisonPath } from '@/lib/path-compare'
import { Codecs, persistentAtom } from '@/lib/persisted'

export interface LocalFolderProject {
  id: string
  name: string
  folders: string[]
  chats: string[]
}

const pathKey = (path: string) => comparisonPath(cleanPath(path).normalize('NFC'))

export function distinctFolders(paths: readonly string[]): string[] {
  const unique = new Map<string, string>()
  for (const path of paths) {
    if (typeof path === 'string' && path.trim() && !unique.has(pathKey(path))) unique.set(pathKey(path), path)
  }
  return [...unique.values()]
}

/** Read both named workspaces and the original single-folder shortcuts. */
export function readProjects(value: unknown): LocalFolderProject[] {
  const projects = new Map<string, LocalFolderProject>()
  if (Array.isArray(value)) {
    for (const entry of value) {
      if (typeof entry?.name !== 'string' || !entry.name.trim()) continue
      const legacy = typeof entry.path === 'string' && entry.path.trim()
      const id = typeof entry.id === 'string' && entry.id ? entry.id : legacy ? 'folder:' + pathKey(entry.path) : null
      if (!id) continue
      const folders = distinctFolders(Array.isArray(entry.folders) ? entry.folders : legacy ? [entry.path] : [])
      const chats = Array.isArray(entry.chats) ? entry.chats.filter((key: unknown) => typeof key === 'string') : []
      projects.set(id, { id, name: entry.name, folders, chats })
    }
  }
  return [...projects.values()]
}

export const $localFolderProjects = persistentAtom<LocalFolderProject[]>(
  'smpl.desktop.localFolderProjects.v1', [], Codecs.json(readProjects)
)

export function saveFolderProject(name: string, folders: readonly string[], id?: string) {
  const projects = $localFolderProjects.get()
  const details = { name: name.trim(), folders: distinctFolders(folders) }
  if (!details.name) return
  $localFolderProjects.set(id
    ? projects.map(project => project.id === id ? { ...project, ...details } : project)
    : [...projects, { ...details, id: randomUuid(), chats: [] }])
}

export function forgetLocalFolder(id: string) {
  $localFolderProjects.set($localFolderProjects.get().filter(project => project.id !== id))
}

const chatKey = (connection: string, profile: string, session: string) => JSON.stringify([connection, profile, session])

export function rememberProjectChat(id: string, connection: string, profile: string, session: string) {
  const key = chatKey(connection, profile, session)
  $localFolderProjects.set($localFolderProjects.get().map(project =>
    project.id === id && !project.chats.includes(key) ? { ...project, chats: [...project.chats, key] } : project))
}

/** Explicit membership also works without a folder. Other local chats belong to the closest attached folder. */
export function groupFolderChats(
  projects: readonly LocalFolderProject[], rows: readonly SessionInfo[],
  servingConnection: string | null, localConnections: ReadonlySet<string>, localServing: boolean
) {
  const roots = projects.flatMap(project => project.folders.map(folder => ({ id: project.id, key: pathKey(folder) })))
    .sort((a, b) => b.key.length - a.key.length)
  const members = new Map(projects.flatMap(project => project.chats.map(key => [key, project.id] as const)))
  const grouped = new Map(projects.map(project => [project.id, [] as SessionInfo[]]))
  const loose: SessionInfo[] = []
  for (const row of rows) {
    const source = row.connection_id || servingConnection
    const local = source ? localConnections.has(source) : localServing
    const cwd = local && row.cwd ? pathKey(row.cwd) : null
    const explicit = local && members.get(chatKey(source || 'local', row.profile || 'default', row.id))
    const project = explicit || (cwd && roots.find(({ key }) => cwd === key || cwd.startsWith(key === '/' ? '/' : key + '/'))?.id)
    if (project) grouped.get(project)!.push(row)
    else loose.push(row)
  }
  return { grouped, loose }
}
