import { DOTS } from '@/store/web-agents'

export interface DotsGuest extends HTMLElement {
  getURL(): string
  loadURL(url: string): Promise<void>
  insertCSS(css: string): Promise<string>
}

// Keep the conversation header, composer, attachments, activity and dialogs. The history rail
// also has a collapsed version and moves into a drawer in narrow panes.
const conversationCSS = `
  body:has(main) aside:has(nav):not(main aside, [role="dialog"] aside),
  aside:has(nav[aria-label="Chat history" i]),
  #stage-slideover-sidebar,
  [data-testid="sidebar"],
  [data-testid="open-sidebar-button"],
  [data-testid="close-sidebar-button"],
  [data-testid="create-new-chat-button"],
  button[aria-label="Show sidebar" i],
  button[aria-label="Hide sidebar" i],
  button[aria-label="Open sidebar" i],
  button[aria-label="New chat" i] {
    display: none !important;
  }
`

// Only style the Dot itself. The sign-in flow runs in the same persistent browser profile,
// with no injected scripts, access to credentials, or copies of the user's messages.
export function showDotsConversation(view: DotsGuest, fail: () => void) {
  const { origin, pathname } = new URL(DOTS.url)
  let signIn: 'initial' | 'started' | 'complete' = 'initial'
  let returned = false
  let styled = false
  let revision = 0
  let response = 0

  const onFrame = (event: Event) => {
    const { isMainFrame, httpResponseCode } = event as Event & { isMainFrame: boolean; httpResponseCode: number }
    if (!isMainFrame) return
    revision++
    response = httpResponseCode
    styled = false
    view.style.visibility = 'hidden'
  }
  const update = async (current: number) => {
    const url = new URL(view.getURL())
    if (url.href === 'about:blank') return
    if (url.protocol !== 'https:') return fail()
    const chatGPT = url.origin === origin
    const dots = chatGPT && (url.pathname === pathname || url.pathname.startsWith(pathname + '/'))
    const landing = chatGPT && (url.pathname === pathname || url.pathname === pathname + '/')
    const auth = chatGPT
      ? url.pathname.startsWith('/auth/')
      : url.hostname === 'auth.openai.com' || signIn === 'started'

    // The bare public /dots/ page can return marketing content or a worker error.
    // Use the same callback as the Dots site's Log in link. Don't redirect verification challenges.
    const unavailable = response === 401 || response === 404 || response >= 500
    const publicPage = landing && response === 200
    if (signIn === 'initial' && ((chatGPT && url.pathname === '/') || publicPage || (dots && unavailable))) {
      view.style.visibility = 'hidden'
      signIn = 'started'
      await view.loadURL(origin + '/auth/login_with?callback_path=%2Fdots%2F')
      return
    }
    if (dots) {
      if (unavailable || publicPage) return fail()
      if (!styled) {
        await view.insertCSS(conversationCSS)
        if (current !== revision) return
        styled = true
      }
      if (!landing) {
        signIn = 'complete'
        returned = false
      }
    } else if (auth) {
      signIn = 'started'
    } else {
      // Return from login or an unrelated chat once. Never show the general ChatGPT page
      // or keep redirecting an account that cannot open Dots.
      view.style.visibility = 'hidden'
      if (returned) return fail()
      returned = true
      await view.loadURL(DOTS.url)
      return
    }
    view.style.visibility = 'visible'
  }
  const sync = () => {
    const next = ++revision
    void update(next).catch(() => {
      if (revision === next) fail()
    })
  }
  const onNavigation = (event: Event) => {
    if ((event as Event & { isMainFrame: boolean }).isMainFrame) sync()
  }

  view.style.visibility = 'hidden'
  view.addEventListener('did-frame-navigate', onFrame)
  view.addEventListener('dom-ready', sync)
  view.addEventListener('did-navigate-in-page', onNavigation)
  return () => {
    revision++
    view.removeEventListener('did-frame-navigate', onFrame)
    view.removeEventListener('dom-ready', sync)
    view.removeEventListener('did-navigate-in-page', onNavigation)
  }
}
