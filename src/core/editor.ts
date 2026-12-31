import { Transform } from 'konva/lib/Util.js'
import {
  attributes,
  container,
  createDocument,
  make,
  parseDocument,
  uid,
  type Attrs,
  type Doc,
  type Item,
  type Kind,
} from './model'
import {
  branch,
  children,
  find,
  locked,
  outer,
  roots,
  translated,
  union,
  world,
  type Box,
  type Point,
} from './queries'
import { History } from './history'
type Snapshot = { doc: Doc; ids: string[] }
export type Preview = false | 'fit' | 'actual'
export type Change = { id: string; attrs?: Attrs } & Partial<
  Pick<Item, 'visible' | 'selectable' | 'locked' | 'name'>
>
export type Repeat = {
  rows: number
  columns: number
  dx: number
  dy: number
  circular: boolean
  cx: number
  cy: number
  angle: number
  scale: number
  rotate: boolean
}
const idsOf = (items: Item[]) => items.map((o) => o.id)
function rebase(d: Doc, o: Item, to: string | null, transform = new Transform()): Item {
  const t = to ? world(d, find(d, to)!).invert() : new Transform()
  const { offsetX, offsetY } = attributes(o)
  const attrs = t.multiply(transform).multiply(world(d, o)).translate(offsetX, offsetY).decompose()
  if (Object.is(attrs.rotation, -0)) attrs.rotation = 0
  return { ...o, parent: to, attrs: { ...o.attrs, ...attrs } }
}
function copyTree(source: Doc, items: Item[], to: Doc, change: (o: Item) => Item) {
  const ids = new Map(items.map((o) => [o.id, uid()]))
  return branch(source, idsOf(items))
    .map((o) => {
      const root = ids.has(o.id)
      if (!root) ids.set(o.id, uid())
      return { o, root }
    })
    .map(({ o, root }) => {
      const v = root ? change(o) : { ...o, parent: ids.get(o.parent!)! }
      if (root && v.type !== 'Layer' && !find(to, v.parent))
        v.parent = children(to, null).at(-1)?.id ?? null
      return { ...v, id: ids.get(o.id)! }
    })
}
export class Editor {
  private state: Snapshot
  private listeners = new Set<() => void>()
  private history = new History<Snapshot>()
  private clipboard?: Snapshot
  private preview: Preview = false
  private snapshot: { doc: Doc; ids: string[]; preview: Preview }
  constructor(doc = createDocument()) {
    this.state = { doc: parseDocument(doc), ids: [] }
    this.snapshot = { ...this.state, preview: false }
  }
  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }
  getState = () => this.snapshot
  getDocument = () => this.state.doc
  getSelection = () => this.state.ids
  get canUndo() {
    return this.history.canUndo
  }
  get canRedo() {
    return this.history.canRedo
  }
  private emit() {
    this.snapshot = { ...this.state, preview: this.preview }
    this.listeners.forEach((fn) => fn())
  }
  setPreviewMode(mode: Preview) {
    this.preview = mode
    this.emit()
  }
  setSelection(ids: string[]) {
    this.state = { ...this.state, ids: idsOf(roots(this.state.doc, ids)) }
    this.emit()
  }
  select(id: string, multi = false) {
    const ids = this.state.ids
    this.setSelection(!multi ? [id] : ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id])
  }
  undo() {
    this.state = this.history.undo(this.state)
    this.emit()
  }
  redo() {
    this.state = this.history.redo(this.state)
    this.emit()
  }
  replace(doc: Doc, ids: string[] = []) {
    const next = parseDocument(doc)
    this.history.push(this.state)
    this.state = { doc: next, ids }
    this.emit()
  }
  private commit(objects: Item[], ids = this.state.ids, patch: Partial<Doc> = {}) {
    const used = new Set(objects.flatMap((o) => [o.attrs.image, o.attrs.pattern]))
    const assets = Object.fromEntries(
      Object.entries(patch.assets ?? this.state.doc.assets).filter(([id]) => used.has(id)),
    )
    this.replace({ ...this.state.doc, ...patch, assets, objects }, ids)
  }
  configure(patch: Partial<Omit<Doc, 'objects' | 'version'>>, scale = false) {
    const { doc: d, ids } = this.state
    const objects = scale
      ? d.objects.map((o) =>
          o.parent
            ? o
            : rebase(
                d,
                o,
                null,
                new Transform().scale(
                  (patch.width ?? d.width) / d.width,
                  (patch.height ?? d.height) / d.height,
                ),
              ),
        )
      : d.objects
    this.commit(objects, ids, patch)
  }
  private selected() {
    const { doc, ids } = this.state
    return roots(doc, ids).filter((o) => !locked(doc, o))
  }
  addObjects(objects: Item[], assets: Doc['assets'] = {}) {
    const d = this.state.doc
    if (
      objects.some((o) => {
        const p = find(d, o.parent)
        return p && locked(d, p)
      })
    )
      throw Error('親がロックされています')
    const next = [...d.objects, ...objects]
    const withObjects = { ...d, objects: next }
    this.commit(next, idsOf(roots(withObjects, idsOf(objects))), { assets: { ...d.assets, ...assets } })
  }
  insert(type: Kind, attrs: Attrs = {}, asset?: string) {
    const d = this.state.doc,
      sel = this.selected()[0]
    let parent = sel ? (container(sel) ? sel : find(d, sel.parent)) : undefined
    parent ??= children(d, null)
      .reverse()
      .find((o) => !o.locked)
    const extra: Item[] = []
    if (!parent && type !== 'Layer') {
      parent = make('Layer')
      extra.push(parent)
    }
    const o = make(type, attrs, undefined, type === 'Layer' ? null : parent!.id)
    if (!container(o)) {
      const a = attributes(o),
        center = ['Circle', 'Ellipse', 'RegularPolygon', 'Star', 'Ring', 'Arc', 'Wedge'].includes(type)
      const p = world(d, parent!)
        .invert()
        .point({ x: d.width / 2, y: d.height / 2 })
      o.attrs = { x: p.x - (center ? 0 : a.width / 2), y: p.y - (center ? 0 : a.height / 2), ...o.attrs }
    }
    if (type === 'Layer') o.name += ' ' + (children(d, null).length + 1)
    this.addObjects([...extra, o], asset ? { [attrs.image!]: asset } : {})
    if (extra.length) this.setSelection([o.id])
  }
  updateObjects(changes: Change[], assets: Doc['assets'] = {}) {
    const d = this.state.doc,
      map = new Map(changes.map((c) => [c.id, c]))
    const objects = d.objects.map((o) => {
      const c = map.get(o.id)
      if (!c) return o
      if (locked(d, o) && c.locked === undefined && c.visible === undefined)
        throw Error('ロックを解除してください')
      return { ...o, ...c, attrs: { ...o.attrs, ...c.attrs } }
    })
    this.commit(objects, this.state.ids, { assets: { ...d.assets, ...assets } })
  }
  setFillType(fillType: Required<Attrs>['fillType']) {
    this.updateObjects(
      this.selected().map((o) => {
        const a = attributes(o)
        const attrs: Attrs = { fillType }
        if (fillType === 'radial-gradient' && a.fillType !== fillType) {
          const centered = [
            'Circle',
            'Ellipse',
            'RegularPolygon',
            'Star',
            'Ring',
            'Arc',
            'Wedge',
          ].includes(o.type)
          attrs.startX = attrs.endX = centered ? 0 : a.width / 2
          attrs.startY = attrs.endY = centered ? 0 : a.height / 2
          attrs.endRadius = centered
            ? Math.max(a.radius, a.outerRadius)
            : Math.hypot(a.width, a.height) / 2
        } else if (fillType === 'linear-gradient' && a.startX === a.endX && a.startY === a.endY) {
          Object.assign(attrs, { startX: 0, startY: 0, endX: a.width, endY: a.height })
        }
        return { id: o.id, attrs }
      }),
    )
  }
  patch(attrs: Attrs) {
    this.updateObjects(this.selected().map((o) => ({ id: o.id, attrs })))
  }
  pivot(id: string, p: Point) {
    const o = find(this.state.doc, id)!,
      point = world(this.state.doc, o).point(p)
    this.updateObjects([
      { id, attrs: { ...outer(this.state.doc, o).invert().point(point), offsetX: p.x, offsetY: p.y } },
    ])
  }
  move(delta: Point) {
    this.updateObjects(
      this.selected().map((o) => ({ id: o.id, attrs: translated(this.state.doc, o, delta) })),
    )
  }
  removeObjects(ids = this.state.ids) {
    const d = this.state.doc,
      del = new Set(branch(d, idsOf(roots(d, ids).filter((o) => !locked(d, o)))))
    this.commit(
      d.objects.filter((o) => !del.has(o)),
      [],
    )
  }
  copy() {
    this.clipboard = this.state
  }
  paste(duplicate = false) {
    const source = duplicate ? this.state : this.clipboard
    if (!source || !source.ids.length) return
    const d = this.state.doc,
      items = roots(source.doc, source.ids)
    const clones = copyTree(source.doc, items, d, (o) => ({
      ...o,
      attrs: { ...o.attrs, ...translated(source.doc, o, { x: 20, y: 20 }) },
    }))
    if (!children(d, null).length && clones.some((o) => o.type !== 'Layer' && !o.parent)) {
      const layer = make('Layer')
      clones.forEach((o) => {
        if (!o.parent && o.type !== 'Layer') o.parent = layer.id
      })
      clones.unshift(layer)
    }
    const assets: Doc['assets'] = {}
    const remap = new Map<string, string>()
    for (const o of clones) {
      o.attrs = { ...o.attrs }
      for (const field of ['image', 'pattern'] as const) {
        const key = o.attrs[field]
        if (!key) continue
        if (!remap.has(key))
          remap.set(key, d.assets[key] && d.assets[key] !== source.doc.assets[key] ? uid() : key)
        const value = remap.get(key)!
        assets[value] = source.doc.assets[key]
        o.attrs[field] = value
      }
    }
    this.addObjects(clones, assets)
  }
  duplicateObjects() {
    this.paste(true)
  }
  groupObjects() {
    const d = this.state.doc,
      items = this.selected(),
      top = items.at(-1)
    if (!top || items.some((o) => o.type === 'Layer' || o.parent !== top.parent))
      throw Error('同じ階層で選択してください')
    const g = make('Group', {}, 'グループ', top.parent)
    this.commit(
      d.objects.flatMap((o) =>
        items.includes(o) ? [...(o === top ? [g] : []), { ...o, parent: g.id }] : [o],
      ),
      [g.id],
    )
  }
  ungroupObjects() {
    const d = this.state.doc,
      groups = this.selected().filter((o) => o.type === 'Group')
    const kids = groups.flatMap((g) => children(d, g.id))
    this.commit(
      d.objects
        .filter((o) => !kids.includes(o))
        .flatMap((o) =>
          groups.includes(o) ? children(d, o.id).map((c) => rebase(d, c, o.parent)) : [o],
        ),
      idsOf(kids),
    )
  }
  reparent(parent: string) {
    const d = this.state.doc,
      items = this.selected(),
      target = find(d, parent)
    if (
      !target ||
      locked(d, target) ||
      !container(target) ||
      items.some((o) => o.type === 'Layer') ||
      branch(d, idsOf(items)).includes(target)
    )
      throw Error('移動先が無効です')
    this.commit([
      ...d.objects.filter((o) => !items.includes(o)),
      ...items.map((o) => rebase(d, o, parent)),
    ])
  }
  reorderObjects(direction: 'top' | 'up' | 'down' | 'bottom') {
    const d = this.state.doc,
      selected = this.selected(),
      objects = [...d.objects],
      up = ['top', 'up'].includes(direction)
    for (const parent of new Set(selected.map((o) => o.parent))) {
      const list = children(d, parent)
      if (up) list.reverse()
      if (direction === 'top' || direction === 'bottom')
        list.sort((a, b) => Number(selected.includes(b)) - Number(selected.includes(a)))
      else
        for (let i = 1; i < list.length; i++)
          if (selected.includes(list[i]) && !selected.includes(list[i - 1]))
            [list[i - 1], list[i]] = [list[i], list[i - 1]]
      if (up) list.reverse()
      let i = 0
      objects.forEach((o, index) => {
        if (o.parent === parent) objects[index] = list[i++]
      })
    }
    this.commit(objects)
  }
  align(
    boxes: Map<string, Box>,
    axis: 'x' | 'y',
    mode: number | 'distribute' | 'gap',
    canvas: boolean,
    gap = 0,
  ) {
    const d = this.state.doc,
      items = this.selected().filter((o) => boxes.has(o.id)),
      box = (o: Item) => boxes.get(o.id)!,
      size = axis === 'x' ? 'width' : 'height'
    const area = canvas ? { x: 0, y: 0, width: d.width, height: d.height } : union(items.map(box))
    const sorted = items.sort((a, b) => box(a)[axis] - box(b)[axis])
    let cursor = area[axis]
    if (mode === 'distribute')
      gap = (area[size] - items.reduce((s, o) => s + box(o)[size], 0)) / Math.max(1, items.length - 1)
    this.updateObjects(
      sorted.map((o) => {
        const b = box(o),
          target = typeof mode === 'number' ? area[axis] + (area[size] - b[size]) * mode : cursor
        cursor += b[size] + gap
        return { id: o.id, attrs: translated(d, o, { x: 0, y: 0, [axis]: target - b[axis] }) }
      }),
    )
  }
  repeat(r: Repeat) {
    const d = this.state.doc,
      items = this.selected(),
      copies: Item[] = []
    if (
      !Number.isInteger(r.rows) ||
      !Number.isInteger(r.columns) ||
      r.rows < 1 ||
      r.columns < 1 ||
      r.rows * r.columns > 1000 ||
      r.rows * r.columns * branch(d, idsOf(items)).length > 10000
    )
      throw Error('配置数が無効です（最大1000組）')
    for (let i = 1; i < r.rows * r.columns; i++) {
      copies.push(
        ...copyTree(d, items, d, (o) => {
          const a = attributes(o),
            p = world(d, o).point({ x: a.offsetX, y: a.offsetY }),
            angle = (i * r.angle * Math.PI) / 180
          const t = r.circular
            ? new Transform()
                .translate(r.cx, r.cy)
                .rotate(angle)
                .translate(p.x - r.cx, p.y - r.cy)
                .rotate(r.rotate ? 0 : -angle)
            : new Transform()
                .translate(p.x + (i % r.columns) * r.dx, p.y + Math.floor(i / r.columns) * r.dy)
                .rotate(angle)
          t.scale(r.scale ** i, r.scale ** i).translate(-p.x, -p.y)
          return rebase(d, o, o.parent, t)
        }),
      )
    }
    this.commit(
      [...d.objects, ...copies],
      [...idsOf(items), ...idsOf(roots({ ...d, objects: [...d.objects, ...copies] }, idsOf(copies)))],
    )
  }
}
