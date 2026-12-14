import {
  ArrowDownUp, BookOpen, BriefcaseBusiness, Check, ChevronDown, ChevronRight, CodeXml, FileText,
  Filter, Folder, FolderOpen, FolderPlus, List, Minimize2, MoreHorizontal, Pencil, Plus, Settings,
  SlidersHorizontal, Trash2, X
} from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub,
  DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useI18n } from '@/i18n'
import {
  distinctFolders, forgetLocalFolder, removeProjectSection, saveFolderProject, saveProjectSection,
  type LocalFolderProject, type LocalProjectSection
} from '@/store/local-folder-projects'
import { notifyError } from '@/store/notifications'

import { usePortalProjectsCopy } from './portal/portal-projects-copy'

const icons = { Folder, Book: BookOpen, Work: BriefcaseBusiness, Code: CodeXml, Document: FileText }
const projectIcon = (key?: string) => key && Object.hasOwn(icons, key) ? icons[key as keyof typeof icons] : Folder
const sortLabels = { updated: 'Last updated', created: 'Date created', name: 'Chat name' }
const filterLabels = { all: 'All chats', pinned: 'Pinned', unread: 'Unread', working: 'In progress' }
export type ProjectSort = keyof typeof sortLabels
export type ProjectFilter = keyof typeof filterLabels

export function ProjectSettings({ project, onClose, onSaved }: {
  project?: LocalFolderProject
  onClose: () => void
  onSaved?: (id: string) => void
}) {
  const { t } = useI18n()
  const copy = usePortalProjectsCopy()
  const [name, setName] = useState(project?.name ?? '')
  const [icon, setIcon] = useState(project?.icon ?? 'Folder')
  const Icon = projectIcon(icon)
  const [folders, setFolders] = useState(project?.folders ?? [])
  const [choosing, setChoosing] = useState(false)
  const choose = async () => {
    setChoosing(true)
    try {
      const paths = await window.hermesDesktop.selectPaths({ title: copy.addFolder, directories: true, multiple: true })
      setFolders(current => distinctFolders([...current, ...paths]))
    } catch (error) {
      notifyError(error, copy.addFolder)
    } finally {
      setChoosing(false)
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose() }}>
      <DialogContent aria-describedby={undefined} className="smpl-project-dialog">
        <DialogHeader><DialogTitle>{project ? 'Project settings' : copy.createProject}</DialogTitle></DialogHeader>
        <form onSubmit={event => {
          event.preventDefault()
          if (choosing || !name.trim()) return
          const id = saveFolderProject(name, folders, project?.id, icon)
          if (id) onSaved?.(id)
          onClose()
        }}>
          <div className="smpl-project-name-input">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button aria-label="Project icon" type="button"><Icon /></button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="smpl-project-menu">
                {Object.entries(icons).map(([label, Glyph]) => (
                  <DropdownMenuItem key={label} onSelect={() => setIcon(label)}>
                    <Glyph />{label}{label === icon && <Check className="ms-auto" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <input aria-label="Project name" autoFocus required value={name} placeholder="Project name"
              onChange={event => setName(event.target.value)} />
          </div>
          <div>
            <h3>Source folders</h3>
            <div className="smpl-project-sources">
              {folders.map(path => (
                <div key={path} className="smpl-project-source">
                  <FolderOpen /><span title={path}>{path}</span>
                  <button aria-label={copy.removeFolder + ': ' + path} type="button"
                    onClick={() => setFolders(current => current.filter(folder => folder !== path))}><X /></button>
                </div>
              ))}
              {!folders.length && <button className="smpl-project-prompt" disabled={choosing} onClick={choose} type="button">
                {choosing ? copy.choosingFolder : 'Add a folder on this computer'} <ChevronDown />
              </button>}
              <button className="smpl-project-add" disabled={choosing} onClick={choose} type="button">
                <FolderPlus /> Add
              </button>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>{t.common.cancel}</Button>
            <Button disabled={!name.trim() || choosing} type="submit">{project ? t.common.save : copy.createProject}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function ProjectHeading({ collapsed, onToggle, onCreate, sort, filter, onSort, onFilter, folded, toggleAll }: {
  collapsed: boolean
  onToggle: () => void
  onCreate: () => void
  sort: ProjectSort
  filter: ProjectFilter
  onSort: (key: ProjectSort) => void
  onFilter: (key: ProjectFilter) => void
  folded: boolean
  toggleAll: () => void
}) {
  const { t } = useI18n()
  return (
    <div className="smpl-nav-chats-heading">
      <button className="smpl-project-toggle" aria-expanded={!collapsed} onClick={onToggle} type="button">
        {t.sidebar.projects.sectionLabel}{collapsed ? <ChevronRight /> : <ChevronDown />}
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button aria-label="Project view options" title="Project view options" data-filtered={filter !== 'all' || undefined} type="button">
            <SlidersHorizontal />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="smpl-project-menu">
          <DropdownMenuSub>
            <DropdownMenuSubTrigger><ArrowDownUp />Sort chats by</DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="smpl-project-menu">
              {Object.entries(sortLabels).map(([key, label]) => (
                <DropdownMenuItem key={key} onSelect={() => onSort(key as ProjectSort)}>
                  {label}{key === sort && <Check className="ms-auto" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger><Filter />Filter by</DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="smpl-project-menu">
              {Object.entries(filterLabels).map(([key, label]) => (
                <DropdownMenuItem key={key} onSelect={() => onFilter(key as ProjectFilter)}>
                  {label}{key === filter && <Check className="ms-auto" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={toggleAll}><Minimize2 />{folded ? 'Expand all projects' : 'Collapse all projects'}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <button aria-label={t.sidebar.projects.newButton} onClick={onCreate} title={t.sidebar.projects.newButton} type="button"><Plus /></button>
    </div>
  )
}

export function SectionDialog({ project, section, onClose, onSaved }: {
  project: LocalFolderProject
  section?: LocalProjectSection
  onClose: () => void
  onSaved?: (id: string) => void
}) {
  const { t } = useI18n()
  const [name, setName] = useState(section?.name ?? '')
  return (
    <Dialog open onOpenChange={open => { if (!open) onClose() }}>
      <DialogContent aria-describedby={undefined} className="smpl-project-dialog">
        <DialogHeader><DialogTitle>{section ? 'Rename section' : 'New section'}</DialogTitle></DialogHeader>
        <form onSubmit={event => {
          event.preventDefault()
          const id = saveProjectSection(project.id, name, section?.id)
          if (id) { onSaved?.(id); onClose() }
        }}>
          <div className="smpl-project-name-input">
            <input autoFocus aria-label="Section name" placeholder="Section name" value={name} onChange={e => setName(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>{t.common.cancel}</Button>
            <Button disabled={!name.trim()} type="submit">{section ? t.common.save : 'Create section'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function ProjectSection({ section, project, children }: {
  section: LocalProjectSection
  project: LocalFolderProject
  children: ReactNode
}) {
  const [expanded, setExpanded] = useState(true)
  const [editing, setEditing] = useState(false)
  return <>
    <div className="smpl-folder-row smpl-section-row">
      <button aria-expanded={expanded} className="smpl-folder-name" onClick={() => setExpanded(!expanded)} type="button">
        {expanded ? <ChevronDown /> : <ChevronRight />}<span>{section.name}</span>
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button aria-label={'Section actions for ' + section.name} className="smpl-folder-action" type="button"><MoreHorizontal /></button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="smpl-project-menu">
          <DropdownMenuItem onSelect={() => setEditing(true)}><Pencil />Rename section</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => removeProjectSection(project.id, section.id)}><Trash2 />Remove section</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
    {expanded && children}
    {editing && <SectionDialog project={project} section={section} onClose={() => setEditing(false)} />}
  </>
}

export function FolderProjectRow({ project, onNewChat, children, expanded, setExpanded }: {
  project: LocalFolderProject
  onNewChat: (path?: string) => void
  children: ReactNode
  expanded: boolean
  setExpanded: (open: boolean) => void
}) {
  const copy = usePortalProjectsCopy()
  const [editing, setEditing] = useState<'project' | 'section' | null>(null)
  const Icon = expanded && (!project.icon || project.icon === 'Folder') ? FolderOpen : projectIcon(project.icon)
  const start = (path?: string) => { setExpanded(true); onNewChat(path) }
  const action = <button aria-label={copy.newChatIn(project.name)} className="smpl-folder-action"
    onClick={project.folders.length > 1 ? undefined : () => start(project.folders[0])}
    title={copy.newChatIn(project.name)} type="button"><Plus /></button>
  return (
    <div className="smpl-folder-project">
      <div className="smpl-folder-row">
        <button aria-expanded={expanded} className="smpl-folder-name" onClick={() => setExpanded(!expanded)}
          title={project.folders.join('\n') || project.name} type="button">
          <Icon aria-hidden /><span>{project.name}</span>
        </button>
        {project.folders.length > 1 ? <DropdownMenu>
          <DropdownMenuTrigger asChild>{action}</DropdownMenuTrigger>
          <DropdownMenuContent align="end" aria-label="Choose working folder" className="smpl-project-menu">
            {project.folders.map(path => <DropdownMenuItem key={path} onSelect={() => start(path)}><FolderOpen /><span title={path} className="truncate">{path}</span></DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu> : action}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button aria-label={copy.projectActions(project.name)} className="smpl-folder-action" type="button"><MoreHorizontal /></button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="smpl-project-menu">
            <DropdownMenuItem onSelect={() => setEditing('project')}><Settings />Project settings</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => { setExpanded(true); setEditing('section') }}><List />New section</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => forgetLocalFolder(project.id)}><X />Remove from sidebar</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {expanded && <div className="smpl-project-chats">{children}</div>}
      {editing === 'project' && <ProjectSettings project={project} onClose={() => setEditing(null)} />}
      {editing === 'section' && <SectionDialog project={project} onClose={() => setEditing(null)} />}
    </div>
  )
}
