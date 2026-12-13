import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import type { Extension } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { tags as t } from '@lezer/highlight'

// Keep the editor's syntax colors within the Journal palettes.
interface EditorPalette {
  comment: string
  constant: string
  entity: string
  fg: string
  keyword: string
  number: string
  string: string
  tag: string
  type: string
}

const DARK: EditorPalette = {
  comment: '#a3b4b5',
  constant: '#a6b0e8',
  entity: '#e9aed2',
  fg: '#edf5ee',
  keyword: '#ff9c99',
  number: '#f0b887',
  string: '#92dada',
  tag: '#a9efcf',
  type: '#f0b995'
}

const LIGHT: EditorPalette = {
  comment: '#4b5e7d',
  constant: '#234fc3',
  entity: '#7650a7',
  fg: '#142343',
  keyword: '#ac3f6f',
  number: '#905015',
  string: '#126076',
  tag: '#4d7527',
  type: '#873560'
}

function makeHighlightStyle(p: EditorPalette): HighlightStyle {
  return HighlightStyle.define([
    { color: p.keyword, tag: [t.keyword, t.modifier, t.controlKeyword, t.operatorKeyword, t.moduleKeyword] },
    { color: p.string, tag: [t.string, t.special(t.string), t.attributeValue] },
    { color: p.tag, tag: [t.regexp, t.escape] },
    { color: p.comment, fontStyle: 'italic', tag: [t.comment, t.lineComment, t.blockComment, t.docComment] },
    {
      color: p.entity,
      tag: [
        t.function(t.variableName),
        t.function(t.propertyName),
        t.definition(t.function(t.variableName)),
        t.labelName
      ]
    },
    { color: p.number, tag: [t.number, t.bool, t.atom] },
    { color: p.constant, tag: [t.constant(t.variableName), t.standard(t.variableName)] },
    { color: p.type, tag: [t.typeName, t.className, t.namespace] },
    { color: p.tag, tag: [t.tagName] },
    { color: p.constant, tag: [t.attributeName, t.propertyName] },
    { color: p.fg, tag: [t.variableName] },
    { color: p.fg, tag: [t.operator, t.punctuation, t.separator, t.bracket, t.angleBracket, t.derefOperator] },
    { color: p.comment, tag: [t.meta, t.processingInstruction] },
    { color: p.constant, tag: [t.link, t.url], textDecoration: 'underline' },
    { color: p.constant, fontWeight: 'bold', tag: [t.heading] },
    { fontWeight: 'bold', tag: [t.strong] },
    { fontStyle: 'italic', tag: [t.emphasis] },
    { color: p.keyword, tag: [t.deleted, t.invalid] }
  ])
}

const DARK_STYLE = makeHighlightStyle(DARK)
const LIGHT_STYLE = makeHighlightStyle(LIGHT)

// Editor chrome (caret, selection, active line, gutters) on a transparent
// background so the pane surface shows through, paired with the matching
// GitHub highlight style.
export function githubEditorTheme(dark: boolean): Extension {
  const p = dark ? DARK : LIGHT

  return [
    EditorView.theme(
      {
        '&': { backgroundColor: 'transparent', color: p.fg },
        '&.cm-focused .cm-selectionBackground, .cm-content ::selection, .cm-selectionBackground': {
          backgroundColor: dark ? 'rgba(56,139,253,0.25)' : 'rgba(84,174,255,0.28)'
        },
        // Match the read view's gutter: dim, right-aligned line numbers.
        '.cm-content': { caretColor: p.fg },
        '.cm-cursor, .cm-dropCursor': { borderLeftColor: p.fg },
        '.cm-gutters': { backgroundColor: 'transparent', border: 'none' }
      },
      { dark }
    ),
    syntaxHighlighting(dark ? DARK_STYLE : LIGHT_STYLE)
  ]
}
