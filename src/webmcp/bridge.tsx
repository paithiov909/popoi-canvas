import { memo, useEffect, useState } from 'react'
import { useWebMCP } from 'use-webmcp-tool'
import type { Editor, Preview } from '../core/editor'
import type { Doc } from '../core/model'
import type { Nodes } from '../render/Artwork'
import { bounds, measureObjects } from '../render/measure'
import { dataURL, fontStatus, loadFont } from '../render/resources'
import { download, exportImage, saveProject } from '../io'
import { createTools, type CanvasTool, type CanvasHost } from './tools'

// Only resolve against the exact revision and mode that the caller asked to measure.
export function sceneMonitor(editor: Editor) {
  let rendered: { doc: Doc; preview: Preview; scale: number; error: string } | undefined
  const events = new EventTarget()
  function update(doc: Doc, preview: Preview, scale: number, error: string) {
    rendered = { doc, preview, scale, error }
    events.dispatchEvent(new Event('render'))
  }
  function waitForRender(signal: AbortSignal) {
    const { doc, preview } = editor.getState()
    return new Promise<{ width: number; height: number; scale: number }>((resolve, reject) => {
      const deadline = AbortSignal.any([signal, AbortSignal.timeout(20000)])
      const unsubscribe = editor.subscribe(check)
      function cleanup() {
        unsubscribe()
        deadline.removeEventListener('abort', check)
        events.removeEventListener('render', check)
      }
      function check() {
        const current = editor.getState()
        if (deadline.aborted) reject(deadline.reason)
        else if (doc !== current.doc || preview !== current.preview)
          reject(Error('描画待ちの間に作品または表示が変更されました'))
        else if (rendered?.doc !== doc || rendered.preview !== preview) return
        else if (rendered.error) reject(Error(rendered.error))
        else resolve({ width: doc.width, height: doc.height, scale: rendered.scale })
        cleanup()
      }
      deadline.addEventListener('abort', check)
      events.addEventListener('render', check)
      check()
    })
  }
  return {
    update,
    waitForRender,
    invalidate: () => {
      rendered = undefined
    },
  }
}

export function browserTools(
  editor: Editor,
  nodes: Nodes,
  actions: Pick<CanvasHost, 'replace' | 'preview' | 'waitForRender'>,
) {
  return createTools({
    editor,
    ...actions,
    bounds: () => bounds(nodes),
    measure: (ids, includeAttrs) => {
      const data = measureObjects(editor.getDocument(), ids, nodes)
      if (data.length !== ids.length) throw Error('計測できないオブジェクトがあります')
      return includeAttrs ? data : data.map(({ attrs: _, ...rest }) => rest)
    },
    fontStatus,
    loadFont,
    saveProject: () => saveProject(editor.getDocument()),
    async exportImage(options, signal, delivery) {
      const { doc, ids } = editor.getState()
      const blob = await exportImage(doc, ids, options)
      signal.throwIfAborted()
      if (delivery === 'download') {
        const filename = doc.name + (options.format === 'PNG' ? '.png' : '.jpg')
        download(blob, filename)
        return { downloadRequested: true, filename, bytes: blob.size }
      }
      const url = await dataURL(blob)
      signal.throwIfAborted()
      return { content: [{ type: 'image', mimeType: blob.type, data: url.slice(url.indexOf(',') + 1) }] }
    },
  })
}

type Status = 'unavailable' | 'registering' | 'ready' | 'error'
type State = { status: Status; error?: string }
function Registration({
  tool,
  report,
}: {
  tool: CanvasTool
  report: (name: string, state: State) => void
}) {
  const { supported, registered, error } = useWebMCP(tool)
  useEffect(() => {
    report(tool.name, {
      status: error ? 'error' : registered ? 'ready' : supported ? 'registering' : 'unavailable',
      error: error?.message,
    })
  }, [tool, report, supported, registered, error])
  return null
}

export const WebMCPTools = memo(function WebMCPTools({
  tools,
  onStatus,
}: {
  tools: CanvasTool[]
  onStatus: (value: string) => void
}) {
  const [states, setStates] = useState<Record<string, State>>({})
  const [report] = useState(
    () => (name: string, state: State) => setStates((old) => ({ ...old, [name]: state })),
  )
  const values = Object.values(states)
  const errors = values.flatMap((s) => (s.error ? [s.error] : []))
  const count = values.filter((s) => s.status === 'ready').length
  const status: Status = errors.length
    ? 'error'
    : count === tools.length
      ? 'ready'
      : values.length === tools.length && values.every((s) => s.status === 'unavailable')
        ? 'unavailable'
        : 'registering'
  useEffect(() => {
    onStatus(
      {
        ready: count + ' ツール登録済み',
        unavailable: 'ブラウザで無効または非対応',
        registering: '登録中',
        error: '登録エラー',
      }[status],
    )
  }, [status, count, onStatus])
  return (
    <div hidden id="webmcp" data-status={status} data-registered={count} data-error={errors.join(' / ')}>
      {tools.map((tool) => (
        <Registration key={tool.name} tool={tool} report={report} />
      ))}
    </div>
  )
})
