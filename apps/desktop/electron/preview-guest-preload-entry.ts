// Preload for the preview pane's `<webview>` guests. main.ts installs this
// file on the preview family and on the isolated SMPL dashboard partition.
//
// The guest runs with contextIsolation, so this preload shares the guest's
// DOM but never its JavaScript world. A preview page's `target="_blank"`
// anchors (Streamlit traceback's "Ask Google" / "Ask …" buttons —
// #112941) are intercepted here in the DOM's capture phase and handed to the
// host renderer via `sendToHost`; the host admits the scheme and routes the
// URL through the audited `hermes:openExternal` channel. A guest URL never
// becomes an Electron popup and this side never opens anything by itself.
//
// Preview guests have no window.open bridge. The dedicated dashboard partition
// can additionally suggest a sign-in link for the user to explicitly open.

import { installGuestExternalHandoff } from './preview-guest-preload'

const electron = require('electron') as {
  contextBridge: Electron.ContextBridge
  ipcRenderer: { sendToHost(channel: string, ...args: unknown[]): void }
}

installGuestExternalHandoff({
  addEventListener: (type, listener, capture) => document.addEventListener(type, listener, capture),
  sendToHost: (channel, ...args) => electron.ipcRenderer.sendToHost(channel, ...args)
})

// The upstream OAuth and account-link buttons call window.open after an async
// request. Keep Chromium popups disabled. The host shows the destination origin
// and requires a separate click before handing a suggested link to the OS.
if (process.argv.includes('--smpl-dashboard-guest') && window.top === window && location.hostname === '127.0.0.1') {
  electron.contextBridge.exposeInMainWorld('smplSuggestLink', (url: unknown) => {
    if (typeof url === 'string' && url.length <= 16384) {
      electron.ipcRenderer.sendToHost('smpl-dashboard-popup', url)
    }
  })
  electron.contextBridge.executeInMainWorld({
    func: () => {
      const guest = window as Window & typeof globalThis & { smplSuggestLink(url: string): void }
      const open = window.open.bind(window)
      window.open = (url, target, features) => {
        if (target === '_blank' && url && features === 'noopener,noreferrer') {
          guest.smplSuggestLink(String(url))
          return null
        }
        return open(url, target, features)
      }
    }
  })
}
