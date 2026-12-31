import { Transform } from 'konva/lib/Util.js'
import { attributes, type Doc, type Item } from './model'
export type Point = { x: number; y: number }
export type Box = Point & { width: number; height: number }
// A snapshot owns its object array. Share lookup tables across selection, rendering and measurement.
const indexes = new WeakMap<Item[], { byId: Map<string, Item>; byParent: Map<string | null, Item[]> }>()
function index(d: Doc) {
  let cached = indexes.get(d.objects)
  if (!cached) {
    const byId = new Map<string, Item>(),
      byParent = new Map<string | null, Item[]>()
    for (const o of d.objects) {
      byId.set(o.id, o)
      const siblings = byParent.get(o.parent)
      if (siblings) siblings.push(o)
      else byParent.set(o.parent, [o])
    }
    cached = { byId, byParent }
    indexes.set(d.objects, cached)
  }
  return cached
}
export const children = (d: Doc, parent: string | null) => index(d).byParent.get(parent)?.slice() ?? []
export const find = (d: Doc, id: string | null) => (id === null ? undefined : index(d).byId.get(id))
export function parents(d: Doc, o: Item) {
  const list: Item[] = []
  let p = find(d, o.parent)
  while (p) {
    if (list.length >= 64) throw Error('親子関係が無効です')
    list.push(p)
    p = find(d, p.parent)
  }
  return list
}
export const locked = (d: Doc, o: Item) => o.locked || parents(d, o).some((p) => p.locked)
export function roots(d: Doc, ids: string[]) {
  const selected = new Set(ids)
  return d.objects.filter((o) => selected.has(o.id) && !parents(d, o).some((p) => selected.has(p.id)))
}
export function branch(d: Doc, ids: string[]) {
  const selected = new Set(ids)
  return d.objects.filter((o) => selected.has(o.id) || parents(d, o).some((p) => selected.has(p.id)))
}
export function local(o: Item) {
  const a = attributes(o)
  return new Transform()
    .translate(a.x, a.y)
    .rotate((a.rotation * Math.PI) / 180)
    .skew(a.skewX, a.skewY)
    .scale(a.scaleX, a.scaleY)
    .translate(-a.offsetX, -a.offsetY)
}
export const outer = (d: Doc, o: Item) =>
  parents(d, o)
    .reverse()
    .reduce((t, p) => t.multiply(local(p)), new Transform())
export const world = (d: Doc, o: Item) => outer(d, o).multiply(local(o))
export function union(boxes: Box[]): Box {
  if (!boxes.length) return { x: 0, y: 0, width: 0, height: 0 }
  const x = Math.min(...boxes.map((b) => b.x)),
    y = Math.min(...boxes.map((b) => b.y))
  return {
    x,
    y,
    width: Math.max(...boxes.map((b) => b.x + b.width)) - x,
    height: Math.max(...boxes.map((b) => b.y + b.height)) - y,
  }
}
export const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
export function translated(d: Doc, o: Item, delta: Point) {
  const t = outer(d, o).invert(),
    origin = t.point({ x: 0, y: 0 }),
    p = t.point(delta),
    a = attributes(o)
  return { x: a.x + p.x - origin.x, y: a.y + p.y - origin.y }
}
