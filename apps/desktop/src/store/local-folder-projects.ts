import { randomUuid } from '@hermes/shared'
import type { SessionInfo } from '@/hermes'
import { cleanPath, comparisonPath } from '@/lib/path-compare'
import { Codecs, persistentAtom } from '@/lib/persisted'

export interface LocalProjectSection {
  id: string
  name: string
  chats: string[]
}

export interface LocalFolderProject {
  sections?: LocalProjectSection[]
  icon?: string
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
      const sections: LocalProjectSection[] = []
      const chatSet = new Set(chats)
      const filed = new Set<string>()
      for (const section of Array.isArray(entry.sections) ? entry.sections : []) {
        if (typeof section?.id !== 'string' || !section.id || typeof section.name !== 'string' || !section.name.trim()) continue
        const keys = Array.isArray(section.chats) ? section.chats : []
        const members: string[] = []
        for (const key of keys) {
          if (!chatSet.has(key) || filed.has(key)) continue
          filed.add(key)
          members.push(key)
        }
        sections.push({ id: section.id, name: section.name, chats: members })
      }
      projects.set(id, {
        id, name: entry.name, folders, chats, sections,
        icon: typeof entry.icon === 'string' ? entry.icon : undefined
      })
    }
  }
  return [...projects.values()]
}

export const $localFolderProjects = persistentAtom<LocalFolderProject[]>(
  'smpl.desktop.localFolderProjects.v1', [], Codecs.json(readProjects)
)

export function saveFolderProject(name: string, folders: readonly string[], id?: string, icon?: string) {
  const projects = $localFolderProjects.get()
  const details = { name: name.trim(), folders: distinctFolders(folders), ...(icon ? { icon } : {}) }
  if (!details.name) return
  const projectId = id ?? randomUuid()
  $localFolderProjects.set(id
    ? projects.map(project => project.id === id ? { ...project, ...details } : project)
    : [...projects, { ...details, id: projectId, chats: [] }])
  return projectId
}

export function forgetLocalFolder(id: string) {
  $localFolderProjects.set($localFolderProjects.get().filter(project => project.id !== id))
}

const chatKey = (connection: string, profile: string, session: string) => JSON.stringify([connection, profile, session])

export function localChatKey(row: SessionInfo, owner: string | null) {
  return chatKey(row.connection_id || owner || 'local', row.profile || 'default', row.id)
}

export function rememberProjectChat(id: string, connection: string, profile: string, session: string) {
  fileProjectChat(id, chatKey(connection, profile, session))
}

/** A branch of a manually filed chat may have no matching working folder. */
export function inheritProjectChat(connection: string, profile: string, parent: string, child: string) {
  const parentKey = chatKey(connection, profile, parent)
  const childKey = chatKey(connection, profile, child)
  const projects = $localFolderProjects.get()
  const project = projects.find(item => item.chats.includes(parentKey))
  if (!project || projects.some(item => item.chats.includes(childKey))) return
  const section = project.sections?.find(item => item.chats.includes(parentKey))
  fileProjectChat(project.id, childKey, section?.id)
}

/** Moving a conversation changes its sidebar membership, never its working directory. */
export function fileProjectChat(id: string, key: string, sectionId?: string) {
  const projects = $localFolderProjects.get()
  const target = projects.find(project => project.id === id)
  if (!target || (sectionId && !target.sections?.some(section => section.id === sectionId))) return

  $localFolderProjects.set(projects.map(project => {
    if (project.id !== id && !project.chats.includes(key)) return project
    const chats = project.chats.filter(item => item !== key)
    if (project.id === id) chats.push(key)
    const sections = project.sections?.map(section => {
      const members = section.chats.filter(item => item !== key)
      if (project.id === id && section.id === sectionId) members.push(key)
      return { ...section, chats: members }
    })
    return { ...project, chats, sections }
  }))
}

export function saveProjectSection(projectId: string, name: string, sectionId?: string) {
  const title = name.trim()
  if (!title) return
  const id = sectionId ?? randomUuid()
  $localFolderProjects.set($localFolderProjects.get().map(project => {
    if (project.id !== projectId) return project
    const existing = project.sections ?? []
    const sections = sectionId
      ? existing.map(section => section.id === id ? { ...section, name: title } : section)
      : [...existing, { id, name: title, chats: [] }]
    return { ...project, sections }
  }))
  return id
}

export function removeProjectSection(projectId: string, sectionId: string) {
  $localFolderProjects.set($localFolderProjects.get().map(project =>
    project.id === projectId ? { ...project, sections: project.sections?.filter(s => s.id !== sectionId) } : project))
}

export type ProjectChatLookup = (row: SessionInfo) => { chatKey?: string; project?: LocalFolderProject }

/** Both menus use the same local-only membership. Explicit filing beats the closest folder. */
export function projectChatLookup(
  projects: readonly LocalFolderProject[], servingConnection: string | null,
  localConnections: ReadonlySet<string>, localServing: boolean
): ProjectChatLookup {
  const roots = projects.flatMap(project => project.folders.map(folder => ({ project, key: pathKey(folder) })))
    .sort((a, b) => b.key.length - a.key.length)
  const members = new Map(projects.flatMap(project => project.chats.map(key => [key, project] as const)))
  return row => {
    const source = row.connection_id || servingConnection
    if (!(source ? localConnections.has(source) : localServing)) return {}
    const chatKey = localChatKey(row, servingConnection)
    const cwd = row.cwd ? pathKey(row.cwd) : null
    const project = members.get(chatKey) ?? (cwd
      ? roots.find(({ key }) => cwd === key || cwd.startsWith(key === '/' ? '/' : key + '/'))?.project
      : undefined)
    return { chatKey, project }
  }
}

export function groupFolderChats(
  projects: readonly LocalFolderProject[], rows: readonly SessionInfo[],
  servingConnection: string | null, localConnections: ReadonlySet<string>, localServing: boolean
) {
  const lookup = projectChatLookup(projects, servingConnection, localConnections, localServing)
  const grouped = new Map(projects.map(project => [project.id, [] as SessionInfo[]]))
  const loose: SessionInfo[] = []
  for (const row of rows) {
    const { project } = lookup(row)
    if (project) grouped.get(project.id)!.push(row)
    else loose.push(row)
  }
  return { grouped, loose }
}
