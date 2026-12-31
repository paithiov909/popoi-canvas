import { createRoot } from 'react-dom/client'
import { useLayoutEffect, useRef } from 'react'
import { Stage, Layer } from 'react-konva'
import Konva from 'konva'
import { get, set } from 'idb-keyval'
import { parseDocument, type Doc } from './core/model'
import { branch, parents, union, type Box } from './core/queries'
import { Artwork, type Nodes } from './render/Artwork'
import { dataURL, decode, prepare } from './render/resources'
const key = 'popoi.project.v1'
export async function restore() {
  const saved = await get(key)
  return saved ? parseDocument(saved) : null
}
export const autosave = (d: Doc) => set(key, d)
export const serialize = (d: Doc) => JSON.stringify(d, null, 2)
export const deserialize = (text: string) => parseDocument(JSON.parse(text))
export function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
export function saveProject(d: Doc) {
  download(new Blob([serialize(d)], { type: 'application/json' }), d.name + '.json')
}
export async function importImage(file: Blob | string) {
  let blob: Blob
  if (typeof file === 'string') {
    const url = new URL(file)
    if (!['http:', 'https:'].includes(url.protocol)) throw Error('HTTP(S) URLを指定してください')
    const res = await fetch(url, {
      mode: 'cors',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(20000),
    }).catch(() => {
      throw Error('URLまたはCORSの設定を確認してください')
    })
    if (!res.ok) throw Error('画像の取得に失敗しました ' + res.status)
    blob = await res.blob()
  } else blob = file
  if (!/^image\/(png|jpeg|webp|gif|avif)$/i.test(blob.type))
    throw Error('PNG、JPEG、WebP、GIF、AVIFを選んでください')
  const src = await dataURL(blob),
    image = await decode(src)
  return { src, width: image.width, height: image.height }
}
export type Output = {
  format: 'PNG' | 'JPEG'
  transparent: boolean
  scale: number
  quality: number
  scope: 'all' | 'selection' | 'region'
  region: Box
}
export async function exportImage(source: Doc, ids: string[], opt: Output) {
  const selected = opt.scope === 'selection'
  const keep = new Set(branch(source, ids))
  if (selected && !keep.size) throw Error('オブジェクトを選択してください')
  for (const o of [...keep]) parents(source, o).forEach((p) => keep.add(p))
  const doc = {
    ...source,
    transparent: selected || (opt.format === 'PNG' ? opt.transparent : source.transparent),
    objects: selected ? source.objects.filter((o) => keep.has(o)) : source.objects,
  }
  const ratio = opt.scale
  if (!(ratio > 0 && ratio <= 16)) throw Error('倍率は0より大きく16以下にしてください')
  const resources = await prepare(doc, ratio)
  if (resources.errors.length) throw Error(resources.errors.join(' / '))
  const host = document.createElement('div'),
    root = createRoot(host),
    nodes: Nodes = new Map()
  let failure = ''
  try {
    const layer = await new Promise<Konva.Layer>((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error('描画がタイムアウトしました')), 15000)
      function Capture() {
        const layer = useRef<Konva.Layer>(null)
        useLayoutEffect(() => {
          clearTimeout(timeout)
          resolve(layer.current!)
        }, [])
        return (
          <Layer ref={layer} listening={false}>
            <Artwork {...{ doc, resources, nodes, ratio }} onError={(e) => (failure = e)} />
          </Layer>
        )
      }
      root.render(
        <Stage width={1} height={1}>
          <Capture />
        </Stage>,
      )
    })
    if (failure) throw Error(failure)
    const region = selected
      ? union(ids.flatMap((id) => (nodes.get(id)?.isVisible() ? [nodes.get(id)!.getClientRect()] : [])))
      : opt.scope === 'region'
        ? opt.region
        : { x: 0, y: 0, width: doc.width, height: doc.height }
    const w = Math.round(region.width * ratio),
      h = Math.round(region.height * ratio)
    if (w <= 0 || h <= 0 || w * h > 64000000 || Math.max(w, h) > 16384)
      throw Error('出力サイズが無効です（最大16384px、6400万画素）')
    // Avoid a one-pixel truncation when a fractional ratio rounds just below an integer.
    const canvas = layer.toCanvas({
      ...region,
      width: (w + 1e-8) / ratio,
      height: (h + 1e-8) / ratio,
      pixelRatio: ratio,
    })
    if (canvas.width !== w || canvas.height !== h)
      throw Error('指定した出力サイズで描画できませんでした')
    if (opt.format === 'JPEG') {
      const ctx = canvas.getContext('2d')!
      ctx.globalCompositeOperation = 'destination-over'
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, w, h)
    }
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(Error('画像を生成できません。出力倍率を下げてください'))),
        opt.format === 'PNG' ? 'image/png' : 'image/jpeg',
        opt.quality,
      ),
    )
  } finally {
    root.unmount()
  }
}
