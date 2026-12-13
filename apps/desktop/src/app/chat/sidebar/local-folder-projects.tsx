import { useState, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { useI18n } from '@/i18n'
import { ChevronDown, ChevronRight, FolderOpen, MoreHorizontal, Plus, X } from '@/lib/icons'
import { distinctFolders, forgetLocalFolder, saveFolderProject, type LocalFolderProject } from '@/store/local-folder-projects'
import { notifyError } from '@/store/notifications'

import { usePortalProjectsCopy } from './portal/portal-projects-copy'

function ProjectSettings({ project, onClose }: { project?: LocalFolderProject; onClose: () => void }) {
  const { t } = useI18n()
  const copy = usePortalProjectsCopy()
  const [name, setName] = useState(project?.name ?? '')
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

  return <Dialog open onOpenChange={open => { if (!open) onClose() }}>
    <DialogContent aria-describedby={undefined} className="sm:max-w-md">
      <DialogHeader><DialogTitle>{project ? 'Project settings' : t.sidebar.projects.newButton}</DialogTitle></DialogHeader>
      <form className="grid gap-4" onSubmit={event => {
        event.preventDefault()
        if (!name.trim() || choosing) return
        saveFolderProject(name, folders, project?.id)
        onClose()
      }}>
        <label className="grid gap-1">{copy.nameLabel}<Input autoFocus required value={name}
          placeholder={copy.namePlaceholder} onChange={event => setName(event.target.value)} /></label>
        <div className="grid gap-2">
          {folders.map(path => <div key={path} className="flex items-center gap-2">
            <FolderOpen aria-hidden size={15} /><span className="min-w-0 flex-1 truncate" title={path}>{path}</span>
            <Button aria-label={copy.removeFolder + ': ' + path} size="icon-xs" type="button" variant="ghost"
              onClick={() => setFolders(current => current.filter(folder => folder !== path))}><X size={14} /></Button>
          </div>)}
          <Button className="justify-self-start" disabled={choosing} onClick={() => void choose()} type="button" variant="outline">
            <Plus size={14} />{copy.addFolder}
          </Button>
        </div>
        <DialogFooter><Button type="button" variant="ghost" onClick={onClose}>{t.common.cancel}</Button>
          <Button disabled={!name.trim() || choosing} type="submit">{project ? t.common.save : copy.createProject}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}

export function AddFolderProject() {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const label = t.sidebar.projects.newButton
  return <><button aria-label={label} onClick={() => setOpen(true)} title={label} type="button"><Plus aria-hidden size={15} /></button>
    {open && <ProjectSettings onClose={() => setOpen(false)} />}</>
}

export function FolderProjectRow({ project, onNewChat, children, count }: {
  project: LocalFolderProject
  onNewChat: (path?: string) => void
  children: ReactNode
  count: number
}) {
  const { t } = useI18n()
  const copy = usePortalProjectsCopy()
  const [expanded, setExpanded] = useState(true)
  const [editing, setEditing] = useState(false)
  const Chevron = expanded ? ChevronDown : ChevronRight
  const start = (path?: string) => { setExpanded(true); onNewChat(path) }
  const action = <button aria-label={copy.newChatIn(project.name)} className="smpl-folder-action"
    onClick={project.folders.length > 1 ? undefined : () => start(project.folders[0])}
    title={copy.newChatIn(project.name)} type="button"><Plus aria-hidden size={15} /></button>
  return (
    <div className="smpl-folder-project">
      <div className="smpl-folder-row">
        <button aria-expanded={expanded} className="smpl-folder-name" onClick={() => setExpanded(!expanded)}
          title={project.folders.join('\n') || project.name} type="button">
          <Chevron aria-hidden size={13} /><FolderOpen aria-hidden size={15} /><span>{project.name}</span>
        </button>
        {project.folders.length > 1 ? <DropdownMenu>
          <DropdownMenuTrigger asChild>{action}</DropdownMenuTrigger>
          <DropdownMenuContent align="end" aria-label="Choose working folder">
            {project.folders.map(path => <DropdownMenuItem key={path} onSelect={() => start(path)}>{path}</DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu> : action}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button aria-label={copy.projectActions(project.name)} className="smpl-folder-action" type="button"><MoreHorizontal aria-hidden size={15} /></button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setEditing(true)}>Project settings</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => forgetLocalFolder(project.id)}>Remove from sidebar</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {expanded && <div className="smpl-project-chats">{count ? children : <p>{t.simplifiedAgents.noChats}</p>}</div>}
      {editing && <ProjectSettings project={project} onClose={() => setEditing(false)} />}
    </div>
  )
}
