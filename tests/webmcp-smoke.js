// Use a fresh profile. This exercises the browser's own registry and replaces the autosaved project.
async function checkWebMCP(page) {
  page.setDefaultTimeout(10000)
  await page.locator('#webmcp[data-status=ready]').waitFor({ state: 'attached' })
  const initial = await page.evaluate(async () => {
    const api = document.modelContext
    const tools = await api.getTools()
    return tools.filter((t) => t.name.startsWith('popoi_')).map((t) => t.name)
  })
  if (initial.length !== 19 || new Set(initial).size !== initial.length)
    throw Error('Unexpected tool list: ' + initial)
  const called = new Set()
  async function call(name, args = {}, fail = false) {
    const result = await page.evaluate(
      async ({ name, args }) => {
        const api = document.modelContext
        const tool = (await api.getTools()).find((t) => t.name === 'popoi_' + name)
        if (!tool) throw Error('Missing tool ' + name)
        const raw = await api.executeTool(tool, args)
        const response = typeof raw === 'string' ? JSON.parse(raw) : raw
        const block = response.content[0]
        if (response.isError) return { error: block.text }
        if (block.type === 'image') {
          const img = new Image()
          img.src = 'data:' + block.mimeType + ';base64,' + block.data
          await img.decode()
          return { width: img.width, height: img.height, mimeType: block.mimeType }
        }
        return JSON.parse(block.text)
      },
      { name, args },
    )
    if (Boolean(result.error) !== fail) throw Error(name + ' ' + JSON.stringify(result).slice(0, 400))
    called.add(name)
    return result
  }
  const check = (ok, msg) => {
    if (!ok) throw Error(msg)
  }
  const doc = await call('create_document', {
    name: '冬の便り',
    width: 800,
    height: 500,
    background: '#10243f',
  })
  const base = doc.layers[0].id
  await call('configure_document', { guides: { x: [100], y: [50] } })
  const fonts = await call('list_fonts', { query: 'Serif JP' })
  check(fonts.fonts.length === 1, 'font query')
  await call('load_font', { family: 'Noto Serif JP', sample: '冬の便り' })
  const effects = await call('describe_filters')
  check(effects.filters.length === 20, 'filters')
  const add = await call('add_objects', {
    objects: [
      { id: 'paper', type: 'Rect', attrs: { x: 60, y: 50, width: 300, height: 400, fill: '#ed6820' } },
      {
        id: 'title',
        type: 'RichText',
        attrs: {
          x: 535,
          y: 58,
          width: 100,
          height: 380,
          css: 'writing-mode:vertical-rl',
          fontSize: 66,
          fontFamily: 'Noto Serif JP',
          fill: '#ffffff',
          text: '冬の便り',
        },
      },
      { id: 'sun', type: 'Circle', attrs: { x: 360, y: 90, radius: 32, fill: '#f9e8bf' } },
    ],
  })
  check(add.addedIds.join() === 'paper,title,sun', 'batch IDs')
  await call('update_objects', {
    changes: [
      { id: 'paper', attrs: { x: 80 } },
      { id: 'sun', attrs: { opacity: 0.9 } },
    ],
  })
  const { measurements } = await call('measure_objects', { ids: ['paper', 'title'] })
  check(
    measurements[0].bounds.x === 80 && measurements[1].text.family === 'Noto Serif JP',
    'new scene metrics',
  )
  await call(
    'update_objects',
    {
      changes: [
        { id: 'paper', attrs: { x: 99 } },
        { id: 'missing', attrs: { y: 0 } },
      ],
    },
    true,
  )
  check((await call('get_document', { ids: ['paper'] })).objects[0].attrs.x === 80, 'atomic update')
  await call('set_selection', { ids: ['sun'] })
  const guiX = page.getByRole('spinbutton', { name: 'X', exact: true })
  await guiX.fill('412')
  await guiX.press('Enter')
  check((await call('get_document', { ids: ['sun'] })).objects[0].attrs.x === 412, 'GUI to WebMCP')
  await call('history', { action: 'undo' })
  await page.locator('input[aria-label=X]').waitFor()
  await page.waitForFunction(() => document.querySelector('input[aria-label=X]').value === '360')
  await call('history', { action: 'redo' })
  const copies = await call('repeat_selection', { columns: 3, dy: 0, dx: 100 })
  check(copies.selection.length === 3, 'copies')
  await call('align_selection', { axis: 'y', mode: 'center', relativeTo: 'canvas' })
  const group = await call('edit_selection', { action: 'group' })
  await call('edit_selection', { action: 'reparent', parent: base })
  const members = await call('edit_selection', { action: 'ungroup' })
  check(group.selection.length === 1 && members.selection.length === 3, 'hierarchy')
  await call('remove_objects', { ids: members.selection.slice(1) })
  const project = await call('get_document', { detail: 'project' })
  await call('open_project', { json: JSON.stringify(project.project) })
  const [file] = await Promise.all([page.waitForEvent('download'), call('save_project')])
  await file.saveAs('output/playwright/webmcp.json')
  const preview = await call('set_preview', { mode: 'actual' })
  check(preview.width === 800 && preview.scale === 1, 'preview')
  const target = page.locator('#preview[data-render-ready=true]')
  await target.screenshot({ path: 'output/playwright/webmcp-preview.png', scale: 'css' })
  check((await page.locator('.topbar').count()) === 0, 'preview UI')
  const image = await call('export_image', {
    scope: 'region',
    region: { x: 0, y: 0, width: 400, height: 270 },
    format: 'JPEG',
    scale: 1.5,
  })
  check(image.width === 600 && image.height === 405 && image.mimeType === 'image/jpeg', 'image result')
  const [png] = await Promise.all([
    page.waitForEvent('download'),
    call('export_image', { delivery: 'download' }),
  ])
  await png.saveAs('output/playwright/webmcp.png')
  await call('set_preview', { mode: 'edit' })
  await page.locator('#artboard[data-render-ready=true]').waitFor()
  check(called.size === initial.length, 'unexercised tool')
  return { tools: called.size, objects: project.project.objects.length, image, preview }
}
