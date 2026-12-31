import { useState, type ReactNode } from 'react'
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Circle,
  CircleDashed,
  CircleDot,
  CircleFadingPlus,
  CopyPlus,
  Eye,
  EyeOff,
  FileType,
  Folder,
  Group,
  Hand,
  Hexagon,
  Image as Picture,
  Layers,
  Layers2,
  Lock,
  LockOpen,
  MessageSquare,
  Minus,
  MousePointer2,
  PenTool,
  Plus,
  RectangleHorizontal,
  Square,
  Star,
  Tag,
  Trash2,
  Type,
  Ungroup,
  type LucideIcon,
} from 'lucide-react'
import { attributes, container, titles, type Kind } from '../core/model'
import { children, parents, find } from '../core/queries'
import type { Editor } from '../core/editor'
import type { View, ViewChange } from './view'
import { Button } from './controls'
export const icons: Record<Kind, LucideIcon> = {
  Rect: Square,
  Circle,
  Ellipse: RectangleHorizontal,
  Line: Minus,
  Arrow: ArrowUpRight,
  RegularPolygon: Hexagon,
  Star,
  Ring: CircleDot,
  Arc: CircleDashed,
  Wedge: CircleFadingPlus,
  Path: PenTool,
  Text: Type,
  TextPath: FileType,
  RichText: FileType,
  Tag,
  Label: MessageSquare,
  Image: Picture,
  Group: Folder,
  Layer: Layers2,
}
export function LayersPanel({ editor }: { editor: Editor }) {
  const { doc: d, ids } = editor.getState()
  const [fold, setFold] = useState<Record<string, boolean>>({})
  const active = ids.length > 0
  const sel = ids.map((id) => find(d, id)!).filter(Boolean)
  const path = new Set(sel.flatMap((o) => parents(d, o)))
  function tree(parent: string | null, depth: number): ReactNode {
    return children(d, parent)
      .reverse()
      .map((o) => {
        const a = attributes(o),
          Icon = icons[o.type],
          group = container(o),
          layer = o.type === 'Layer'
        const open = fold[o.id] ?? (layer || path.has(o))
        return (
          <div key={o.id}>
            <div
              data-object-id={o.id}
              data-kind={o.type}
              className={
                'layerRow ' +
                (layer ? 'top ' : '') +
                (ids.includes(o.id) ? 'selected' : '') +
                (!o.visible ? ' hidden' : '')
              }
              style={{ paddingLeft: 10 + Math.min(depth, 5) * 13 }}
            >
              {group ? (
                <Button
                  className="expand"
                  label={o.name + 'を' + (open ? '折りたたむ' : '展開')}
                  onClick={() => setFold({ ...fold, [o.id]: !open })}
                >
                  {open ? <ChevronDown /> : <ChevronRight />}
                </Button>
              ) : (
                <span className="indent" />
              )}
              <Button
                label={o.name + 'を選択'}
                className="layerName"
                aria-pressed={ids.includes(o.id)}
                onClick={(e) => editor.select(o.id, e.ctrlKey || e.metaKey || e.shiftKey)}
              >
                {o.type === 'Image' ? (
                  <img src={d.assets[a.image]} alt="" />
                ) : ['Rect', 'Circle'].includes(o.type) ? (
                  <i
                    style={{
                      borderRadius: o.type === 'Circle' ? '100%' : 3,
                      background:
                        a.fillType === 'pattern'
                          ? 'url(' + d.assets[a.pattern] + ') center/cover'
                          : a.fillType.endsWith('gradient')
                            ? 'linear-gradient(115deg,' + a.stops.map((s) => s[1]).join(',') + ')'
                            : a.fill,
                      border: '1px solid #10162b15',
                    }}
                  />
                ) : (
                  <Icon />
                )}
                <span>{o.name || titles[o.type]}</span>
              </Button>
              <Button
                className={o.locked ? '' : 'faint'}
                label={o.name + (o.locked ? 'のロック解除' : 'をロック')}
                onClick={() => editor.updateObjects([{ id: o.id, locked: !o.locked }])}
              >
                {o.locked ? <Lock /> : <LockOpen />}
              </Button>
              <Button
                label={o.name + (o.visible ? 'を非表示' : 'を表示')}
                onClick={() => editor.updateObjects([{ id: o.id, visible: !o.visible }])}
              >
                {o.visible ? <Eye /> : <EyeOff />}
              </Button>
            </div>
            {group && open && tree(o.id, depth + 1)}
          </div>
        )
      })
  }
  return (
    <aside className="left">
      <header>
        <Layers />
        レイヤー
        <Button label="レイヤーを追加" id="add-layer" onClick={() => editor.insert('Layer')}>
          <Plus />
        </Button>
      </header>
      <div className="scroll">
        {tree(null, 0)}
        {!d.objects.length && <p>＋ でレイヤーを追加</p>}
      </div>
      {active && (
        <div className="layerActions">
          <div className="row spread">
            {(
              [
                ['top', '最前面へ', ArrowUpToLine],
                ['up', '前面へ', ArrowUp],
                ['down', '背面へ', ArrowDown],
                ['bottom', '最背面へ', ArrowDownToLine],
              ] as const
            ).map(([dir, label, Icon]) => (
              <Button key={dir} label={label} onClick={() => editor.reorderObjects(dir)}>
                <Icon />
              </Button>
            ))}
          </div>
        </div>
      )}
      <div className="layerActions row spread">
        <Button label="グループ化" disabled={!active} onClick={() => editor.groupObjects()}>
          <Group />
        </Button>
        <Button
          label="グループ解除"
          disabled={!sel.some((o) => o.type === 'Group')}
          onClick={() => editor.ungroupObjects()}
        >
          <Ungroup />
        </Button>
        <Button label="複製" disabled={!active} onClick={() => editor.duplicateObjects()}>
          <CopyPlus />
        </Button>
        <Button label="削除" disabled={!active} onClick={() => editor.removeObjects()}>
          <Trash2 />
        </Button>
      </div>
    </aside>
  )
}
export type MenuProps = { menu: string; toggle: (menu: string) => void }
export function Toolbar({
  editor,
  view,
  change,
  menu,
  toggle,
  image,
}: { editor: Editor; view: View; change: ViewChange; image: () => void } & MenuProps) {
  const add = (type: Kind) => {
    change({ tool: 'select' })
    toggle('')
    editor.insert(type)
  }
  function tool(kind: Kind, options?: Kind[]) {
    const Icon = icons[kind]
    return (
      <div className="tool" key={kind}>
        <Button label={titles[kind] + 'を追加'} id={'add-' + kind} onClick={() => add(kind)}>
          <Icon />
        </Button>
        {options && (
          <>
            <Button
              className="caret"
              label={kind === 'Text' ? '文字ツール' : '図形ツール'}
              aria-expanded={menu === kind}
              onClick={() => toggle(kind)}
            >
              <ChevronDown />
            </Button>
            {menu === kind && (
              <div className="menu toolmenu">
                {options.map((t) => {
                  const I = icons[t]
                  return (
                    <Button
                      key={t}
                      label={titles[t] + ' (' + t + ')'}
                      data-add={t}
                      onClick={() => add(t)}
                    >
                      <I />
                      {titles[t]}
                      <small>{t}</small>
                    </Button>
                  )
                })}
              </div>
            )}
          </>
        )}
      </div>
    )
  }
  return (
    <div className="tools floating" role="toolbar" aria-label="描画ツール" data-menu="">
      <Button
        label="選択 (V)"
        aria-pressed={view.tool === 'select'}
        onClick={() => change({ tool: 'select' })}
      >
        <MousePointer2 fill="currentColor" />
      </Button>
      <Button
        label="手のひら (H)"
        aria-pressed={view.tool === 'pan'}
        onClick={() => change({ tool: 'pan' })}
      >
        <Hand />
      </Button>
      <i />
      {tool('Rect', [
        'Rect',
        'Circle',
        'Ellipse',
        'RegularPolygon',
        'Star',
        'Ring',
        'Arc',
        'Wedge',
        'Line',
        'Arrow',
        'Path',
        'Label',
        'Tag',
        'Group',
      ])}
      {tool('Circle')}
      {tool('Line')}
      {tool('Path')}
      <i />
      {tool('Text', ['Text', 'RichText', 'TextPath'])}
      <Button label="画像を追加" id="add-image" onClick={image}>
        <Picture />
      </Button>
    </div>
  )
}
