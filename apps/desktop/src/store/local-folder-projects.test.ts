// @vitest-environment jsdom
import { expect, it } from 'vitest'

import { makeSessionInfo } from '@/test/session-info'

import { $localFolderProjects, forgetLocalFolder, groupFolderChats, readProjects, rememberProjectChat, saveFolderProject } from './local-folder-projects'

it('matches nested local folders across profiles without taking remote or sibling chats', () => {
  const projects = readProjects([{ name: 'Work', path: 'C:/Work' }, { name: 'Paper', path: 'C:/Work/Paper' }])
  const rows = [
    makeSessionInfo({ id: 'a', cwd: 'c:/WORK/paper/drafts', profile: 'writer' }),
    makeSessionInfo({ id: 'b', cwd: 'C:/Work/Paper', profile: 'research', connection_id: 'local' }),
    makeSessionInfo({ id: 'c', cwd: 'C:/Work/Paper', connection_id: 'remote' }),
    makeSessionInfo({ id: 'd', cwd: 'C:/Workshop' })
  ]
  const local = new Set(['local'])
  const { grouped, loose } = groupFolderChats(projects, rows, 'local', local, true)
  expect(grouped.get(projects[0].id)).toEqual([])
  expect(grouped.get(projects[1].id)).toEqual(rows.slice(0, 2))
  expect(loose).toEqual(rows.slice(2))
  expect(groupFolderChats(projects, rows, null, local, false).loose).toContain(rows[0])
})

it('creates named projects without folders and keeps explicit chats when folders change', () => {
  const previous = $localFolderProjects.get()
  try {
    $localFolderProjects.set([])
    saveFolderProject('Manuscript', [])
    const { id } = $localFolderProjects.get()[0]
    rememberProjectChat(id, 'local', 'writer', 'draft')
    saveFolderProject('Manuscript notes', ['C:/Work/Paper', 'c:/WORK/paper/', 'D:/Sources'], id)
    const projects = readProjects(JSON.parse(localStorage.getItem('smpl.desktop.localFolderProjects.v1')!))
    expect(projects[0].folders).toEqual(['C:/Work/Paper', 'D:/Sources'])
    const rows = [
      makeSessionInfo({ id: 'draft', profile: 'writer', cwd: null }),
      makeSessionInfo({ id: 'notes', cwd: 'D:/Sources/notes' }),
      makeSessionInfo({ id: 'draft', profile: 'reader', cwd: null })
    ]
    const result = groupFolderChats(projects, rows, 'local', new Set(['local']), true)
    expect(result.grouped.get(id)).toEqual(rows.slice(0, 2))
    expect(result.loose).toEqual(rows.slice(2))
    forgetLocalFolder(id)
    expect($localFolderProjects.get()).toEqual([])
  } finally {
    $localFolderProjects.set(previous)
  }
})
