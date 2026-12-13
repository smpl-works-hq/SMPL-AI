import { useState, type ReactNode } from 'react'

import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useI18n } from '@/i18n'
import { ChevronDown, ChevronRight, FolderOpen, MoreHorizontal, Plus } from '@/lib/icons'
import { addLocalFolder, forgetLocalFolder, renameLocalFolder, type LocalFolderProject } from '@/store/local-folder-projects'
import { notifyError } from '@/store/notifications'

import { usePortalProjectsCopy } from './portal/portal-projects-copy'

export function AddFolderProject() {
  const { t } = useI18n()
  const label = t.sidebar.projects.newButton
  const [choosing, setChoosing] = useState(false)
  const choose = async () => {
    setChoosing(true)
    try {
      const folders = await window.hermesDesktop.selectPaths({ title: label, directories: true, multiple: false })
      if (folders[0]) addLocalFolder(folders[0])
    } catch (error) {
      notifyError(error, t.sidebar.projects.addFolder)
    } finally {
      setChoosing(false)
    }
  }
  return <button aria-label={label} disabled={choosing} onClick={() => void choose()} title={label} type="button"><Plus aria-hidden size={15} /></button>
}

export function FolderProjectRow({ project, onNewChat, children, count }: {
  project: LocalFolderProject
  onNewChat: (path: string) => void
  children: ReactNode
  count: number
}) {
  const { t } = useI18n()
  const copy = usePortalProjectsCopy()
  const [expanded, setExpanded] = useState(true)
  const [name, setName] = useState<string | null>(null)
  const Chevron = expanded ? ChevronDown : ChevronRight
  return (
    <div className="smpl-folder-project">
      <div className="smpl-folder-row">
        {name === null ? (
          <button aria-expanded={expanded} className="smpl-folder-name" onClick={() => setExpanded(!expanded)} title={project.path} type="button">
            <Chevron aria-hidden size={13} /><FolderOpen aria-hidden size={15} /><span>{project.name}</span>
          </button>
        ) : (
          <form onSubmit={event => {
            event.preventDefault()
            renameLocalFolder(project.path, name)
            setName(null)
          }}>
            <input aria-label={t.sidebar.projects.renameTitle} autoFocus onBlur={() => setName(null)}
              onChange={event => setName(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') setName(null) }} value={name} />
          </form>
        )}
        <button aria-label={copy.newChatIn(project.name)} className="smpl-folder-action" onClick={() => {
          setExpanded(true)
          onNewChat(project.path)
        }} title={copy.newChatIn(project.name)} type="button"><Plus aria-hidden size={15} /></button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button aria-label={copy.projectActions(project.name)} className="smpl-folder-action" type="button"><MoreHorizontal aria-hidden size={15} /></button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" onCloseAutoFocus={event => { if (name !== null) event.preventDefault() }}>
            <DropdownMenuItem onSelect={() => setName(project.name)}>{t.sidebar.projects.renameTitle}</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => forgetLocalFolder(project.path)}>{copy.removeFolder}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {expanded && <div className="smpl-project-chats">{count ? children : <p>{t.simplifiedAgents.noChats}</p>}</div>}
    </div>
  )
}
