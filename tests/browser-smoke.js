// Run with playwright-cli run-code --filename=tests/browser-smoke.js on a disposable browser profile.
async function checkProjects(page) {
  const button = (name) => page.getByRole('button', { name, exact: true })
  const ready = async (selector) => {
    const el = page.locator(selector + '[data-render-ready=true]')
    await el.waitFor({ timeout: 15000 })
    return el
  }
  const records = []
  for (const [id, name, width, height] of [
    ['A', '秋田の冬', 1280, 720],
    ['B', '形のリズム', 1080, 1080],
    ['C', '海辺の休日', 1280, 720],
    ['D', '山の記憶', 1280, 800],
  ]) {
    await button('ファイル').click()
    await button('サンプルを開く').click()
    await button(name).click()
    await ready('#artboard')
    await button('ファイル').click()
    const [json] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('#save-project').click(),
    ])
    const prefix = 'output/playwright/' + id
    await json.saveAs(prefix + '.json')
    await page.locator('#add-Rect').click()
    await page.locator('#project-file').setInputFiles(prefix + '.json')
    await page.getByText('選択なし').waitFor()
    await ready('#artboard')
    await button('プレビュー設定').click()
    await button('100% 表示').click()
    const el = await ready('#preview')
    if ((await el.locator('canvas').count()) !== 1 || Number(await el.getAttribute('data-scale')) !== 1)
      throw Error(name + ' preview')
    const shot = await el.screenshot({ path: prefix + '-preview.png', scale: 'css' })
    const pixels = 'data:image/png;base64,' + shot.toString('base64')
    await page.keyboard.press('Escape')
    await button('書き出し').click()
    const [png] = await Promise.all([page.waitForEvent('download'), button('ダウンロード').click()])
    await png.saveAs(prefix + '.png')
    // Decode the actual download in the browser and compare it to the element screenshot.
    await button('画像を追加').click()
    const input = page.locator('#image-file')
    await input.evaluate((el) =>
      el.addEventListener('change', (e) => e.stopImmediatePropagation(), { capture: true, once: true }),
    )
    await input.setInputFiles(prefix + '.png')
    const result = await input.evaluate(async (el, preview) => {
      const data = await createImageBitmap(el.files[0])
      const ref = await createImageBitmap(await (await fetch(preview)).blob())
      const c = document.createElement('canvas')
      c.width = data.width
      c.height = data.height
      const ctx = c.getContext('2d', { willReadFrequently: true })
      const rgba = (image) => {
        ctx.drawImage(image, 0, 0)
        return ctx.getImageData(0, 0, c.width, c.height).data
      }
      const a = rgba(data),
        b = rgba(ref)
      return { width: data.width, height: data.height, equal: a.every((v, i) => v === b[i]) }
    }, pixels)
    await button('閉じる').click()
    if (result.width !== width || result.height !== height || !result.equal)
      throw Error(name + ' ' + JSON.stringify(result))
    records.push({ name, ...result })
  }
  return records
}
