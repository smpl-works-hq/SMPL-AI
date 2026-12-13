// @vitest-environment jsdom
import { expect, it } from 'vitest'

import { makeSessionInfo } from '@/test/session-info'

import { $localFolderProjects, addLocalFolder, forgetLocalFolder, groupFolderChats, renameLocalFolder } from './local-folder-projects'

it('matches nested local folders across profiles without taking remote or sibling chats', () => {
  const projects = [{ name: 'Work', path: 'C:/Work' }, { name: 'Paper', path: 'C:/Work/Paper' }]
  const rows = [
    makeSessionInfo({ id: 'a', cwd: 'c:/WORK/paper/drafts', profile: 'writer' }),
    makeSessionInfo({ id: 'b', cwd: 'C:/Work/Paper', profile: 'research', connection_id: 'local' }),
    makeSessionInfo({ id: 'c', cwd: 'C:/Work/Paper', connection_id: 'remote' }),
    makeSessionInfo({ id: 'd', cwd: 'C:/Workshop' })
  ]
  const local = new Set(['local'])
  const { grouped, loose } = groupFolderChats(projects, rows, 'local', local, true)
  expect(grouped.get(projects[0].path)).toEqual([])
  expect(grouped.get(projects[1].path)).toEqual(rows.slice(0, 2))
  expect(loose).toEqual(rows.slice(2))
  expect(groupFolderChats(projects, rows, null, local, false).loose).toContain(rows[0])
})

it('persists each local folder once and supports renaming and removing the shortcut', () => {
  const previous = $localFolderProjects.get()
  try {
    $localFolderProjects.set([])
    addLocalFolder('C:/Work/Paper')
    addLocalFolder('c:/WORK/paper/')
    renameLocalFolder('C:/Work/Paper', 'Manuscript')
    expect(JSON.parse(localStorage.getItem('smpl.desktop.localFolderProjects.v1')!)).toEqual([
      { name: 'Manuscript', path: 'C:/Work/Paper' }
    ])
    forgetLocalFolder('C:/Work/Paper')
    expect($localFolderProjects.get()).toEqual([])
  } finally {
    $localFolderProjects.set(previous)
  }
})
