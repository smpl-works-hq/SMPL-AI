import { EMOJI_FALLBACK, THAI_SANS_FALLBACK } from './font-stacks'
import type { DesktopTheme, DesktopThemeColors } from './types'

// CiteBetter desktop surface and ink colors. The profile IDs stay stable across upgrades.
const paper = {
  paper: '#f8f5ee',
  surface: '#fffdf9',
  sidebar: '#f0ede6',
  ink: '#302d29',
  muted: '#6b645c',
  line: '#ded8ce',
  accent: '#7f463e',
  soft: '#eee1d9',
  onAccent: '#fffdf9',
  hover: '#e8e2d8',
  danger: '#a1352c'
}

const charcoal = {
  paper: '#181817',
  surface: '#20201e',
  sidebar: '#141413',
  ink: '#eee9e1',
  muted: '#b3ada3',
  line: '#353430',
  accent: '#dbab9f',
  soft: '#3b2d28',
  onAccent: '#231b18',
  hover: '#2a2926',
  danger: '#efa59b'
}

function surfaceColors(palette: typeof paper): DesktopThemeColors {
  return {
    background: palette.paper,
    foreground: palette.ink,
    card: palette.surface,
    cardForeground: palette.ink,
    muted: palette.hover,
    mutedForeground: palette.muted,
    popover: palette.surface,
    popoverForeground: palette.ink,
    primary: palette.accent,
    primaryForeground: palette.onAccent,
    secondary: palette.sidebar,
    secondaryForeground: palette.ink,
    accent: palette.soft,
    accentForeground: palette.accent,
    border: palette.line,
    input: palette.line,
    ring: palette.accent,
    destructive: palette.danger,
    destructiveForeground: palette.onAccent,
    sidebarBackground: palette.sidebar,
    sidebarBorder: palette.line,
    userBubble: palette.soft,
    userBubbleBorder: palette.line
  }
}

export const portalTheme: DesktopTheme = {
  name: 'portal',
  label: 'SMPL CiteBetter',
  description: 'Cream and terracotta in light mode, charcoal and rose in dark mode',
  colors: surfaceColors(paper),
  darkColors: surfaceColors(charcoal),
  terminal: {
    foreground: '#302d29',
    black: '#302d29',
    red: '#a1352c',
    green: '#526344',
    yellow: '#947b18',
    blue: '#357ac2',
    magenta: '#8760bc',
    cyan: '#327279',
    white: '#302d29',
    brightBlack: '#6b645c',
    brightRed: '#c44f59',
    brightGreen: '#398251',
    brightYellow: '#b76829',
    brightBlue: '#357ac2',
    brightMagenta: '#b34f8a',
    brightCyan: '#27656d',
    brightWhite: '#302d29'
  },
  darkTerminal: {
    foreground: '#eee9e1',
    black: '#181817',
    red: '#efa59b',
    green: '#b1c497',
    yellow: '#d7c166',
    blue: '#80b6ec',
    magenta: '#ba9ce5',
    cyan: '#91c9c5',
    white: '#eee9e1',
    brightBlack: '#b3ada3',
    brightRed: '#ed8892',
    brightGreen: '#80c99b',
    brightYellow: '#e9a263',
    brightBlue: '#80b6ec',
    brightMagenta: '#e594c1',
    brightCyan: '#a9dad6',
    brightWhite: '#eee9e1'
  },
  typography: {
    fontSans: `"Segoe UI Variable", "Segoe UI", ${THAI_SANS_FALLBACK}, system-ui, sans-serif, ${EMOJI_FALLBACK}`,
    fontMono: '"Cascadia Code", Consolas, monospace',
    fontUrl: '',
    lineHeight: '1.5',
    letterSpacing: '0'
  }
}
