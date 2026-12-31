import '@fontsource-variable/noto-sans-jp'
import '@fontsource-variable/noto-serif-jp'
import '@fontsource-variable/inter'
import { parseDocument as parseHTML } from 'htmlparser2'
import fonts from '../core/fonts.json'
import { attributes, hasText, type Doc, type Item } from '../core/model'
import { parents } from '../core/queries'
type ChildNode = ReturnType<typeof parseHTML>['children'][number]
export const listFonts = () => fonts
const local = ['Noto Sans JP', 'Noto Serif JP', 'Inter']
export const family = (name: string) => (local.includes(name) ? name + ' Variable' : name)
const sheets = new Map<string, Promise<void>>()
const fontState = new Map<string, string>()
export const fontStatus = (name: string, weight: number) => fontState.get(name + weight) ?? '未読込'
export async function loadFont(name: string, weight: number, text: string) {
  const key = name + weight
  if (!fonts.some((f) => f.name === name && f.weights.includes(weight)))
    throw Error('フォント指定が無効です')
  fontState.set(key, '読込中')
  try {
    if (!local.includes(name) && !sheets.has(key)) {
      const request = fetch(
        'https://fonts.googleapis.com/css2?family=' +
          encodeURIComponent(name) +
          ':wght@' +
          weight +
          '&display=swap',
        { signal: AbortSignal.timeout(12000) },
      ).then(async (res) => {
        if (!res.ok) throw Error(res.statusText)
        const style = document.createElement('style')
        style.textContent = await res.text()
        document.head.append(style)
      })
      sheets.set(key, request)
    }
    await sheets.get(key)
    const faces = await document.fonts.load(weight + ' 32px "' + family(name) + '"', text || 'Aあ')
    if (!faces.length && !document.fonts.check(weight + ' 32px "' + family(name) + '"', text))
      throw Error(name)
    fontState.set(key, '読込済み')
  } catch {
    sheets.delete(key)
    fontState.set(key, '失敗')
    throw Error(name + ' ' + weight + ' を読み込めません。接続を確認するか、同梱書体を選んでください。')
  }
}
export function decode(src: string) {
  const im = new Image()
  im.src = src
  return im
    .decode()
    .then(() => im)
    .catch(() => {
      throw Error('画像のデコードに失敗しました')
    })
}
const allowedTags = new Set(
  'p div span b strong i em u s br ruby rt rp small sup sub mark code h1 h2 h3 section'.split(' '),
)
const properties = new Set(
  'writing-mode text-combine-upright text-orientation text-emphasis text-emphasis-color text-emphasis-style text-emphasis-position ruby-position font-family font-size font-style font-weight font-feature-settings font-variant color background-color line-height letter-spacing word-spacing word-break white-space overflow-wrap vertical-align text-align text-decoration text-indent text-shadow text-transform padding padding-block padding-inline margin margin-block margin-inline border border-radius border-color border-width box-sizing display width height max-width max-height column-count column-width column-gap column-rule column-fill columns break-inside break-before break-after align-items justify-content flex-direction gap -webkit-text-stroke'.split(
    ' ',
  ),
)
function style(el: HTMLElement, css: string) {
  for (const line of css.split(';')) {
    const i = line.indexOf(':'),
      key = line.slice(0, i).trim().toLowerCase(),
      value = line.slice(i + 1).trim()
    if (
      i < 1 ||
      !properties.has(key) ||
      /[^\p{L}\p{N}\s.,%#+/\-'"()]/u.test(value) ||
      /(url|image|var|attr|element|paint|src)\s*\(/i.test(value)
    )
      continue
    const font = fonts.find((f) => f.name === value.replace(/['"]/g, ''))
    el.style.setProperty(key, key === 'font-family' && font ? '"' + family(font.name) + '"' : value)
  }
}
// Build only known elements. Never hand untrusted markup or attributes to a live DOM parser.
function append(el: HTMLElement, nodes: ChildNode[], depth = 0) {
  if (depth > 40) return
  for (const node of nodes) {
    if (node.type === 'text') el.append(document.createTextNode(node.data))
    else if (node.type === 'tag' && allowedTags.has(node.name)) {
      const child = document.createElement(node.name)
      style(child, node.attribs.style ?? '')
      append(child, node.children, depth + 1)
      el.append(child)
    }
  }
}
export const nativeHTML = () => 'drawElementImage' in CanvasRenderingContext2D.prototype
function richElement(o: Item) {
  const a = attributes(o),
    div = document.createElement('div')
  Object.assign(div.style, {
    boxSizing: 'border-box',
    width: a.width + 'px',
    height: a.height + 'px',
    overflow: 'hidden',
    background: 'transparent',
    margin: '0',
    padding: a.padding + 'px',
    fontFamily: '"' + family(a.fontFamily) + '"',
    fontStyle: a.italic ? 'italic' : 'normal',
    fontSize: a.fontSize + 'px',
    fontWeight: String(a.fontWeight),
    lineHeight: String(a.lineHeight),
    letterSpacing: a.letterSpacing + 'px',
    textDecoration: a.textDecoration,
    textAlign: a.align,
    color: a.fill,
    whiteSpace: a.wrap === 'none' ? 'pre' : 'pre-wrap',
    wordBreak: a.wrap === 'char' ? 'break-all' : 'normal',
    webkitTextStroke: a.strokeWidth + 'px ' + a.stroke,
  })
  style(div, a.css)
  append(div, parseHTML(a.text).children)
  return div
}
export function dataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onerror = () => reject(r.error)
    r.onload = () => resolve(String(r.result))
    r.readAsDataURL(blob)
  })
}
async function embeddedFonts(div: HTMLElement) {
  const text = div.textContent ?? '',
    names = [div, ...div.querySelectorAll<HTMLElement>('*')].map((e) =>
      e.style.fontFamily.replace(/['"]/g, ''),
    )
  const rules: string[] = []
  for (const sheet of document.styleSheets) {
    for (const rule of sheet.cssRules) {
      if (
        !(rule instanceof CSSFontFaceRule) ||
        !names.includes(rule.style.getPropertyValue('font-family').replace(/['"]/g, ''))
      )
        continue
      const ranges = rule.style.getPropertyValue('unicode-range').match(/[\da-f]+(?:-[\da-f]+)?/gi)
      if (
        ranges &&
        !ranges.some((range) => {
          const [l, h = l] = range.split('-').map((x) => parseInt(x, 16))
          return Array.from(text).some((ch) => {
            const n = ch.codePointAt(0)!
            return n >= l && n <= h
          })
        })
      )
        continue
      const src = rule.style.getPropertyValue('src').match(/url\(["']?([^"')]+)/)?.[1]
      if (!src) continue
      const url = new URL(src, sheet.href || location.href)
      if (
        url.origin !== location.origin &&
        url.hostname !== 'fonts.gstatic.com' &&
        url.protocol !== 'data:'
      )
        continue
      const inline = await dataURL(await (await fetch(url)).blob())
      rules.push(rule.cssText.replace(src, inline))
    }
  }
  return rules.join('\n')
}
async function raster(o: Item, div: HTMLElement, ratio: number) {
  const { width, height } = attributes(o)
  const c = document.createElement('canvas')
  c.width = Math.ceil(width * ratio)
  c.height = Math.ceil(height * ratio)
  if (c.width * c.height > 40000000) throw Error('リッチテキストの描画領域が大きすぎます')
  const ctx = c.getContext('2d')!
  if (nativeHTML()) {
    c.setAttribute('content', 'drawable')
    div.setAttribute('drawable', '')
    c.style.cssText =
      'position:fixed;top:0;left:0;pointer-events:none;z-index:-10;width:' +
      width +
      'px;height:' +
      height +
      'px'
    c.append(div)
    try {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(reject, 1600)
        c.addEventListener(
          'paint',
          () => {
            clearTimeout(timer)
            try {
              const context = ctx as CanvasRenderingContext2D & {
                drawElementImage: (element: HTMLElement, ...coordinates: number[]) => void
              }
              context.drawElementImage(div, 0, 0, c.width, c.height)
              ctx.getImageData(0, 0, 1, 1)
              resolve()
            } catch (error) {
              reject(error)
            }
          },
          { once: true },
        )
        document.body.append(c)
      })
      return c
    } catch {
      /* Fall back when the implementation cannot read back HTML pixels. */
    } finally {
      c.remove()
      div.removeAttribute('drawable')
    }
  }
  const sheet = document.createElement('style')
  sheet.textContent = await embeddedFonts(div)
  div.prepend(sheet)
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    c.width +
    '" height="' +
    c.height +
    '" viewBox="0 0 ' +
    width +
    ' ' +
    height +
    '"><foreignObject width="100%" height="100%">' +
    new XMLSerializer().serializeToString(div) +
    '</foreignObject></svg>'
  const image = await decode('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg))
  ctx.drawImage(image, 0, 0)
  ctx.getImageData(0, 0, 1, 1)
  return c
}
const loaded = new Map<string, Promise<HTMLImageElement>>()
export type Resources = {
  images: Map<string, HTMLImageElement>
  rich: Map<string, HTMLCanvasElement>
  errors: string[]
}
export async function prepare(d: Doc, ratio = 1): Promise<Resources> {
  const images = new Map<string, HTMLImageElement>(),
    rich = new Map<string, HTMLCanvasElement>(),
    errors: string[] = []
  const report = (e: unknown) => errors.push(String(e))
  const visible = d.objects.filter((o) => o.visible && parents(d, o).every((parent) => parent.visible))
  const used = new Set(
    visible.flatMap((o) => [
      o.attrs.image,
      o.attrs.fillType === 'pattern' ? o.attrs.pattern : undefined,
    ]),
  )
  const assets = Object.entries(d.assets).filter(([id]) => used.has(id))
  for (const src of loaded.keys()) if (!assets.some(([, v]) => v === src)) loaded.delete(src)
  await Promise.all(
    assets.map(async ([id, src]) => {
      if (!loaded.has(src)) loaded.set(src, decode(src))
      try {
        images.set(id, await loaded.get(src)!)
      } catch (e) {
        report(e)
      }
    }),
  )
  const texts = visible.filter(hasText),
    divs = new Map<Item, HTMLElement>()
  const requests = new Map<string, { name: string; weight: number; text: string }>()
  function request(name: string, weight: number, text: string) {
    const key = name + weight
    requests.set(key, { name, weight, text: (requests.get(key)?.text ?? '') + text })
  }
  for (const o of texts) {
    const a = attributes(o)
    if (o.type === 'RichText') {
      const div = richElement(o)
      divs.set(o, div)
      for (const el of [div, ...div.querySelectorAll<HTMLElement>('*')]) {
        let face = '',
          weight = ''
        for (let p: HTMLElement | null = el; p; p = p.parentElement) {
          face ||= p.style.fontFamily
          weight ||= p.style.fontWeight || (['B', 'STRONG'].includes(p.tagName) ? '700' : '')
        }
        const font = fonts.find((f) => family(f.name) === face.replace(/['"]/g, ''))
        if (font) {
          const value = weight === 'bold' ? 700 : Number(weight) || a.fontWeight
          const w = font.weights.reduce((a, b) => (Math.abs(a - value) < Math.abs(b - value) ? a : b))
          request(font.name, w, el.textContent ?? '')
        }
      }
    }
    request(a.fontFamily, a.fontWeight, divs.get(o)?.textContent ?? a.text)
  }
  await Promise.all([...requests.values()].map((r) => loadFont(r.name, r.weight, r.text).catch(report)))
  await Promise.all(
    [...divs].map(async ([o, div]) => {
      try {
        rich.set(o.id, await raster(o, div, ratio))
      } catch (e) {
        report(e)
      }
    }),
  )
  return { images, rich, errors }
}
