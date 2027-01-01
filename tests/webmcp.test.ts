import test from 'node:test'
import assert from 'node:assert/strict'
import { Editor } from '../src/core/editor'
import { attributes } from '../src/core/model'
import { find } from '../src/core/queries'
import { createTools, type CanvasHost } from '../src/webmcp/tools'

function fixture(overrides: Partial<CanvasHost> = {}) {
  const editor = new Editor()
  const tools = createTools({
    editor,
    replace: (doc) => editor.replace(doc),
    preview: async (mode) => editor.setPreviewMode(mode),
    waitForRender: async () => ({ width: 1280, height: 720, scale: 1 }),
    measure: (ids) => ids,
    bounds: () => new Map(),
    fontStatus: () => '未読込',
    loadFont: async () => {},
    exportImage: async (options) => options,
    saveProject: () => {},
    ...overrides,
  })
  const call = (name: string, input: unknown = {}, signal = new AbortController().signal) => {
    const t = tools.find((t) => t.name === 'popoi_' + name)
    assert.ok(t)
    return t.execute(input, { signal })
  }
  return { editor, tools, call }
}

test('WebMCP descriptors have stable names, schema and annotations', () => {
  const { tools } = fixture()
  assert.equal(tools.length, 19)
  assert.equal(new Set(tools.map((t) => t.name)).size, tools.length)
  for (const t of tools) {
    assert.match(t.name, /^popoi_[a-z_]+$/)
    assert.equal(t.inputSchema.type, 'object')
    assert.equal(t.inputSchema.additionalProperties, false)
  }
  const hints = (name: string) => tools.find((t) => t.name === 'popoi_' + name)!.annotations
  assert.equal(hints('get_document').readOnlyHint, true)
  assert.equal(hints('measure_objects').untrustedContentHint, true)
  assert.equal(hints('remove_objects').consequentialHint, true)
  assert.ok(!hints('update_objects').readOnlyHint)
})

test('WebMCP patches preserve unspecified fields, hidden state and guides', async () => {
  const { editor, call } = fixture()
  const guides = { x: [1], y: [2] }
  await call('create_document', { guides })
  await call('configure_document', { width: 480 })
  assert.deepEqual(editor.getDocument().guides, guides)
  await call('add_objects', {
    objects: [
      { id: 'g', type: 'Group' },
      { id: 's', type: 'Star', parent: 'g', visible: false, selectable: false, attrs: { x: 42 } },
    ],
  })
  await call('update_objects', { changes: [{ id: 's', attrs: { y: 100 } }] })
  const s = find(editor.getDocument(), 's')!
  assert.deepEqual(s.attrs, { x: 42, y: 100 })
  assert.equal(s.visible, false)
  assert.equal(s.selectable, false)
  assert.deepEqual(editor.getSelection(), ['g'])
  await call('update_objects', { changes: [{ id: 'g', locked: true }] })
  await assert.rejects(
    call('update_objects', { changes: [{ id: 's', locked: false, attrs: { x: 0 } }] }),
  )
  await assert.rejects(call('remove_objects', { ids: ['s'] }))
  await call('update_objects', { changes: [{ id: 'g', visible: false }] })
  assert.equal(find(editor.getDocument(), 'g')!.locked, true)
})

test('invalid tool inputs and aborted commands leave state and undo history intact', async () => {
  const { editor, call } = fixture()
  const [layer] = editor.getDocument().objects
  const before = editor.getState()
  await assert.rejects(
    call('update_objects', {
      changes: [
        { id: layer.id, name: 'changed' },
        { id: 'missing', name: 'other' },
      ],
    }),
  )
  await assert.rejects(
    call('add_objects', {
      objects: [
        { type: 'Rect', id: 'a' },
        { type: 'Text', id: 'a' },
      ],
    }),
  )
  await assert.rejects(call('add_objects', { objects: [{ type: 'Rect', attrs: { badField: true } }] }))
  await assert.rejects(call('set_selection', { ids: ['missing'] }))
  await assert.rejects(call('open_project', { json: '{"version":9}' }))
  await assert.rejects(call('export_image', { scope: 'region' }))
  await assert.rejects(call('remove_objects', { ids: [layer.id] }, AbortSignal.abort()), {
    name: 'AbortError',
  })
  assert.equal(editor.getState(), before)
  assert.equal(editor.canUndo, false)
})

test('GUI and tools use the same selection and undo steps, including grouped batches', async () => {
  const { editor, call } = fixture()
  await call('add_objects', {
    objects: [
      { id: 'a', type: 'Circle' },
      { id: 'b', type: 'Text' },
    ],
  })
  editor.undo()
  assert.equal(editor.getDocument().objects.length, 1)
  await call('history', { action: 'redo' })
  editor.setSelection(['b'])
  await call('edit_selection', { action: 'move', delta: { x: 5, y: 10 } })
  assert.equal(find(editor.getDocument(), 'b')?.attrs.x, 5)
  await call('remove_objects', { ids: ['a'] })
  assert.equal(find(editor.getDocument(), 'a'), undefined)
  editor.undo()
  assert.deepEqual(editor.getSelection(), ['b'])
  await call('repeat_selection', { columns: 4, circular: true })
  assert.equal(editor.getSelection().length, 4)
  await call('edit_selection', { action: 'group' })
  assert.equal(find(editor.getDocument(), editor.getSelection()[0])?.type, 'Group')
})

test('summary excludes asset bytes and project round trips preserve them', async () => {
  const { editor, call } = fixture()
  const src = 'data:image/png;base64,AA=='
  await call('add_objects', {
    objects: [{ id: 'logo', type: 'Image', attrs: { image: 'a' } }],
    assets: { a: src },
  })
  const d = editor.getDocument()
  const summary = await call('get_document')
  assert.ok(!JSON.stringify(summary).includes(src))
  assert.deepEqual(await call('get_document', { detail: 'project' }), { project: d })
  assert.deepEqual(await call('get_document', { detail: 'objects', limit: 1 }), {
    ...(summary as object),
    objects: [d.objects[0]],
    matched: 2,
    nextOffset: 1,
  })
  await call('create_document')
  await call('open_project', { json: JSON.stringify(d) })
  assert.deepEqual(editor.getDocument(), d)
})

test('alignment does not affect another selection after an asynchronous layout', async () => {
  const { editor, call } = fixture()
  await call('add_objects', {
    objects: [
      { id: 'a', type: 'Circle' },
      { id: 'b', type: 'Rect' },
    ],
  })
  const before = editor.getDocument()
  const operation = call('align_selection', { axis: 'x', mode: 'center' })
  editor.setSelection(['a'])
  await assert.rejects(operation, /選択/)
  assert.equal(editor.getDocument(), before)
})

test('WebMCP paths use solid fills by default and respect explicit stroke-only paths', async () => {
  const { editor, call } = fixture()
  const fill = '#abcdef'
  await call('add_objects', {
    objects: [
      { id: 'solid', type: 'Path', attrs: { fill } },
      { id: 'outline', type: 'Path', attrs: { fill, fillType: 'none' } },
      { id: 'line', type: 'Line' },
    ],
  })
  const attrs = (id: string) => attributes(find(editor.getDocument(), id)!)
  assert.equal(attrs('solid').fillType, 'color')
  assert.equal(attrs('solid').fill, fill)
  assert.equal(attrs('solid').strokeWidth, 6)
  assert.equal(attrs('outline').fillType, 'none')
  assert.equal(attrs('line').fillType, 'none')
})
