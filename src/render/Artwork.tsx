import { useLayoutEffect, useRef } from 'react'
import Konva from 'konva'
import * as K from 'react-konva'
import { attributes, container, effects, type Doc, type Item } from '../core/model'
import { children } from '../core/queries'
import { family, type Resources } from './resources'

Konva.pixelRatio = 1
function graphic(o: Item, r: Resources) {
  const a = attributes(o)
  const {
    width,
    height,
    fill,
    stroke,
    strokeWidth,
    lineCap,
    lineJoin,
    dash,
    dashOffset,
    shadowColor,
    shadowOpacity,
    shadowBlur,
    shadowOffsetX,
    shadowOffsetY,
    cornerRadius,
    radius,
    innerRadius,
    outerRadius,
    radiusX,
    radiusY,
    angle,
    clockwise,
    numPoints,
    sides,
    data,
    points,
    closed,
    tension,
    bezier,
    pointerLength,
    pointerWidth,
    pointerAtBeginning,
    pointerAtEnding,
    pointerDirection,
    text,
    fontSize,
    lineHeight,
    letterSpacing,
    align,
    verticalAlign,
    padding,
    wrap,
    textDecoration,
  } = a
  const start = { x: a.startX, y: a.startY },
    end = { x: a.endX, y: a.endY },
    stops = a.stops.flat()
  const shadow = {
    shadowColor,
    shadowOpacity,
    shadowBlur,
    shadowOffsetX,
    shadowOffsetY,
    shadowEnabled: shadowOpacity > 0,
  }
  const paint = {
    ...shadow,
    stroke,
    strokeWidth,
    lineCap,
    lineJoin,
    dash,
    dashOffset,
    fill,
    fillEnabled: a.fillType !== 'none',
    fillPriority: a.fillType === 'none' ? ('color' as const) : a.fillType,
    fillLinearGradientStartPoint: start,
    fillLinearGradientEndPoint: end,
    fillLinearGradientColorStops: stops,
    fillRadialGradientStartPoint: start,
    fillRadialGradientEndPoint: end,
    fillRadialGradientColorStops: stops,
    fillRadialGradientStartRadius: a.startRadius,
    fillRadialGradientEndRadius: a.endRadius,
    fillPatternImage: r.images.get(a.pattern),
    fillPatternRepeat: a.repeat,
    fillPatternX: a.patternX,
    fillPatternY: a.patternY,
    fillPatternRotation: a.patternRotation,
    fillPatternScaleX: a.patternScaleX,
    fillPatternScaleY: a.patternScaleY,
  }
  const font = {
    text,
    fontSize,
    lineHeight,
    letterSpacing,
    align,
    verticalAlign,
    padding,
    wrap,
    textDecoration,
    fontFamily: family(a.fontFamily),
    fontStyle: (a.italic ? 'italic ' : '') + a.fontWeight,
  }
  const tag = { ...paint, cornerRadius, pointerDirection, pointerWidth, pointerHeight: pointerLength }
  switch (o.type) {
    case 'Rect':
      return <K.Rect {...paint} {...{ width, height, cornerRadius }} />
    case 'Circle':
      return <K.Circle {...paint} radius={radius} />
    case 'Ellipse':
      return <K.Ellipse {...paint} {...{ radiusX, radiusY }} />
    case 'Line':
      return (
        <K.Line
          {...paint}
          {...{ points, closed, tension, bezier }}
          hitStrokeWidth={Math.max(10, strokeWidth)}
        />
      )
    case 'Arrow':
      return (
        <K.Arrow
          {...paint}
          {...{
            points,
            closed,
            tension,
            bezier,
            pointerLength,
            pointerWidth,
            pointerAtBeginning,
            pointerAtEnding,
          }}
        />
      )
    case 'RegularPolygon':
      return <K.RegularPolygon {...paint} {...{ radius, sides }} />
    case 'Star':
      return <K.Star {...paint} {...{ numPoints, innerRadius, outerRadius }} />
    case 'Ring':
      return <K.Ring {...paint} {...{ innerRadius, outerRadius }} />
    case 'Arc':
      return <K.Arc {...paint} {...{ innerRadius, outerRadius, angle, clockwise }} />
    case 'Wedge':
      return <K.Wedge {...paint} {...{ radius, angle, clockwise }} />
    case 'Path':
      return <K.Path {...paint} data={data} />
    case 'Tag':
      return <K.Tag {...tag} {...{ width, height }} />
    case 'Label':
      return (
        <K.Label>
          <K.Tag {...tag} />
          <K.Text {...font} fill={a.textColor} />
        </K.Label>
      )
    case 'Text':
      return <K.Text {...paint} {...font} {...{ width, height }} />
    case 'TextPath':
      return <K.TextPath {...paint} {...font} data={data} />
    case 'RichText':
      return <K.Image {...shadow} image={r.rich.get(o.id)} {...{ width, height }} />
    case 'Image': {
      const image = r.images.get(a.image)
      if (!image) return null
      let x = Math.min(image.width - 1, a.cropX),
        y = Math.min(image.height - 1, a.cropY)
      let w = Math.min(image.width - x, a.cropWidth || image.width),
        h = Math.min(image.height - y, a.cropHeight || image.height)
      const k = Math.min(width / w, height / h)
      if (a.fit === 'cover') {
        const s = Math.max(width / w, height / h)
        x += (w - width / s) / 2
        y += (h - height / s) / 2
        w = width / s
        h = height / s
      }
      const dw = a.fit === 'contain' ? w * k : width,
        dh = a.fit === 'contain' ? h * k : height
      return (
        <K.Image
          image={image}
          {...shadow}
          {...{ stroke, strokeWidth, cornerRadius, dash }}
          crop={{ x, y, width: w, height: h }}
          x={(width - dw) / 2}
          y={(height - dh) / 2}
          width={dw}
          height={dh}
        />
      )
    }
  }
}
export function applyFilters(node: Konva.Group, o: Item, ratio: number) {
  node.clearCache()
  const filters = attributes(o).filters.filter((f) => f.enabled)
  if (!filters.length) {
    node.filters([])
    return
  }
  // Separate parameter nodes keep shared accessors (e.g. brightness) independent.
  const funcs = filters.map((f) => {
    const params = new Konva.Group({ ...effects[f.type], ...f.params })
    const fn = Konva.Filters[f.type]
    if (typeof fn !== 'function') throw Error(f.type)
    return fn.bind(params)
  })
  const b = node.getClientRect({ skipTransform: true })
  if (!b.width || !b.height) return
  const offset = Math.ceil(Math.max(...filters.map((f) => Number(f.params.blurRadius ?? 0) * 2), 1))
  if ((b.width + offset * 2) * (b.height + offset * 2) * ratio ** 2 > 40000000)
    throw Error(o.name + ' のフィルター領域が大きすぎます')
  node.filters(funcs)
  node.cache({ pixelRatio: ratio, offset })
}

export type Nodes = Map<string, Konva.Group>
type Props = {
  doc: Doc
  resources: Resources
  nodes: Nodes
  ratio: number
  onError: (msg: string) => void
}
function ObjectNode({ o, scene }: { o: Item; scene: Props }) {
  const { doc, resources, nodes, ratio, onError } = scene
  const ref = useRef<Konva.Group>(null)
  const a = attributes(o)
  const { x, y, scaleX, scaleY, skewX, skewY, rotation, offsetX, offsetY, opacity } = a
  useLayoutEffect(() => {
    const n = ref.current!
    nodes.set(o.id, n)
    // Konva calculates text runs at construction, possibly before a web font resolves.
    const text = n.getChildren()[0]
    if (text instanceof Konva.Text || text instanceof Konva.TextPath) text.fire('fontFamilyChange')
    if (text instanceof Konva.Label) text.getText().fire('fontFamilyChange')
    try {
      applyFilters(n, o, ratio)
    } catch (e) {
      onError(String(e))
    }
    return () => {
      nodes.delete(o.id)
      n.clearCache()
    }
  }, [o, resources, ratio, nodes])
  const clip =
    a.clip === 'path'
      ? { clipFunc: () => [new Path2D(a.clipPath)] as [Path2D] }
      : a.clip === 'rect'
        ? { clip: { x: a.clipX, y: a.clipY, width: a.clipWidth, height: a.clipHeight } }
        : {}
  return (
    <K.Group
      key={a.clip}
      ref={ref}
      id={o.id}
      visible={o.visible}
      listening={!o.locked && o.selectable}
      globalCompositeOperation={a.blend}
      {...{ x, y, scaleX, scaleY, skewX, skewY, rotation, offsetX, offsetY, opacity }}
      {...clip}
    >
      {container(o)
        ? children(doc, o.id).map((c) => <ObjectNode key={c.id} o={c} scene={scene} />)
        : graphic(o, resources)}
    </K.Group>
  )
}
export function Artwork(scene: Props) {
  const d = scene.doc
  return (
    <>
      {!d.transparent && (
        <K.Rect listening={false} width={d.width} height={d.height} fill={d.background} />
      )}
      {children(d, null).map((o) => (
        <ObjectNode key={o.id} o={o} scene={scene} />
      ))}
    </>
  )
}
