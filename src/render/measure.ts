import Konva from 'konva'
import { attributes, container, hasText, type Doc, type Item } from '../core/model'
import { overlap, parents, world, type Box } from '../core/queries'
import { fontStatus } from './resources'
import type { Nodes } from './Artwork'
export function measureText(node: Konva.Group, o: Item) {
  const t = node.findOne('Text') as Konva.Text | undefined
  const a = attributes(o),
    p = node.findOne('TextPath') as Konva.TextPath | undefined
  return {
    measurement: o.type === 'RichText' ? 'layout box' : 'text',
    family: a.fontFamily,
    weight: a.fontWeight,
    status: fontStatus(a.fontFamily, a.fontWeight),
    width: t?.getTextWidth() ?? p?.getTextWidth() ?? a.width,
    height: t ? t.textArr.length * a.lineHeight * a.fontSize : (p?.height() ?? a.height),
    lines: t?.textArr.length,
  }
}
export function bounds(nodes: Nodes) {
  const boxes = new Map<string, Box>()
  for (const [id, n] of nodes) boxes.set(id, n.getClientRect({ skipStroke: true, skipShadow: true }))
  return boxes
}
export function measureObjects(d: Doc, ids: string[], nodes: Nodes) {
  const boxes = bounds(nodes)
  const selected = new Set(ids)
  const visible = d.objects.filter((p) => !container(p) && nodes.get(p.id)?.isVisible())
  const ancestors = new Map(visible.map((p) => [p, new Set(parents(d, p))]))
  return d.objects
    .filter((o) => selected.has(o.id) && nodes.has(o.id))
    .map((o) => {
      const n = nodes.get(o.id)!,
        a = attributes(o),
        box = boxes.get(o.id)!,
        paint = n.getClientRect()
      const path = parents(d, o)
      return {
        id: o.id,
        name: o.name,
        type: o.type,
        parent: o.parent,
        parentName: path[0]?.name ?? null,
        layer: path.at(-1)?.name ?? o.name,
        layerId: path.at(-1)?.id ?? o.id,
        visible: n.isVisible(),
        locked: o.locked || path.some((p) => p.locked),
        local: { x: a.x, y: a.y },
        absolute: world(d, o).point({ x: a.offsetX, y: a.offsetY }),
        bounds: box,
        paint,
        overflow:
          paint.x < 0 ||
          paint.y < 0 ||
          paint.x + paint.width > d.width ||
          paint.y + paint.height > d.height,
        overlaps: visible
          .filter((p) => p !== o && !ancestors.get(p)!.has(o) && overlap(box, boxes.get(p.id)!))
          .map((p) => ({ id: p.id, name: p.name })),
        text: hasText(o) ? measureText(n, o) : undefined,
        attrs: a,
      }
    })
}
