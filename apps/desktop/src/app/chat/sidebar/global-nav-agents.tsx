import { type ReactNode, useState } from 'react'

import { useAgentRoster } from '@/app/agent-settings/use-agent-roster'
import { AgentOrb } from '@/components/ui/agent-orb'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { useI18n } from '@/i18n'
import { Settings } from '@/lib/icons'
import { openRosterBot } from '@/plugins/hermes-bots/roster-actions'
import { clearPendingPortalProjectNewChat } from '@/store/portal-projects'

import type { NewSessionSplitHandler } from '../new-session-drag'

import { useAgentRosterRow } from './agent-sections'
import { useWebAgents, WebAgentRow } from './web-agent-row'
import { useBotModeLoaded } from './simplified-bot-chat-row'
import { newSessionSplitTarget } from './simplified-new-session-model'
import type { SimplifiedAgent } from './use-simplified-agents'

function AgentChoice({ agent, onPick, onSplit }: {
  agent: SimplifiedAgent
  onPick: () => void
  onSplit: NewSessionSplitHandler
}) {
  const botMode = useBotModeLoaded()
  const bot = useAgentRosterRow(agent)
  const open = () => {
    onPick()
    if (botMode) {
      void openRosterBot(bot, { intent: 'tab', label: agent.label })
    } else {
      clearPendingPortalProjectNewChat()
      onSplit('center', newSessionSplitTarget(agent))
    }
  }

  return (
    <button aria-label={`${agent.label} · ${agent.gateway}`} className="smpl-agent-choice" onClick={open} type="button">
      <AgentOrb connectionId={agent.connectionId} profile={agent.profile} size={28} />
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-medium">{agent.label}</span>
        <span className="truncate text-xs text-muted-foreground">{agent.gateway}</span>
      </span>
    </button>
  )
}

function AgentChoices({ onPick, onSplit }: { onPick: () => void; onSplit: NewSessionSplitHandler }) {
  const { t } = useI18n()
  const { agents, failed, retry } = useAgentRoster()
  const webAgents = useWebAgents().map(agent => (
    <WebAgentRow agent={agent} key={agent.path} onPick={onPick} />
  ))
  if (failed) {
    return <>{webAgents}<div role="alert">{t.profiles.failedLoad} <Button onClick={retry} variant="ghost">{t.common.retry}</Button></div></>
  }
  if (!agents.length) {
    return <>{webAgents}<p role="status">{t.common.loading}</p></>
  }
  return (
    <div className="flex max-h-[55vh] flex-col overflow-y-auto">
      {webAgents}
      {agents.map(agent => <AgentChoice agent={agent} key={agent.id} onPick={onPick} onSplit={onSplit} />)}
    </div>
  )
}

export function GlobalNavAgents({ children, active, onManage, onPick, onSplit }: {
  children: ReactNode
  active: boolean
  onManage: () => void
  onPick: () => void
  onSplit: NewSessionSplitHandler
}) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const label = t.simplifiedAgents.agents
  return (
    <div className="smpl-nav-agents">
      <Dialog onOpenChange={setOpen} open={open}>
        <DialogTrigger asChild>
          <button aria-label={label} className="portal-nav-row" data-nav-spot="profiles" title={label} type="button">
            <span aria-hidden className="portal-nav-row-icon">{children}</span>
            <span className="portal-nav-row-label">{label}</span>
          </button>
        </DialogTrigger>
        <DialogContent aria-describedby={undefined} className="sm:max-w-sm">
          <DialogHeader><DialogTitle>{label}</DialogTitle></DialogHeader>
          <AgentChoices
            onPick={() => {
              setOpen(false)
              onPick()
            }}
            onSplit={onSplit}
          />
        </DialogContent>
      </Dialog>
      <button
        aria-current={active ? 'page' : undefined}
        aria-label={t.profiles.manageProfiles}
        className="smpl-agent-settings"
        onClick={onManage}
        title={t.profiles.manageProfiles}
        type="button"
      >
        <Settings aria-hidden size={15} />
      </button>
    </div>
  )
}
