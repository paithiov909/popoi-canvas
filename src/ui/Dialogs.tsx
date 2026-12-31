import { useState } from 'react'
import { Copy, Download, ImagePlus } from 'lucide-react'
import { createDocument, type Doc, uid } from '../core/model'
import type { Editor, Repeat } from '../core/editor'
import { deserialize, download, exportImage, importImage, serialize, type Output } from '../io'
import { demos } from '../demos'
import { Button, Check, Color, Field, Modal, NumberField, Select, report } from './controls'
import { Dimensions } from './Inspector'
export type Dialog =
  'help' | 'new' | 'json' | 'export' | 'repeat' | 'add' | 'replace' | 'pattern' | 'demos'
export async function placeImage(editor: Editor, mode: Dialog, file: Blob | string) {
  const { src, width, height } = await importImage(file)
  const id = uid()
  if (mode === 'add') {
    const d = editor.getDocument(),
      s = Math.min(1, (d.width * 0.8) / width, (d.height * 0.8) / height)
    editor.insert('Image', { image: id, width: s * width, height: s * height }, src)
  } else
    editor.updateObjects(
      editor.getSelection().map((key) => ({
        id: key,
        attrs:
          mode === 'pattern'
            ? { pattern: id, fillType: 'pattern' }
            : { image: id, cropX: 0, cropY: 0, cropWidth: 0, cropHeight: 0 },
      })),
      { [id]: src },
    )
}
type Props = {
  mode: Dialog
  editor: Editor
  close: () => void
  replace: (d: Doc) => void
  notify: (s: string) => void
}
const labels = {
  help: 'ショートカットと操作方法',
  new: '新規作成',
  json: 'プロジェクト JSON',
  export: '画像を書き出し',
  repeat: '繰り返し配置',
  add: '画像を追加',
  replace: '画像を差し替え',
  pattern: 'パターン画像',
  demos: 'サンプルを開く',
}
export function Dialogs({ mode, editor, close, replace, notify }: Props) {
  const { doc: d, ids } = editor.getState()
  const [draft, setDraft] = useState(() => createDocument())
  const [json, setJson] = useState(() => (mode === 'json' ? serialize(d) : ''))
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [opt, setOpt] = useState<Output>({
    format: 'PNG',
    scale: 1,
    transparent: d.transparent,
    quality: 0.92,
    scope: 'all',
    region: { x: 0, y: 0, width: d.width, height: d.height },
  })
  const [repeat, setRepeat] = useState<Repeat>({
    rows: 1,
    columns: 5,
    angle: 0,
    circular: false,
    rotate: true,
    dx: 120,
    dy: 120,
    scale: 1,
    cx: d.width / 2,
    cy: d.height / 2,
  })
  const r = (key: keyof Repeat, label: string) => (
    <NumberField
      label={label}
      value={Number(repeat[key])}
      onChange={(v) => setRepeat({ ...repeat, [key]: v })}
    />
  )
  async function output(copy: boolean) {
    setBusy(true)
    try {
      const blob = await exportImage(d, ids, copy ? { ...opt, format: 'PNG' } : opt)
      if (copy) await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      else download(blob, d.name + (opt.format === 'PNG' ? '.png' : '.jpg'))
      close()
      notify(copy ? 'PNGをコピーしました' : '画像を書き出しました')
    } finally {
      setBusy(false)
    }
  }
  const image = async (file: File | string) => {
    await placeImage(editor, mode, file)
    close()
  }
  return (
    <Modal title={labels[mode]} close={close}>
      {mode === 'help' ? (
        <>
          <p>数値は Enter またはフォーカス移動で確定します。複数行は Ctrl / ⌘ + Enter で確定します。</p>
          <div className="keys">
            {Object.entries({
              '選択 / 手のひら': 'V / H',
              パン: 'Space + ドラッグ',
              複数選択: 'Shift + クリック',
              範囲選択: '余白からドラッグ',
              '長方形 / テキスト': 'R / T',
              '移動 / 10 px 移動': '矢印 / Shift + 矢印',
              'コピー / 貼り付け': 'Ctrl C / V',
              複製: 'Ctrl D',
              'グループ化 / 解除': 'Ctrl G / Ctrl Shift G',
              '元に戻す / やり直す': 'Ctrl Z / Ctrl Shift Z',
              '開く / 保存': 'Ctrl O / S',
              '全体表示 / 等倍': '0 / 1',
              'プレビュー / 戻る': 'P / Esc',
            }).map(([action, key]) => (
              <div key={action} className="row spread">
                {action}
                <kbd>{key}</kbd>
              </div>
            ))}
          </div>
          <p>Mac では Ctrl の代わりに ⌘ を使えます。選択を解除するとキャンバス設定に戻ります。</p>
        </>
      ) : mode === 'new' ? (
        <>
          <Field
            label="ドキュメント名"
            value={draft.name}
            onChange={(name) => setDraft({ ...draft, name })}
          />
          <Dimensions {...draft} resize={(width, height) => setDraft({ ...draft, width, height })} />
          <Color
            label="背景色"
            value={draft.background}
            onChange={(background) => setDraft({ ...draft, background })}
          />
          <Check
            label="背景を透過"
            checked={draft.transparent}
            onChange={(transparent) => setDraft({ ...draft, transparent })}
          />
          <Button className="primary" label="作成" onClick={() => replace(draft)}>
            作成
          </Button>
        </>
      ) : mode === 'demos' ? (
        <div className="demoList">
          {Object.entries(demos).map(([name, build], i) => (
            <Button key={name} label={name} onClick={() => replace(build())}>
              <span className={'sample s' + i} />
              <div>
                {name}
                <small>
                  {
                    [
                      '風景と文字　1280 × 800',
                      '縦書き　1280 × 720',
                      '幾何学ポスター　1080 × 1080',
                      '画像と文字　1280 × 720',
                    ][i]
                  }
                </small>
              </div>
            </Button>
          ))}
        </div>
      ) : mode === 'json' ? (
        <>
          <textarea
            aria-label="プロジェクト JSON"
            spellCheck={false}
            value={json}
            onChange={(e) => setJson(e.target.value)}
            rows={15}
          />
          <div className="row spread">
            <Button
              label="JSONをコピー"
              className="outline"
              onClick={async () => {
                await navigator.clipboard.writeText(json)
                notify('JSONをコピーしました')
                close()
              }}
            >
              <Copy />
              コピー
            </Button>
            <Button
              label="JSONを読み込み"
              className="primary"
              onClick={() => replace(deserialize(json))}
            >
              読み込み
            </Button>
          </div>
        </>
      ) : mode === 'repeat' ? (
        <>
          <Select
            label="配置方法"
            value={repeat.circular ? 'circle' : 'grid'}
            options={{ grid: 'グリッド・直線', circle: '円周' }}
            onChange={(v) =>
              setRepeat({
                ...repeat,
                rows: 1,
                circular: v === 'circle',
                angle: v === 'circle' ? 360 / repeat.columns : 0,
              })
            }
          />
          <div className="pair">
            {r('columns', repeat.circular ? '個数（元を含む）' : '列数')}
            {!repeat.circular && r('rows', '行数')}
          </div>
          <div className="pair">
            {repeat.circular ? (
              <>
                {r('cx', '中心 X')}
                {r('cy', '中心 Y')}
              </>
            ) : (
              <>
                {r('dx', '水平ピッチ')}
                {r('dy', '垂直ピッチ')}
              </>
            )}
          </div>
          <div className="pair">
            {r('angle', '角度の増分 °')}
            {r('scale', '1段ごとの倍率')}
          </div>
          {repeat.circular && (
            <>
              <button onClick={() => setRepeat({ ...repeat, angle: 360 / repeat.columns })}>
                360° を等分
              </button>
              <Check
                label="向きも回転"
                checked={repeat.rotate}
                onChange={(rotate) => setRepeat({ ...repeat, rotate })}
              />
            </>
          )}
          <Button
            label="配置する"
            className="primary"
            onClick={() => {
              editor.repeat(repeat)
              close()
            }}
          >
            配置する
          </Button>
        </>
      ) : mode === 'export' ? (
        <>
          <div className="pair">
            <Select
              label="形式"
              value={opt.format}
              options={['PNG', 'JPEG']}
              onChange={(v) => setOpt({ ...opt, format: v as Output['format'] })}
            />
            <NumberField
              label="出力倍率"
              value={opt.scale}
              onChange={(scale) => setOpt({ ...opt, scale })}
            />
          </div>
          {opt.format === 'JPEG' ? (
            <NumberField
              label="画質 (0–1)"
              value={opt.quality}
              onChange={(quality) => setOpt({ ...opt, quality: Math.max(0, Math.min(1, quality)) })}
            />
          ) : (
            <Check
              label="背景を透過"
              checked={opt.transparent}
              onChange={(transparent) => setOpt({ ...opt, transparent })}
            />
          )}
          <Select
            label="書き出し範囲"
            value={opt.scope}
            options={{ all: 'キャンバス全体', selection: '選択オブジェクトのみ', region: '指定領域' }}
            onChange={(v) => setOpt({ ...opt, scope: v as Output['scope'] })}
          />
          {opt.scope === 'region' && (
            <div className="pair">
              {(['x', 'y', 'width', 'height'] as const).map((k, i) => (
                <NumberField
                  key={k}
                  label={['X', 'Y', '幅', '高さ'][i]}
                  value={opt.region[k]}
                  onChange={(v) => setOpt({ ...opt, region: { ...opt.region, [k]: v } })}
                />
              ))}
            </div>
          )}
          <p>
            {opt.scope === 'selection'
              ? '選択範囲の描画境界で切り抜き'
              : Math.round((opt.scope === 'region' ? opt.region : d).width * opt.scale) +
                ' × ' +
                Math.round((opt.scope === 'region' ? opt.region : d).height * opt.scale) +
                ' px'}
          </p>
          <div className="row spread">
            <Button label="PNGをコピー" disabled={busy} className="outline" onClick={() => output(true)}>
              <Copy />
              PNGをコピー
            </Button>
            <Button
              label="ダウンロード"
              id="download"
              disabled={busy}
              className="primary"
              onClick={() => output(false)}
            >
              <Download />
              {busy ? '描画中…' : 'ダウンロード'}
            </Button>
          </div>
        </>
      ) : (
        <>
          <input
            type="file"
            id="image-file"
            accept="image/png,image/jpeg,image/webp,image/avif,image/gif"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) image(f).catch(report)
            }}
          />
          <button className="drop" onClick={() => document.getElementById('image-file')?.click()}>
            <ImagePlus />
            ファイルを選択
          </button>
          <input
            aria-label="画像 URL"
            type="url"
            placeholder="https://…"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <Button label="URLから読み込み" className="primary" onClick={() => image(url)}>
            URLから読み込み
          </Button>
        </>
      )}
    </Modal>
  )
}
