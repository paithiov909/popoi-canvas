import test from 'node:test'
import assert from 'node:assert/strict'
import { Editor } from '../src/core/editor'
import { attributes, createDocument, make, parseDocument, type Item } from '../src/core/model'
import { children, find, world } from '../src/core/queries'
import { geometry, winter } from '../src/demos'

function sample() {
  const e = new Editor()
  e.insert('Rect', { x: 100, y: 150, width: 80, height: 60 })
  const id = e.getSelection()[0]
  const current = () => find(e.getDocument(), id)!
  const matrix = () => world(e.getDocument(), current()).getMatrix()
  return { e, id, current, matrix }
}
const approx = (a: number[], b: number[]) =>
  a.forEach((n, i) => assert.ok(Math.abs(n - b[i]) < 1e-6, n + ' != ' + b[i]))
test('versions, ids, structure and asset references are checked before commit', () => {
  const { e, current } = sample()
  const d = e.getDocument()
  assert.throws(() => e.replace({ ...d, objects: [...d.objects, current()] }))
  assert.throws(() => parseDocument({ ...d, version: 2 }))
  assert.throws(() => parseDocument({ ...d, assets: { x: 'https://example.org' } }))
  assert.throws(() => e.patch({ image: 'missing' }))
  assert.throws(() => e.patch({ opacity: 2 }))
  assert.throws(() => e.patch({ scaleX: 0 }))
  assert.throws(() =>
    e.patch({ filters: [{ type: 'Pixelate', params: { pixelSize: 0 }, enabled: true }] }),
  )
  const g = make('Group')
  g.parent = g.id
  assert.throws(() => e.replace({ ...d, objects: [g] }))
  assert.throws(() => e.addObjects([g]))
  assert.equal(e.getDocument(), d)
})
test('history restores data and selection independently of preview state', () => {
  const { e, id, current } = sample()
  e.patch({ y: 55 })
  e.setPreviewMode('fit')
  e.removeObjects()
  assert.equal(current(), undefined)
  e.undo()
  assert.equal(current().attrs.y, 55)
  assert.deepEqual(e.getSelection(), [id])
  e.undo()
  assert.equal(current().attrs.y, 150)
  e.redo()
  assert.equal(current().attrs.y, 55)
  e.move({ x: 1, y: -1 })
  assert.equal(e.canRedo, false)
  assert.equal(e.getState().preview, 'fit')
})
test('moving between transformed layers and ungrouping preserve world geometry', () => {
  const { e, id, matrix } = sample()
  e.patch({ rotation: 29, skewX: -0.3, offsetX: 20, offsetY: 10, scaleY: -1.7 })
  e.groupObjects()
  e.patch({ rotation: 17, x: -40, y: 120, scaleX: 1.5, scaleY: 0.9 })
  const before = matrix()
  e.ungroupObjects()
  approx(matrix(), before)
  e.insert('Layer', { rotation: -16, scaleX: 1.4, skewY: 0.4, x: 200 })
  const layer = e.getSelection()[0]
  e.setSelection([id])
  e.reparent(layer)
  approx(matrix(), before)
  e.pivot(id, { x: 40, y: 30 })
  approx(matrix(), before)
  e.move({ x: 20, y: -61 })
  approx(
    matrix(),
    before.map((v, i) => v + (i === 4 ? 20 : i === 5 ? -61 : 0)),
  )
})
test('scaling the document includes nested offsets and remains undoable', () => {
  const { e, matrix } = sample()
  e.configure({ width: 2560, height: 360 }, true)
  approx(matrix(), [2, 0, 0, 0.5, 200, 75])
  e.undo()
  approx(matrix(), [1, 0, 0, 1, 100, 150])
})
test('duplicating a nested group retains editable independent branches', () => {
  const { e, id, current } = sample()
  e.groupObjects()
  e.groupObjects()
  e.duplicateObjects()
  const d = e.getDocument()
  assert.equal(d.objects.length, 7)
  assert.equal(new Set(d.objects.map((o) => o.id)).size, 7)
  const copy = d.objects.find((o) => o.type === 'Rect' && o.id !== id)!
  assert.notEqual(copy.parent, current().parent)
  e.updateObjects([{ id: copy.id, attrs: { x: 3 } }])
  assert.equal(current().attrs.x, 100)
  e.removeObjects()
  assert.equal(e.getDocument().objects.length, 4)
})
test('assets survive cross-document paste without copying unrelated data', () => {
  const e = new Editor()
  e.insert('Image', { image: 'a' }, 'data:image/png;base64,AA==')
  e.copy()
  e.replace(createDocument())
  e.insert('Image', { image: 'a' }, 'data:image/png;base64,AQ==')
  e.paste()
  const d = e.getDocument()
  assert.equal(Object.keys(d.assets).length, 2)
  assert.equal(d.assets[find(d, e.getSelection()[0])!.attrs.image!], 'data:image/png;base64,AA==')
  e.removeObjects()
  assert.deepEqual(Object.keys(e.getDocument().assets), ['a'])
})
test('repeat uses the pivot as the orbit point and scales each generation', () => {
  const { e } = sample()
  e.repeat({
    rows: 1,
    columns: 4,
    circular: true,
    cx: 0,
    cy: 0,
    angle: 90,
    rotate: false,
    scale: 0.5,
    dx: 0,
    dy: 0,
  })
  const o = e.getDocument().objects.at(-1)!
  const a = attributes(o)
  approx([a.x, a.y, a.scaleX, a.scaleY], [150, -100, 0.125, 0.125])
  assert.equal(e.getSelection().length, 4)
})
test('multi-object distribution, locking and stacking order', () => {
  const { e, id, current } = sample()
  e.insert('Rect', { x: 180, width: 30 })
  e.insert('Rect', { x: 400, width: 50 })
  const items = children(e.getDocument(), current().parent)
  e.setSelection(items.map((o) => o.id))
  const boxes = new Map(items.map((o: Item) => [o.id, attributes(o)]))
  e.align(boxes, 'x', 'distribute', false)
  assert.equal(e.getDocument().objects[2].attrs.x, 275)
  e.setSelection([id])
  e.reorderObjects('top')
  assert.equal(e.getDocument().objects.at(-1)?.id, id)
  e.updateObjects([{ id, locked: true }])
  e.removeObjects()
  assert.ok(current())
})
test('samples can be serialized with the v1 schema', () => {
  for (const d of [winter(), geometry()])
    assert.deepEqual(parseDocument(JSON.parse(JSON.stringify(d))), d)
  assert.equal(geometry().objects.filter((o) => o.type === 'Circle').length, 15)
})

test('radial fill starts with concentric circles and can switch back to a linear ramp', () => {
  const { e, current } = sample()
  e.setFillType('radial-gradient')
  const a = attributes(current())
  assert.equal(a.startX, a.endX)
  assert.equal(a.startY, a.endY)
  assert.equal(a.endRadius, 50)
  e.setFillType('linear-gradient')
  const b = attributes(current())
  assert.notEqual(b.startX, b.endX)
})
