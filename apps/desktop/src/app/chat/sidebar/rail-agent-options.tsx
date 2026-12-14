import { type RefObject, useRef, useState } from 'react'

import { PROFILES_ROUTE, SETTINGS_ROUTE } from '@/app/routes'
import { useStableNavigate } from '@/app/stable-navigate'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Popover, PopoverAnchor } from '@/components/ui/popover'
import { useI18n } from '@/i18n'
import { Globe, MessageSquarePlus, Monitor, Settings, SlidersHorizontal } from '@/lib/icons'
import { machineOrderKey } from '@/store/portal-agent-order'
import { WEB_AGENTS } from '@/store/web-agents'

import { type NewAgentOffer, useMachineStatusText } from './portal/new-agent-offers'
import { PortalNewGroupChatAction } from './portal/portal-group-chats'
import { MarkAllReadMenuItem } from './portal/portal-sidebar-head'
import { DeviceStatusContent } from './simplified-gateway-header'

interface RailAgentOptionsProps {
  offers: NewAgentOffer[]
  grouped: boolean
  setGrouped: (grouped: boolean) => void
  canCreateGroup?: boolean
}

export function RailAgentOptions({ offers, grouped, setGrouped, canCreateGroup }: RailAgentOptionsProps) {
  const { t } = useI18n()
  const navigate = useStableNavigate()
  const status = useMachineStatusText()
  const trigger = useRef<HTMLButtonElement>(null)
  // Resolve the key on every render: switching or reconnecting changes the live panel's owner.
  const [deviceKey, setDeviceKey] = useState<string | null>(null)
  const device = offers.find(offer => machineOrderKey(offer.connectionId) === deviceKey)

  function options(ref: RefObject<HTMLButtonElement | null>, title?: string, createGroup?: () => void) {
    return (
      <Popover modal={false} open={Boolean(device)} onOpenChange={open => { if (!open) setDeviceKey(null) }}>
        <DropdownMenu modal={false}>
          <PopoverAnchor asChild>
            <DropdownMenuTrigger asChild>
              <button aria-label="Agent options" title="Agent options" ref={ref} type="button">
                <SlidersHorizontal aria-hidden />
              </button>
            </DropdownMenuTrigger>
          </PopoverAnchor>
          <DropdownMenuContent align="end" className="smpl-project-menu"
            onCloseAutoFocus={event => { if (device) event.preventDefault() }}>
            <DropdownMenuItem onSelect={() => navigate(PROFILES_ROUTE)}>
              <Settings />{t.profiles.manageProfiles}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => navigate(SETTINGS_ROUTE + '?tab=agents')}>
              <Globe />{WEB_AGENTS.map(agent => agent.label).join(' & ')}
            </DropdownMenuItem>
            {createGroup && (
              <DropdownMenuItem onSelect={createGroup}><MessageSquarePlus />{title}</DropdownMenuItem>
            )}
            <MarkAllReadMenuItem />
            {offers.length > 0 && <DropdownMenuSeparator />}
            {offers.map(offer => (
              <DropdownMenuItem
                aria-label={t.shell.gatewayMenu.deviceActions(offer.label)}
                key={machineOrderKey(offer.connectionId)}
                onSelect={() => setDeviceKey(machineOrderKey(offer.connectionId))}
              >
                <Monitor />
                <span className="truncate">{offer.label}</span>
                <span className="ms-auto ps-3 text-muted-foreground">{status[offer.state]}</span>
              </DropdownMenuItem>
            ))}
            {offers.length > 0 && (
              <DropdownMenuCheckboxItem checked={grouped} onCheckedChange={setGrouped}>
                Group by device
              </DropdownMenuCheckboxItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        {device && (
          <DeviceStatusContent
            machine={device}
            onClose={() => {
              setDeviceKey(null)
              ref.current?.focus()
            }}
          />
        )}
      </Popover>
    )
  }

  return canCreateGroup ? <PortalNewGroupChatAction renderTrigger={options} /> : options(trigger)
}
