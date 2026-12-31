import { useState, useSyncExternalStore, useEffect, useRef } from 'react'
import {
  ChevronDown,
  CloudCheck,
  CodeXml,
  Copy,
  Download,
  Eye,
  Keyboard,
  FilePlus2,
  FolderOpen,
  Fullscreen,
  GalleryHorizontal,
  Maximize,
  Minus,
  PenLine,
  Plus,
  Redo2,
  Save,
  Scan,
  Undo2,
  Clipboard,
  X,
} from 'lucide-react'
import type { Editor, Preview } from './core/editor'
import { type Doc } from './core/model'
import { autosave, deserialize, saveProject } from './io'
import { Workspace } from './ui/Workspace'
import { Toolbar, LayersPanel } from './ui/Panels'
import { Inspector } from './ui/Inspector'
import { Dialogs, placeImage, type Dialog } from './ui/Dialogs'
import { Button, Field, errorEvent, report, run } from './ui/controls'
import { defaultView, type View } from './ui/view'
import { browserTools, sceneMonitor, WebMCPTools } from './webmcp/bridge'
import type { Nodes } from './render/Artwork'
import './style.css'
export function App({ editor, warning }: { editor: Editor; warning: string }) {
  const { doc: d, ids, preview } = useSyncExternalStore(editor.subscribe, editor.getState)
  const [menu, setMenu] = useState(''),
    [dialog, setDialog] = useState<Dialog>(),
    [view, setView] = useState(defaultView),
    [scale, setScale] = useState(1),
    [ready, setReady] = useState<Doc>(),
    [notice, notify] = useState(warning),
    [saved, setSaved] = useState<Doc>()
  const [nodes] = useState<Nodes>(() => new Map())
  const [monitor] = useState(() => sceneMonitor(editor))
  const [mcpStatus, setMcpStatus] = useState('登録中')
  const openFile = useRef<HTMLInputElement>(null)
  const change = (v: Partial<View>) => setView((old) => ({ ...old, ...v }))
  const reset = (zoom = 0) => change({ zoom, pan: { x: 0, y: 0 } })
  const toggle = (id: string) => setMenu(menu === id ? '' : id)
  const show = (mode: Dialog) => {
    setMenu('')
    setDialog(mode)
  }
  function replace(doc: Doc) {
    editor.replace(doc)
    setDialog(undefined)
    setMenu('')
    setView(defaultView)
  }
  async function previewMode(mode: Preview, full = false) {
    setMenu('')
    editor.setPreviewMode(mode)
    if (full) await document.documentElement.requestFullscreen()
    else if (!mode && document.fullscreenElement) await document.exitFullscreen()
  }
  const [tools] = useState(() =>
    browserTools(editor, nodes, { replace, preview: previewMode, waitForRender: monitor.waitForRender }),
  )
  useEffect(() => {
    if (warning && !editor.canUndo) return
    const save = () =>
      autosave(d)
        .then(() => setSaved(d))
        .catch(() => report('自動保存に失敗しました。JSONを保存してください。'))
    const timer = setTimeout(save, 300)
    const flush = () => {
      if (document.hidden) {
        clearTimeout(timer)
        void save()
      }
    }
    document.addEventListener('visibilitychange', flush)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', flush)
    }
  }, [d])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => notify(''), 5500)
    return () => clearTimeout(timer)
  }, [notice])
  useEffect(() => {
    const message = (e: Event) => {
      const text = (e as CustomEvent).detail,
        el = document.getElementById('modal-error')
      if (el) el.textContent = text
      else notify(text)
    }
    const outside = (e: PointerEvent) => {
      if (!(e.target as Element).closest('[data-menu]')) setMenu('')
    }
    const exit = () => {
      if (!document.fullscreenElement) editor.setPreviewMode(false)
    }
    window.addEventListener(errorEvent, message)
    window.addEventListener('pointerdown', outside)
    document.addEventListener('fullscreenchange', exit)
    return () => {
      window.removeEventListener(errorEvent, message)
      window.removeEventListener('pointerdown', outside)
      document.removeEventListener('fullscreenchange', exit)
    }
  }, [])
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (dialog || e.isComposing) return
      const key = e.key.toLowerCase(),
        mod = e.metaKey || e.ctrlKey
      if (preview) {
        if (key === 'escape') run(() => previewMode(false))
        return
      }
      if ((e.target as Element).matches('input,textarea,select')) return
      const moves: Record<string, number[]> = {
        arrowleft: [-1, 0],
        arrowright: [1, 0],
        arrowup: [0, -1],
        arrowdown: [0, 1],
      }
      const actions: Record<string, () => unknown> = mod
        ? {
            s: () => saveProject(d),
            o: () => openFile.current?.click(),
            z: () => (e.shiftKey ? editor.redo() : editor.undo()),
            y: () => editor.redo(),
            c: () => editor.copy(),
            d: () => editor.duplicateObjects(),
            g: () => (e.shiftKey ? editor.ungroupObjects() : editor.groupObjects()),
            a: () =>
              editor.setSelection(
                d.objects
                  .filter((o) => o.parent && o.type !== 'Group' && o.visible && !o.locked)
                  .map((o) => o.id),
              ),
          }
        : {
            escape: () => {
              setMenu('')
              editor.setSelection([])
              change({ tool: 'select' })
            },
            delete: () => editor.removeObjects(),
            backspace: () => editor.removeObjects(),
            h: () => change({ tool: 'pan' }),
            v: () => change({ tool: 'select' }),
            t: () => editor.insert('Text'),
            r: () => editor.insert('Rect'),
            p: () => previewMode('fit'),
            '0': () => reset(),
            '1': () => reset(1),
          }
      if (key === '?') {
        show('help')
        return
      }
      if (Object.hasOwn(actions, key)) {
        e.preventDefault()
        run(actions[key])
      } else if (moves[key] && ids.length) {
        e.preventDefault()
        const [x, y] = moves[key],
          s = e.shiftKey ? 10 : 1
        run(() => editor.move({ x: x * s, y: y * s }))
      }
    }
    function paste(e: ClipboardEvent) {
      if (dialog || preview || (e.target as Element).matches('input,textarea')) return
      const file = e.clipboardData?.files[0]
      if (file) run(() => placeImage(editor, 'add', file))
      else run(() => editor.paste())
    }
    window.addEventListener('keydown', shortcut)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('keydown', shortcut)
      window.removeEventListener('paste', paste)
    }
  }, [dialog, preview, d, ids])
  async function load(file: File) {
    if (file.name.endsWith('.json') || file.type === 'application/json')
      replace(deserialize(await file.text()))
    else await placeImage(editor, 'add', file)
  }
  const menuProps = { menu, toggle }
  return (
    <div
      className={'app' + (preview ? ' clean' : '')}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        if (!dialog && !preview) for (const file of e.dataTransfer.files) run(() => load(file))
      }}
    >
      <WebMCPTools tools={tools} onStatus={setMcpStatus} />
      {!preview && (
        <>
          <header className="topbar">
            <div className="brand">
              <svg viewBox="0 0 34 34" aria-hidden="true">
                <path fill="#535fed" d="M3 29V12C3-2 24-2 24 12S3 26 3 29Z" />
                <path fill="#9097ff" d="M13 33v-9c0-13 18-13 18-1 0 5-4 10-10 10Z" />
                <circle cx="13.5" cy="12" r="4.3" fill="white" />
              </svg>
              popoi<span>canvas</span>
            </div>
            <i />
            <div className="pop" data-menu="">
              <Button label="ファイル" id="file-menu" onClick={() => toggle('file')}>
                ファイル
                <ChevronDown size={14} />
              </Button>
              <input
                hidden
                ref={openFile}
                type="file"
                id="project-file"
                accept=".json"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) run(() => load(file))
                  e.target.value = ''
                }}
              />
              {menu === 'file' && (
                <div className="menu">
                  <button onClick={() => show('new')}>
                    <FilePlus2 />
                    新規作成
                  </button>
                  <button
                    onClick={() => {
                      openFile.current?.click()
                      setMenu('')
                    }}
                  >
                    <FolderOpen />
                    開く<small>Ctrl O</small>
                  </button>
                  <button
                    id="save-project"
                    onClick={() => {
                      saveProject(d)
                      setMenu('')
                    }}
                  >
                    <Save />
                    プロジェクトを保存<small>Ctrl S</small>
                  </button>
                  <button onClick={() => show('json')}>
                    <CodeXml />
                    JSON の入出力
                  </button>
                  <button onClick={() => show('demos')}>
                    <GalleryHorizontal />
                    サンプルを開く
                  </button>
                  <hr />
                  <button
                    onClick={() => {
                      editor.copy()
                      setMenu('')
                    }}
                  >
                    <Copy />
                    コピー<small>Ctrl C</small>
                  </button>
                  <Button
                    label="貼り付け"
                    onClick={() => {
                      editor.paste()
                      setMenu('')
                    }}
                  >
                    <Clipboard />
                    貼り付け<small>Ctrl V</small>
                  </Button>
                  <hr />
                  <small role="status">WebMCP · {mcpStatus}</small>
                </div>
              )}
            </div>
            <i />
            <Button
              label="元に戻す (Ctrl Z)"
              id="undo"
              disabled={!editor.canUndo}
              onClick={() => editor.undo()}
            >
              <Undo2 />
            </Button>
            <Button
              label="やり直す (Ctrl Shift Z)"
              id="redo"
              disabled={!editor.canRedo}
              onClick={() => editor.redo()}
            >
              <Redo2 />
            </Button>
            <div className="docName">
              <Field
                hide
                label="ドキュメント名"
                id="document-name"
                value={d.name}
                onChange={(name) => editor.configure({ name })}
              />
              <PenLine size={13} />
            </div>
            <div className="saveStatus" title={saved === d ? 'ブラウザに保存済み' : '保存中'}>
              <CloudCheck />
              {saved === d ? '保存済み' : warning && !editor.canUndo ? '未保存' : '保存中'}
            </div>
            <div className="split pop" data-menu="">
              <Button label="プレビュー" id="preview-fit" onClick={() => previewMode('fit')}>
                <Eye />
                プレビュー
              </Button>
              <Button label="プレビュー設定" onClick={() => toggle('preview')}>
                <ChevronDown size={14} />
              </Button>
              {menu === 'preview' && (
                <div className="menu alignRight">
                  <button onClick={() => previewMode('fit')}>
                    <Maximize />
                    画面に合わせる
                  </button>
                  <button onClick={() => previewMode('actual')}>
                    <Scan />
                    100% 表示
                  </button>
                  <Button label="フルスクリーン" onClick={() => previewMode('fit', true)}>
                    <Fullscreen />
                    フルスクリーン
                  </Button>
                  <small>Esc で編集に戻る</small>
                </div>
              )}
            </div>
            <Button id="export" label="書き出し" className="primary" onClick={() => show('export')}>
              <Download />
              書き出し
            </Button>
          </header>
          <LayersPanel editor={editor} />
        </>
      )}
      <Workspace
        {...{ editor, view, change, nodes }}
        onPending={monitor.invalidate}
        onReady={(doc, mode, zoom, error) => {
          monitor.update(doc, mode, zoom, error)
          setReady(doc)
        }}
        onScale={setScale}
      >
        <Toolbar {...{ editor, view, change, ...menuProps }} image={() => show('add')} />
      </Workspace>
      {!preview && (
        <>
          <Inspector
            {...{ editor, nodes, view, change, notify }}
            ready={d === ready}
            image={show}
            repeat={() => show('repeat')}
          />
          <footer>
            <Button label="キャンバス設定" onClick={() => editor.setSelection([])}>
              <Scan />
              {d.width} × {d.height} px
            </Button>
            <i />
            <span>{ids.length ? ids.length + ' 件選択中' : '選択なし'}</span>
            <Button label="ショートカットと操作方法" onClick={() => show('help')}>
              <Keyboard />
            </Button>
            <span id="cursor">X — Y —</span>
            <div className="zoom">
              <Button label="ズームアウト" onClick={() => reset(Math.max(0.01, scale / 1.2))}>
                <Minus />
              </Button>
              <div className="pop" data-menu="">
                <Button label="表示倍率" onClick={() => toggle('zoom')}>
                  {Math.round(scale * 1000) / 10}% <ChevronDown size={13} />
                </Button>
                {menu === 'zoom' && (
                  <div className="menu up">
                    {[0.25, 0.5, 0.75, 1, 1.5, 2, 4].map((z) => (
                      <button
                        key={z}
                        onClick={() => {
                          reset(z)
                          setMenu('')
                        }}
                      >
                        {z * 100}%
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <Button label="ズームイン" onClick={() => reset(Math.min(16, scale * 1.2))}>
                <Plus />
              </Button>
              <i />
              <Button label="画面に合わせる (0)" onClick={() => reset()}>
                <Maximize />
              </Button>
            </div>
          </footer>
          {dialog && (
            <Dialogs mode={dialog} {...{ editor, replace, notify }} close={() => setDialog(undefined)} />
          )}
          {notice && (
            <div className="notice" role="status">
              {notice}
              <Button label="通知を閉じる" onClick={() => notify('')}>
                <X />
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
