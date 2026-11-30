/* Editor de código Dart (CodeMirror 6 + modo Dart) con la paleta Konrad. */
import { useMemo, useRef } from 'react'
import CodeMirror from '@uiw/react-codemirror'
import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language'
import { dart } from '@codemirror/legacy-modes/mode/clike'
import { Decoration, EditorView, keymap, ViewPlugin, type DecorationSet } from '@codemirror/view'
import { Prec, RangeSetBuilder } from '@codemirror/state'
import { tags } from '@lezer/highlight'

const lenguajeDart = StreamLanguage.define(dart)

const tema = EditorView.theme(
  {
    '&': { backgroundColor: 'var(--code-bg)', color: '#ece6f5', fontSize: '14px', borderRadius: '0 0 12px 12px' },
    '.cm-content': { fontFamily: 'var(--font-mono)', padding: '12px 0', caretColor: '#cced00' },
    '.cm-gutters': { backgroundColor: 'transparent', color: '#7d6f96', border: 'none', fontFamily: 'var(--font-mono)' },
    '.cm-activeLine': { backgroundColor: 'rgba(255,255,255,0.04)' },
    '.cm-activeLineGutter': { backgroundColor: 'transparent', color: '#cced00' },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#cced00', borderLeftWidth: '2px' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': { backgroundColor: 'rgba(204, 237, 0, 0.22) !important' },
    '&.cm-focused': { outline: 'none' },
    '.cm-scroller': { lineHeight: '1.65' },
    '.cm-linea-error': { backgroundColor: 'rgba(237, 17, 100, 0.18)', boxShadow: 'inset 3px 0 0 #ed1164' },
    '.cm-matchingBracket': { backgroundColor: 'rgba(79,149,149,0.35)', outline: 'none' },
  },
  { dark: true },
)

const colores = HighlightStyle.define([
  { tag: tags.keyword, color: '#ff7aa9', fontWeight: '600' },
  { tag: [tags.string, tags.special(tags.string)], color: '#d6f05a' },
  { tag: tags.number, color: '#7fd6d6' },
  { tag: [tags.bool, tags.null, tags.atom], color: '#ffb86b' },
  { tag: tags.comment, color: '#8f80a8', fontStyle: 'italic' },
  { tag: [tags.typeName, tags.className, tags.standard(tags.name)], color: '#c9adec' },
  { tag: tags.meta, color: '#7fd6d6' },
  { tag: tags.operator, color: '#e6dcf5' },
  { tag: tags.variableName, color: '#ece6f5' },
  { tag: tags.definition(tags.variableName), color: '#8ec5ff' },
  { tag: tags.propertyName, color: '#a9d8ff' },
])

function marcarLinea(linea: number) {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet
      constructor(view: EditorView) { this.decorations = this.construir(view) }
      update(u: { docChanged: boolean; view: EditorView }) { if (u.docChanged) this.decorations = this.construir(u.view) }
      construir(view: EditorView): DecorationSet {
        const b = new RangeSetBuilder<Decoration>()
        if (linea >= 1 && linea <= view.state.doc.lines) {
          const l = view.state.doc.line(linea)
          b.add(l.from, l.from, Decoration.line({ class: 'cm-linea-error' }))
        }
        return b.finish()
      }
    },
    { decorations: (v) => v.decorations },
  )
}

export interface PropsEditor {
  valor: string
  onCambio?: (v: string) => void
  onEjecutar?: () => void
  soloLectura?: boolean
  alto?: string
  lineaError?: number
  etiqueta?: string
  archivo?: string
}

export function EditorDart({ valor, onCambio, onEjecutar, soloLectura, alto = '220px', lineaError, etiqueta = 'Editor de código Dart', archivo = 'main.dart' }: PropsEditor) {
  const ejecutarRef = useRef(onEjecutar)
  ejecutarRef.current = onEjecutar
  const extensiones = useMemo(() => {
    const ext = [
      lenguajeDart,
      syntaxHighlighting(colores),
      tema,
      EditorView.contentAttributes.of({ 'aria-label': etiqueta }),
      Prec.highest(keymap.of([{ key: 'Mod-Enter', run: () => { ejecutarRef.current?.(); return true } }])),
    ]
    if (lineaError) ext.push(marcarLinea(lineaError))
    return ext
  }, [lineaError, etiqueta])

  return (
    <div className="dart-editor">
      <div className="code-head">
        <span><span className="dots" aria-hidden><i /><i /><i /></span>{archivo}</span>
        {!soloLectura && onEjecutar && <span className="dart-atajo">Ctrl + Enter para ejecutar</span>}
        {soloLectura && <span className="dart-atajo">solo lectura</span>}
      </div>
      <CodeMirror
        value={valor}
        onChange={(v) => onCambio?.(v)}
        editable={!soloLectura}
        readOnly={soloLectura}
        theme="none"
        minHeight={alto}
        extensions={extensiones}
        basicSetup={{ lineNumbers: true, foldGutter: false, highlightActiveLine: !soloLectura, highlightActiveLineGutter: !soloLectura, autocompletion: false, bracketMatching: true, closeBrackets: true, indentOnInput: true, tabSize: 2 }}
        indentWithTab
      />
    </div>
  )
}
