import { memo, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import Konva from 'konva'
import { Layer, Stage, Transformer, Rect } from 'react-konva'
import { Artwork, type Nodes } from '../render/Artwork'
import { prepare, type Resources } from '../render/resources'
import { container, type Doc } from '../core/model'
import { find, locked, overlap, parents, translated, type Point, type Box } from '../core/queries'
import type { Editor, Preview } from '../core/editor'
import { report, run } from './controls'
import type { View, ViewChange } from './view'
const Drawing = memo(Artwork, (a, b) => a.doc === b.doc && a.resources === b.resources)
const empty = { images: new Map(), rich: new Map(), errors: [] }
type Props = {
  editor: Editor
  nodes: Nodes
  view: View
  change: ViewChange
  onPending: () => void
  onReady: (d: Doc, preview: Preview, scale: number, error: string) => void
  onScale: (s: number) => void
  children: ReactNode
}
export function Workspace({
  editor,
  nodes,
  view,
  change,
  onPending,
  onReady,
  onScale,
  children,
}: Props) {
  const { doc: d, ids, preview } = editor.getState()
  const host = useRef<HTMLDivElement>(null),
    tr = useRef<Konva.Transformer>(null),
    art = useRef<Konva.Layer>(null)
  const [size, setSize] = useState({ w: 0, h: 0 }),
    [loaded, setLoaded] = useState<{ doc?: Doc; res: Resources }>({ res: empty }),
    [rendered, setRendered] = useState<{ doc: Doc; preview: Preview; scale: number; error: string }>()
  const [area, setArea] = useState<Box>(),
    [space, setSpace] = useState(false)
  const gesture = useRef<{ start: Point; mode: string; multi: boolean; delta: Point } | null>(null)
  const hand = view.tool === 'pan' || space
  const fit = Math.min(
    (size.w - (preview ? 0 : 88)) / d.width,
    (size.h - (preview ? 0 : 150)) / d.height,
  )
  const scale = preview === 'actual' ? 1 : (!preview && view.zoom) || Math.max(0.01, fit)
  const pan = preview ? { x: 0, y: 0 } : view.pan
  const w = d.width * scale,
    h = d.height * scale
  const x = Math.round((size.w - w) / 2 + pan.x),
    y = Math.round((size.h - h) / 2 + pan.y + (preview ? 0 : 22))
  const fault = useRef('')
  useLayoutEffect(() => {
    const el = host.current!
    setSize({ w: el.clientWidth, h: el.clientHeight })
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [preview])
  useLayoutEffect(() => onScale(scale), [scale])
  useEffect(() => {
    let active = true
    prepare(d)
      .then((res) => {
        if (active) {
          fault.current = ''
          setLoaded({ doc: d, res })
        }
      })
      .catch((error) => {
        if (active) setLoaded({ doc: d, res: { ...empty, errors: [String(error)] } })
      })
    return () => {
      active = false
    }
  }, [d])
  useLayoutEffect(() => {
    onPending()
    setRendered(undefined)
    if (loaded.doc !== d) return
    art.current?.draw()
    const error = fault.current || loaded.res.errors.join(' / ')
    if (error) report(error)
    const frame = requestAnimationFrame(() => {
      setRendered({ doc: d, preview, scale, error })
    })
    return () => cancelAnimationFrame(frame)
  }, [loaded, d, preview, scale])
  useLayoutEffect(() => {
    const t = tr.current
    if (!t) return
    t.nodes(
      hand
        ? []
        : ids.flatMap((id) => {
            const o = find(d, id),
              n = nodes.get(id)
            return o &&
              n &&
              n.isVisible() &&
              !locked(d, o) &&
              n.getClientRect().width + n.getClientRect().height > 0
              ? [n]
              : []
          }),
    )
    t.forceUpdate()
    t.getLayer()?.draw()
  }, [loaded, ids, d, hand, scale, preview])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.code === 'Space' && !(e.target as HTMLElement)?.matches('input,textarea,select,button')) {
        e.preventDefault()
        setSpace(e.type === 'keydown')
      }
    }
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
    }
  }, [])
  function zoom(next: number, p: Point) {
    const zoom = Math.max(0.01, Math.min(16, next))
    change({
      zoom,
      pan: {
        x: p.x - size.w / 2 - ((p.x - x) * zoom) / scale + ((w / 2) * zoom) / scale,
        y: p.y - size.h / 2 - 22 - ((p.y - y) * zoom) / scale + ((h / 2) * zoom) / scale,
      },
    })
  }
  function point(e: React.PointerEvent | React.WheelEvent) {
    const b = host.current!.getBoundingClientRect()
    return { x: e.clientX - b.left, y: e.clientY - b.top }
  }
  function coords(e: React.PointerEvent) {
    const p = point(e)
    return { x: (p.x - x) / scale, y: (p.y - y) / scale }
  }
  const movable = () =>
    editor
      .getSelection()
      .map((id) => find(d, id)!)
      .filter((o) => o && !locked(d, o))
  function down(e: React.PointerEvent) {
    if (preview || e.button > 1 || (e.target as Element).closest('.tools')) return
    const start = coords(e),
      multi = e.shiftKey || e.ctrlKey || e.metaKey
    let mode = 'pan'
    if (!hand && e.button !== 1) {
      const hit = art.current?.getStage()?.getIntersection(start)
      if (hit?.findAncestor('Transformer')) return
      const target = hit?.findAncestor((n: Konva.Node) => nodes.has(n.id()))
      const o = target && find(d, target.id())
      if (o) {
        const parent = parents(d, o).find((p) => ids.includes(p.id))
        const id = parent?.id ?? o.id
        if (!ids.includes(id) || multi) editor.select(id, multi)
        mode = 'move'
      } else {
        if (!multi) editor.setSelection([])
        mode = 'select'
      }
    }
    gesture.current = { start, mode, multi, delta: { x: 0, y: 0 } }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e: React.PointerEvent) {
    if (preview) return
    const p = coords(e),
      g = gesture.current
    const out = document.getElementById('cursor')
    if (out) out.textContent = 'X  ' + Math.round(p.x) + '     Y  ' + Math.round(p.y)
    if (!g) return
    let dx = p.x - g.start.x,
      dy = p.y - g.start.y
    if (g.mode === 'pan') {
      change({ pan: { x: pan.x + dx * scale, y: pan.y + dy * scale } })
      return
    }
    if (g.mode === 'select') {
      setArea({
        x: Math.min(p.x, g.start.x),
        y: Math.min(p.y, g.start.y),
        width: Math.abs(dx),
        height: Math.abs(dy),
      })
      return
    }
    if (view.snap) {
      const first = movable()[0]
      if (first) {
        const b = nodes.get(first.id)!.getClientRect()
        function snap(value: number, axis: 'x' | 'y') {
          const grid = Math.round(value / view.step) * view.step
          const targets = [
            grid,
            ...(view.guides ? d.guides[axis] : []),
            ...(view.center ? [(axis === 'x' ? d.width : d.height) / 2] : []),
          ]
          return targets.reduce((a, b) => (Math.abs(a - value) < Math.abs(b - value) ? a : b))
        }
        dx = snap(b.x + dx - g.delta.x, 'x') - b.x + g.delta.x
        dy = snap(b.y + dy - g.delta.y, 'y') - b.y + g.delta.y
      }
    }
    g.delta = { x: dx, y: dy }
    for (const o of movable()) nodes.get(o.id)?.position(translated(d, o, g.delta))
  }
  function up() {
    const g = gesture.current
    if (!g) return
    gesture.current = null
    if (g.mode === 'select' && area) {
      const hits = d.objects.filter(
        (o) =>
          !container(o) &&
          nodes.get(o.id)?.isVisible() &&
          nodes.get(o.id)?.isListening() &&
          overlap(nodes.get(o.id)!.getClientRect(), area),
      )
      editor.setSelection([...(g.multi ? ids : []), ...hits.map((o) => o.id)])
      setArea(undefined)
    }
    if (g.mode === 'move' && (g.delta.x || g.delta.y)) run(() => editor.move(g.delta))
  }
  function transform() {
    run(() =>
      editor.updateObjects(
        movable().map((o) => {
          const n = nodes.get(o.id)!
          return {
            id: o.id,
            attrs: {
              ...n.position(),
              scaleX: n.scaleX(),
              scaleY: n.scaleY(),
              rotation: n.rotation(),
              skewX: n.skewX(),
              skewY: n.skewY(),
            },
          }
        }),
      ),
    )
  }
  const current =
    rendered?.doc === d && rendered.preview === preview && rendered.scale === scale
      ? rendered
      : undefined
  // Notify layout consumers only after React has committed the ready marker to the DOM.
  useLayoutEffect(() => {
    if (current) onReady(current.doc, current.preview, current.scale, current.error)
  }, [current])
  return (
    <main
      className={(preview ? 'preview ' + preview + ' ' : '') + (hand ? 'hand' : '')}
      ref={host}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onWheel={(e) => {
        if (preview || (e.target as Element).closest('.tools')) return
        zoom(scale * Math.exp(-e.deltaY * 0.0015), point(e))
      }}
    >
      {!preview && children}
      <div
        id={preview ? 'preview' : 'artboard'}
        className={'board ' + (!preview && d.transparent ? 'checker' : '')}
        data-render-ready={!!current && !current.error}
        data-render-error={current?.error ?? ''}
        data-width={d.width}
        data-height={d.height}
        data-scale={scale}
        data-display-width={w}
        data-display-height={h}
        style={{
          width: w,
          height: h,
          left: preview === 'actual' ? undefined : x,
          top: preview === 'actual' ? undefined : y,
        }}
      >
        <div
          style={{
            width: d.width,
            height: d.height,
            transform: 'scale(' + scale + ')',
            transformOrigin: 'top left',
          }}
        >
          <Stage width={d.width} height={d.height}>
            <Layer ref={art} listening={!preview}>
              <Drawing
                doc={d}
                resources={loaded.res}
                nodes={nodes}
                ratio={1}
                onError={(msg) => {
                  fault.current = msg
                }}
              />
            </Layer>
            {!preview && (
              <Layer>
                {area && (
                  <Rect
                    {...area}
                    fill="#4e60ff22"
                    stroke="#5264ff"
                    strokeWidth={1 / scale}
                    listening={false}
                  />
                )}
                <Transformer
                  ref={tr}
                  onTransformEnd={transform}
                  anchorSize={8 / scale}
                  anchorCornerRadius={2 / scale}
                  rotateAnchorOffset={28 / scale}
                  borderStroke="#5062f5"
                  anchorStroke="#5062f5"
                  anchorStrokeWidth={1.5 / scale}
                  borderStrokeWidth={1.5 / scale}
                  ignoreStroke
                />
              </Layer>
            )}
          </Stage>
        </div>
        {!preview && (
          <div className="helpers">
            {view.grid && (
              <div
                className="gridlines"
                style={{ backgroundSize: view.step * scale + 'px ' + view.step * scale + 'px' }}
              />
            )}
            {view.safe && <div className="safe" style={{ inset: view.margin + '%' }} />}
            {(['x', 'y'] as const).map((axis) =>
              [
                ...(view.guides ? d.guides[axis] : []),
                ...(view.center ? [(axis === 'x' ? d.width : d.height) / 2] : []),
              ].map((v, i) => (
                <div
                  key={axis + i}
                  className={'guide ' + axis}
                  style={axis === 'x' ? { left: v * scale } : { top: v * scale }}
                />
              )),
            )}
          </div>
        )}
      </div>
    </main>
  )
}
