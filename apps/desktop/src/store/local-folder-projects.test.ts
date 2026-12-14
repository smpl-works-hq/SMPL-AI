// @vitest-environment jsdom
import { expect, it } from 'vitest'

import { makeSessionInfo } from '@/test/session-info'

import {
  $localFolderProjects, fileProjectChat, forgetLocalFolder, groupFolderChats, inheritProjectChat, localChatKey,
  readProjects, rememberProjectChat, removeProjectSection, saveFolderProject, saveProjectSection
} from './local-folder-projects'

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

it('moves project chats by owner and keeps them when their section is removed', () => {
  const previous = $localFolderProjects.get()
  try {
    $localFolderProjects.set([])
    const first = saveFolderProject('Work', ['/work'])!
    const second = saveFolderProject('Reading', [], undefined, 'Book')!
    const section = saveProjectSection(second, 'Drafts')!
    const chat = makeSessionInfo({ id: 'notes', profile: 'writer', connection_id: 'local', cwd: '/work' })
    const other = { ...chat, profile: 'reader' }
    const remote = { ...chat, connection_id: 'server' }
    const key = localChatKey(chat, null)
    fileProjectChat(first, key)
    fileProjectChat(second, key, section)
    const projects = readProjects(JSON.parse(localStorage.getItem('smpl.desktop.localFolderProjects.v1')!))
    expect(projects[0].chats).toEqual([])
    expect(projects[1]).toMatchObject({ icon: 'Book', sections: [{ name: 'Drafts', chats: [key] }] })
    const { grouped, loose } = groupFolderChats(projects, [chat, other, remote], 'local', new Set(['local']), true)
    expect(grouped.get(first)).toEqual([other])
    expect(grouped.get(second)).toEqual([chat])
    expect(loose).toEqual([remote])
    inheritProjectChat('local', 'writer', 'notes', 'branch')
    const branch = localChatKey({ ...chat, id: 'branch' }, null)
    expect($localFolderProjects.get()[1].sections?.[0].chats).toEqual([key, branch])
    removeProjectSection(second, section)
    expect($localFolderProjects.get()[1]).toMatchObject({ chats: [key, branch], sections: [] })
    expect(chat.cwd).toBe('/work')
  } finally {
    $localFolderProjects.set(previous)
  }
})
