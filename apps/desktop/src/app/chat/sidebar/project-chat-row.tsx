import {
  AppWindow, Archive, Check, Copy, Download, Eye, Folder, FolderPlus, GitFork, List,
  Pencil, Pin, PinOff, Plus, Share, Trash2, type LucideIcon
} from 'lucide-react'
import { useState, type ReactElement } from 'react'

import { mutateSessionHttp } from '@/api/sessions'
import type { SidebarActions } from '@/app/contrib/types'
import { ActionsContextMenu, type ActionItemSpec } from '@/components/ui/actions-menu'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { getAllSessionMessages, type SessionInfo } from '@/hermes'
import { useI18n } from '@/i18n'
import { toChatMessages } from '@/lib/chat-messages/hydration'
import { chatMessageText } from '@/lib/chat-messages/parts'
import { writeClipboardText } from '@/lib/clipboard'
import { $localFolderProjects, fileProjectChat, type LocalFolderProject } from '@/store/local-folder-projects'
import { notify, notifyError } from '@/store/notifications'
import { sessionOwnerRouteFromRow } from '@/store/session'

import { ProjectSettings, SectionDialog } from './local-folder-projects'
import { useSessionActions } from './session-actions-menu'
import type { useSimplifiedPinWrites } from './use-simplified-pin-writes'

export type ProjectChatActions = Pick<SidebarActions,
  'onArchiveSession' | 'onBranchSession' | 'onDeleteSession' | 'onRetrySessions'>

interface Props {
  actions: ProjectChatActions
  row: SessionInfo
  chatKey?: string
  title: string
  project?: LocalFolderProject
  children: ReactElement
  pinned: boolean
  pinWrites: ReturnType<typeof useSimplifiedPinWrites>
}

export function ProjectChatRow({ actions, row, chatKey, title, project, children, pinned, pinWrites }: Props) {
  const { t } = useI18n()
  const [dialog, setDialog] = useState<'project' | 'section' | 'share'>()
  const [transcript, setTranscript] = useState('')
  const ownerRoute = sessionOwnerRouteFromRow(row)
  const PinIcon = pinned ? PinOff : Pin
  const sectionId = project?.sections?.find(section => chatKey && section.chats.includes(chatKey))?.id

  const fail = (error: unknown) => notifyError(error, t.errors.genericFailure)
  const togglePin = () => { void pinWrites.setPinned(row, !pinned).catch(fail) }
  const archive = () => actions.onArchiveSession(row.id, row)
  const { rowActions: cmds, onCloseAutoFocus, renameDialog } = useSessionActions({
    sessionId: row.id, profile: row.profile, title, ownerRoute, pinned, unread: row.unread === true,
    onPin: pinWrites.pending(row) ? undefined : togglePin,
    onToggleUnread: () => {
      void mutateSessionHttp(row.id, 'PATCH', { unread: !row.unread },
        { connectionId: row.connection_id || undefined, profile: row.profile || 'default' })
        .then(() => actions.onRetrySessions()).catch(fail)
    },
    onArchive: archive,
    onBranch: () => actions.onBranchSession(row.id, row.profile, row),
    onDelete: () => actions.onDeleteSession(row.id, row)
  })

  async function copy(value: string) {
    await writeClipboardText(value)
    notify({ durationMs: 2000, kind: 'success', message: 'Copied' })
  }

  async function readTranscript(share: boolean) {
    const { messages } = await getAllSessionMessages(row.id, ownerRoute ?? row.profile)
    const text = toChatMessages(messages)
      .filter(message => message.role === 'user' || message.role === 'assistant')
      .map(message => {
        const body = chatMessageText(message).trim()
        return body ? '## ' + (message.role === 'user' ? 'You' : 'SMPL AI') + '\n\n' + body : ''
      })
      .filter(Boolean)
    const markdown = ['# ' + title, ...text].join('\n\n')
    if (!share) return copy(markdown)
    setTranscript(markdown)
    setDialog('share')
  }

  function download() {
    const url = URL.createObjectURL(new Blob([transcript], { type: 'text/markdown;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = (title.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 80) || 'Chat') + '.md'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return <>
    <ActionsContextMenu ariaLabel={t.sidebar.row.sessionActions}
      contentClassName="smpl-project-menu smpl-project-context" onCloseAutoFocus={onCloseAutoFocus}
      items={kit => {
        const action = (command: ActionItemSpec | undefined, Icon: LucideIcon, shortcut?: string, label?: string) =>
          command && (
            <kit.Item onSelect={command.onSelect} disabled={command.disabled} data-shortcut={shortcut}
              className={command.className}>
              <Icon /><span>{label ?? command.label}</span>{shortcut && <kbd>{shortcut}</kbd>}
            </kit.Item>
          )
        return <div onKeyDownCapture={event => {
          if (event.ctrlKey || event.altKey || event.metaKey || event.key.length !== 1) return
          const key = event.key.toUpperCase()
          if (!['R', 'P', 'U', 'W', 'A'].includes(key) || !event.currentTarget.contains(event.target as Node)) return
          const item = event.currentTarget.querySelector<HTMLElement>('[data-shortcut="' + key + '"]:not([data-disabled])')
          if (item) { event.preventDefault(); event.stopPropagation(); item.click() }
        }}>
          {action(cmds.rename, Pencil, 'R')}
          {action(cmds.pin, PinIcon, 'P')}
          {action(cmds.read, Eye, 'U')}
          {action(cmds.newWindow, AppWindow, 'W', 'Open in new window')}
          {chatKey && <kit.Sub>
            <kit.SubTrigger><Folder /><span>{t.sidebar.projects.moveToProject}</span></kit.SubTrigger>
            <kit.SubContent className="smpl-project-menu">
              {$localFolderProjects.get().map(target => (
                <kit.Item key={target.id} disabled={target.id === project?.id}
                  onSelect={() => fileProjectChat(target.id, chatKey)}>
                  <Folder />{target.name}{target.id === project?.id && <Check className="ms-auto" />}
                </kit.Item>
              ))}
              <kit.Item onSelect={() => setDialog('project')}><FolderPlus />New project</kit.Item>
            </kit.SubContent>
          </kit.Sub>}
          {project && chatKey && <kit.Sub>
            <kit.SubTrigger><List /><span>Move to section</span></kit.SubTrigger>
            <kit.SubContent className="smpl-project-menu">
              {sectionId && <kit.Item onSelect={() => fileProjectChat(project.id, chatKey)}>No section</kit.Item>}
              {project.sections?.map(section => (
                <kit.Item key={section.id} disabled={sectionId === section.id}
                  onSelect={() => fileProjectChat(project.id, chatKey, section.id)}>
                  <List />{section.name}{sectionId === section.id && <Check className="ms-auto" />}
                </kit.Item>
              ))}
              <kit.Item onSelect={() => setDialog('section')}><Plus />New section</kit.Item>
            </kit.SubContent>
          </kit.Sub>}
          <kit.Separator />
          {action(cmds.branch, GitFork, undefined, 'Branch chat')}
          <kit.Separator />
          <kit.Item onSelect={() => void readTranscript(true).catch(fail)}><Share />Share</kit.Item>
          <kit.Sub>
            <kit.SubTrigger><Copy /><span>Copy</span></kit.SubTrigger>
            <kit.SubContent className="smpl-project-menu">
              <kit.Item onSelect={() => void readTranscript(false).catch(fail)}>Copy chat text</kit.Item>
              <kit.Item onSelect={() => void copy(title).catch(fail)}>Copy title</kit.Item>
              <kit.Item onSelect={() => void copy(row.id).catch(fail)}>Copy chat ID</kit.Item>
            </kit.SubContent>
          </kit.Sub>
          <kit.Separator />
          {action(cmds.archive, Archive, 'A')}
          {action(cmds.remove, Trash2, undefined, 'Permanently delete')}
        </div>
      }}>
      <div className="smpl-chat-line" onKeyDown={event => {
        if (event.key !== 'ContextMenu' && !(event.key === 'F10' && event.shiftKey)) return
        event.preventDefault()
        const bounds = event.currentTarget.getBoundingClientRect()
        event.currentTarget.dispatchEvent(new MouseEvent('contextmenu', {
          clientX: bounds.left + bounds.width / 2, clientY: bounds.bottom, bubbles: true
        }))
      }}>
        {children}
        <div className="smpl-chat-tools">
          <button type="button" aria-label={pinned ? t.sidebar.row.unpin : t.sidebar.row.pin}
            disabled={pinWrites.pending(row)} onClick={togglePin}><PinIcon /></button>
          <button type="button" aria-label={t.sidebar.row.archive} onClick={archive}><Archive /></button>
        </div>
      </div>
    </ActionsContextMenu>
    {renameDialog}
    {chatKey && dialog === 'project' && <ProjectSettings onClose={() => setDialog(undefined)}
      onSaved={id => fileProjectChat(id, chatKey)} />}
    {project && chatKey && dialog === 'section' && <SectionDialog project={project}
      onClose={() => setDialog(undefined)} onSaved={id => fileProjectChat(project.id, chatKey, id)} />}
    {dialog === 'share' && <Dialog open onOpenChange={open => { if (!open) { setDialog(undefined); setTranscript('') } }}>
      <DialogContent className="smpl-project-dialog" aria-describedby={undefined}>
        <DialogHeader><DialogTitle>Share chat</DialogTitle></DialogHeader>
        <textarea readOnly aria-label="Chat preview" value={transcript} rows={12} />
        <DialogFooter>
          <Button variant="ghost" onClick={download}><Download />Save Markdown</Button>
          <Button onClick={() => void copy(transcript).catch(fail)}>Copy chat text</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>}
  </>
}
