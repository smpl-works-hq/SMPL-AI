/**
 * A page tile moved to another edge with "Open in split" must keep that edge
 * when the layout resets: reset re-docks every page by its registered hint.
 */
import { afterEach, beforeAll, expect, it } from 'vitest'

import { allPaneIds, findGroupOfPane, group } from '@/components/pane-shell/tree/model'
import {
  $layoutTree,
  adoptContributedPanes,
  declareDefaultTree,
  resetLayoutTree,
  revealTreePane
} from '@/components/pane-shell/tree/store'
import { registry } from '@/contrib/registry'
import { WEB_AGENTS } from '@/store/web-agents'
import { $routeTiles, closeRouteTile, openRouteTile } from '@/store/route-tiles'

import { CONNECTIONS_ROUTE } from '../routes'

import { watchRouteTiles } from './route-tile'

const PAGE_PANE = `route-tile:${CONNECTIONS_ROUTE}`

beforeAll(() => {
  registry.register({
    area: 'panes',
    data: { placement: 'main', uncloseable: true },
    id: 'workspace',
    render: () => null,
    title: 'Chat'
  })
  declareDefaultTree(group(['workspace'], { id: 'grp-main' }))
  watchRouteTiles()
})

afterEach(() => {
  for (const tile of $routeTiles.get()) {
    closeRouteTile(tile.path)
  }
})

const order = () => allPaneIds($layoutTree.get()!)

it.each(WEB_AGENTS)('fronts $label in the workspace on first click and reuses its tab on return', ({ path }) => {
  const pane = 'route-tile:' + path
  const workspace = () => findGroupOfPane($layoutTree.get()!, 'workspace')
  openRouteTile(path, 'center')
  expect(workspace()?.active).toBe(pane)
  revealTreePane('workspace')
  expect(workspace()?.active).toBe('workspace')
  openRouteTile(path, 'center')
  expect(workspace()?.active).toBe(pane)
  expect(order().filter(id => id === pane)).toHaveLength(1)
})

it('re-docks a page on the edge it was moved to when the layout resets', () => {
  openRouteTile(CONNECTIONS_ROUTE, 'left')
  adoptContributedPanes()
  expect(order()).toEqual([PAGE_PANE, 'workspace'])

  openRouteTile(CONNECTIONS_ROUTE, 'right')
  expect(order()).toEqual(['workspace', PAGE_PANE])

  resetLayoutTree()
  expect(order()).toEqual(['workspace', PAGE_PANE])
})
