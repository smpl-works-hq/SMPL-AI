import { compactNumber } from '@hermes/shared'
import { useStore } from '@nanostores/react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router'

import { SegmentedControl } from '@/components/ui/segmented-control'
import { getCronJobs, getGlobalModelInfo, getStatus, getUsageAnalytics, listAllProfileSessions } from '@/hermes'
import { useI18n } from '@/i18n'
import { sessionTitle } from '@/lib/chat-runtime'
import { Activity, BarChart3, Clock, Cpu, MessageCircle, Puzzle, RefreshCw, Terminal } from '@/lib/icons'
import { formatDateTime } from '@/lib/time'
import { $activeConnectionId } from '@/store/connections'
import { $activeGatewayProfile } from '@/store/profile'

import { useAgentOverviewCopy } from '../agent-settings/overview-copy'
import { useSkillsQuery } from '../capabilities/skills/skills-data'
import { UsagePanel } from '../command-center'
import type { UsagePeriod } from '../command-center/header'
import { CRON_ROUTE, sessionRoute, SETTINGS_ROUTE } from '../routes'
import { routineStatus, routineTitle } from '../routines/routine-model'
import { useRoutinesCopy } from '../routines/routines-copy'
import { refOf, routineKey, selectRoutine } from '../routines/routines-store'
import { SettingsContent } from './primitives'
import { SettingsCard, SettingsEmptyRow, SettingsLinkRow, SettingsOverview } from './settings-card'
import { useSettingsHomeCopy } from './settings-home-copy'
import { SystemLogs } from './system'

import './dashboard.css'

type Section = 'usage' | 'sessions' | 'models' | 'skills' | 'routines' | 'logs'

export function Dashboard() {
  const { t, locale } = useI18n()
  const cc = t.commandCenter
  const copy = useSettingsHomeCopy()
  const agentCopy = useAgentOverviewCopy()
  const routinesCopy = useRoutinesCopy()
  const navigate = useNavigate()
  const profile = useStore($activeGatewayProfile) || 'default'
  const connectionId = useStore($activeConnectionId)
  const scope = { connectionId, profile }
  const [section, setSection] = useState<Section>('usage')
  const [period, setPeriod] = useState<UsagePeriod>(30)
  const [search, setSearch] = useState('')
  const [logRevision, setLogRevision] = useState(0)
  const tabs = [
    ['usage', cc.sections.usage, BarChart3],
    ['sessions', cc.sections.sessions, MessageCircle],
    ['models', copy.sections.models.title, Cpu],
    ['skills', t.skills.tabSkills, Puzzle],
    ['routines', agentCopy.routines, Clock],
    ['logs', cc.logs, Terminal]
  ] as const

  const status = useQuery({
    queryKey: ['dashboard', scope, 'status'],
    queryFn: () => getStatus(scope),
    refetchInterval: 30000,
    retry: false
  })
  const model = useQuery({
    queryKey: ['dashboard', scope, 'model'],
    queryFn: () => getGlobalModelInfo(scope),
    retry: false
  })
  const showPeriod = section === 'usage' || section === 'models'
  const usage = useQuery({
    queryKey: ['dashboard', scope, 'usage', period],
    queryFn: () => getUsageAnalytics(period, scope),
    enabled: showPeriod
  })
  const sessions = useInfiniteQuery({
    queryKey: ['dashboard', scope, 'sessions'],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => listAllProfileSessions(30, 0, 'exclude', 'recent', profile, {}, pageParam),
    getNextPageParam: last => {
      const next = last.offset + last.sessions.length
      return last.sessions.length && next < last.total ? next : undefined
    },
    enabled: section === 'sessions'
  })
  const skills = useSkillsQuery(scope, section === 'skills')
  const routines = useQuery({
    queryKey: ['dashboard', scope, 'routines'],
    queryFn: () => getCronJobs(profile),
    enabled: section === 'routines'
  })
  const active = { usage, models: usage, sessions, skills, routines, logs: null }[section]
  const refreshing = status.isFetching || model.isFetching || active?.isFetching
  const refresh = () => {
    void status.refetch()
    void model.refetch()
    if (active) void active.refetch()
    else setLogRevision(revision => revision + 1)
  }

  const health = status.isError ? undefined : status.data
  const healthy =
    health?.gateway_running && health.gateway_heartbeat_stale_s == null && health.gateway_state !== 'degraded'
  const currentModel = model.isError ? undefined : model.data
  const rows = sessions.data?.pages.flatMap(page => page.sessions) ?? []
  const matches = skills.data?.filter(skill =>
    [skill.name, skill.category, skill.description].join(' ').toLowerCase().includes(search.trim().toLowerCase())
  )
  const models = usage.data?.by_model ?? []
  const error = (
    <div className="smpl-dashboard-message" role="alert">
      {t.errors.genericFailure}
      <button type="button" onClick={() => void active?.refetch()}>
        {cc.retry}
      </button>
    </div>
  )

  return (
    <SettingsContent>
      <SettingsOverview className="smpl-dashboard">
        <SettingsCard>
          <div className="smpl-dashboard-summary">
            <div className="smpl-dashboard-detail">
              <strong>{profile}</strong>
              <span>
                {health ? (
                  <>
                    <i data-running={healthy} />
                    {!health.gateway_running ? cc.gatewayStopped : healthy ? cc.gatewayRunning : t.common.error}
                  </>
                ) : status.isError ? (
                  t.common.error
                ) : (
                  t.common.loading
                )}
              </span>
            </div>
            <div className="smpl-dashboard-detail">
              <strong>{currentModel?.model || (model.isPending ? t.common.loading : '—')}</strong>
              <span>{model.isError ? t.errors.genericFailure : currentModel?.provider}</span>
            </div>
            <div className="smpl-dashboard-actions">
              <button type="button" onClick={() => void navigate(SETTINGS_ROUTE + '?tab=system')}>
                <Activity aria-hidden size={16} />
                {cc.sections.system}
              </button>
              <button
                type="button"
                aria-label={t.common.refresh}
                title={t.common.refresh}
                disabled={refreshing}
                onClick={refresh}
              >
                <RefreshCw aria-hidden size={16} />
              </button>
            </div>
          </div>
          {health && (
            <div className="smpl-dashboard-version">
              {health.version && health.version !== '0.0.0'
                ? cc.hermesActiveSessions(health.version, health.active_sessions)
                : cc.activeChats + ' ' + health.active_sessions}
            </div>
          )}
        </SettingsCard>

        <div className="smpl-dashboard-tabs" role="group" aria-label={copy.dashboardLabel}>
          {tabs.map(([id, label, Icon]) => (
            <button type="button" key={id} aria-pressed={section === id} onClick={() => setSection(id)}>
              <Icon aria-hidden size={16} />
              {label}
            </button>
          ))}
        </div>

        <SettingsCard>
          {showPeriod && (
            <div className="usage-settings-toolbar">
              <SegmentedControl
                options={[7, 30, 90].map(days => ({ id: String(days), label: cc.days(days) }))}
                value={String(period)}
                onChange={id => setPeriod(Number(id) as UsagePeriod)}
              />
            </div>
          )}
          {section === 'models' && (
            <SettingsLinkRow
              title={copy.modelsRowLabel}
              description={currentModel?.model}
              onClick={() => void navigate(SETTINGS_ROUTE + '?tab=config:model')}
            />
          )}
          {section === 'skills' && (
            <>
              <SettingsLinkRow
                title="SMPL AI Market"
                description={copy.rows.market}
                onClick={() => void navigate(SETTINGS_ROUTE + '?tab=market')}
              />
              <input
                className="smpl-dashboard-search"
                type="search"
                aria-label={t.skills.searchSkills}
                placeholder={t.skills.searchSkills}
                value={search}
                onChange={event => setSearch(event.target.value)}
              />
            </>
          )}
          {section === 'routines' && (
            <SettingsLinkRow title={routinesCopy.openRoutines} onClick={() => void navigate(CRON_ROUTE)} />
          )}
          {active?.isError && !(section === 'sessions' && sessions.isFetchNextPageError) && error}
          {active?.isPending && (
            <div className="smpl-dashboard-message" role="status">
              {t.common.loading}
            </div>
          )}
          {section === 'usage' && usage.isSuccess && (
            <div className="global-settings-card-body usage-settings-panel">
              <UsagePanel
                error=""
                loading={false}
                onRefresh={() => void usage.refetch()}
                period={period}
                usage={usage.data}
              />
            </div>
          )}
          {section === 'models' &&
            usage.isSuccess &&
            (models.length ? (
              models.map(entry => (
                <div className="smpl-dashboard-item" key={entry.model}>
                  <div className="smpl-dashboard-detail">
                    <strong>{entry.model}</strong>
                    <span>
                      {cc.statApiCalls} · {compactNumber(entry.api_calls)}
                    </span>
                  </div>
                  <span>
                    {cc.statTokens} · {compactNumber(entry.input_tokens)} / {compactNumber(entry.output_tokens)}
                  </span>
                </div>
              ))
            ) : (
              <SettingsEmptyRow title={cc.noModelUsage} />
            ))}
          {section === 'sessions' && sessions.data && (
            <>
              {!rows.length && <SettingsEmptyRow title={cc.noSessions} />}
              {rows.map(row => (
                <SettingsLinkRow
                  key={row.id}
                  title={sessionTitle(row)}
                  description={row.model}
                  meta={formatDateTime(new Date(row.last_active * 1000), locale)}
                  onClick={() =>
                    void navigate(
                      sessionRoute(row.id, {
                        connectionId: row.connection_id || connectionId || 'local',
                        profile: row.profile || profile
                      })
                    )
                  }
                />
              ))}
              {sessions.hasNextPage && (
                <div className="smpl-dashboard-message">
                  {sessions.isFetchNextPageError && t.errors.genericFailure}
                  <button type="button" disabled={sessions.isFetching} onClick={() => void sessions.fetchNextPage()}>
                    {sessions.isFetchNextPageError ? cc.retry : t.sidebar.loadMore}
                  </button>
                </div>
              )}
            </>
          )}
          {section === 'skills' &&
            skills.isSuccess &&
            (matches?.length ? (
              matches.map(skill => (
                <div className="smpl-dashboard-item" key={skill.name}>
                  <div className="smpl-dashboard-detail">
                    <strong>{skill.name}</strong>
                    <span>{skill.description || skill.category}</span>
                  </div>
                  <span>{skill.enabled ? t.messaging.enabled : t.messaging.disabled}</span>
                </div>
              ))
            ) : (
              <SettingsEmptyRow title={search ? cc.noResults : t.skills.noSkillsTitle} />
            ))}
          {section === 'routines' &&
            routines.isSuccess &&
            (routines.data.length ? (
              routines.data.map(job => (
                <SettingsLinkRow
                  key={routineKey(job)}
                  title={routineTitle(job)}
                  description={routinesCopy.status[routineStatus(job, false)]}
                  meta={job.next_run_at && formatDateTime(new Date(job.next_run_at), locale)}
                  onClick={() => {
                    selectRoutine(refOf(job))
                    void navigate(CRON_ROUTE)
                  }}
                />
              ))
            ) : (
              <SettingsEmptyRow title={t.cron.emptyTitleNew} />
            ))}
          {section === 'logs' && (
            <div className="global-settings-card-body">
              <SystemLogs key={JSON.stringify(scope)} open revision={logRevision} />
            </div>
          )}
        </SettingsCard>
      </SettingsOverview>
    </SettingsContent>
  )
}
