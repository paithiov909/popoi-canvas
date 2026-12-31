import { useMemo, useState } from 'react'
import {
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignHorizontalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  ArrowDown,
  ArrowUp,
  Copy,
  Crosshair,
  FlipHorizontal2,
  FlipVertical2,
  Grid3X3,
  Magnet,
  Maximize,
  Plus,
  Scan,
  Trash2,
  Link,
  Unlink,
  Settings2,
} from 'lucide-react'
import {
  attributes,
  blends,
  container,
  effects,
  hasText,
  presets,
  titles,
  type Attrs,
  type Effect,
  type Item,
} from '../core/model'
import type { Editor } from '../core/editor'
import { branch, find, locked } from '../core/queries'
import type { Nodes } from '../render/Artwork'
import { bounds, measureObjects } from '../render/measure'
import { family, fontStatus, listFonts, nativeHTML } from '../render/resources'
import { Button, Check, Color, Field, NumberField, Section, Select } from './controls'
import type { View, ViewChange } from './view'
type Props = {
  editor: Editor
  view: View
  change: ViewChange
  nodes: Nodes
  ready: boolean
  image: (mode: 'pattern' | 'replace') => void
  repeat: () => void
  notify: (s: string) => void
}
export function Dimensions({
  width,
  height,
  resize,
}: {
  width: number
  height: number
  resize: (w: number, h: number) => void
}) {
  const preset =
    Object.keys(presets).find((k) => presets[k][0] === width && presets[k][1] === height) ?? ''
  return (
    <>
      <Select
        label="サイズプリセット"
        hide
        value={preset}
        options={{
          '': 'カスタム',
          ...Object.fromEntries(
            Object.entries(presets).map(([k, [w, h]]) => [k, k + '　' + w + ' × ' + h]),
          ),
        }}
        onChange={(key) => {
          if (key) resize(presets[key][0], presets[key][1])
        }}
      />
      <div className="pair">
        <NumberField inline label="幅" value={width} onChange={(w) => resize(w, height)} />
        <NumberField inline label="高さ" value={height} onChange={(h) => resize(width, h)} />
      </div>
    </>
  )
}
function DocumentPanel({ editor, view, change }: Props) {
  const d = editor.getDocument()
  const [scale, setScale] = useState(false)
  return (
    <>
      <Section title="キャンバス" open action={<small>px</small>}>
        <Dimensions
          {...d}
          resize={(width, height) => {
            editor.configure({ width, height }, scale)
            change({ zoom: 0, pan: { x: 0, y: 0 } })
          }}
        />
        <Check label="オブジェクトも拡縮" checked={scale} onChange={setScale} />
      </Section>
      <Section title="背景" open>
        <Color
          label="背景色"
          value={d.background}
          onChange={(background) => editor.configure({ background })}
        />
        <Check
          label="背景を透過"
          checked={d.transparent}
          onChange={(transparent) => editor.configure({ transparent })}
        />
      </Section>
      <Section title="表示設定" open>
        <Check
          icon={<Grid3X3 />}
          label="グリッド"
          checked={view.grid}
          onChange={(grid) => change({ grid })}
        />
        <Check
          icon={<Magnet />}
          label="スナップ"
          checked={view.snap}
          onChange={(snap) => change({ snap })}
        />
        {(view.grid || view.snap) && (
          <NumberField
            inline
            label="グリッド間隔"
            value={view.step}
            onChange={(step) => change({ step: Math.max(1, step) })}
          />
        )}
        <Check
          icon={<Crosshair />}
          label="中心線"
          checked={view.center}
          onChange={(center) => change({ center })}
        />
        <Check
          icon={<Scan />}
          label="セーフエリア"
          checked={view.safe}
          onChange={(safe) => change({ safe })}
        />
        {view.safe && (
          <NumberField
            inline
            label="余白 %"
            value={view.margin}
            onChange={(margin) => change({ margin: Math.max(0, Math.min(49, margin)) })}
          />
        )}
      </Section>
      <Section title="ガイドライン">
        <Check label="ガイドを表示" checked={view.guides} onChange={(guides) => change({ guides })} />
        <p>座標をカンマで区切って入力します。</p>
        {(['x', 'y'] as const).map((k) => (
          <Field
            key={k}
            label={k === 'x' ? '垂直ガイド X' : '水平ガイド Y'}
            value={d.guides[k].join(', ')}
            onChange={(v) => editor.configure({ guides: { ...d.guides, [k]: numbers(v) } })}
          />
        ))}
      </Section>
    </>
  )
}
const numbers = (v: string) =>
  v.trim()
    ? v
        .trim()
        .split(/[,\s]+/)
        .map(Number)
    : []
function Filters({ o, editor }: { o: Item; editor: Editor }) {
  const list = attributes(o).filters
  const set = (filters: typeof list) => editor.patch({ filters })
  return (
    <Section title={'フィルター' + (list.length ? ' (' + list.length + ')' : '')}>
      <Select
        label="フィルターを追加"
        hide
        value=""
        options={['', ...Object.keys(effects)].reduce(
          (a, k) => ({ ...a, [k]: k || '＋ フィルターを追加' }),
          {},
        )}
        onChange={(v) => {
          if (v) {
            const type = v as Effect
            set([...list, { type, enabled: true, params: effects[type] }])
          }
        }}
      />
      {list.map((f, i) => {
        const update = (patch: Partial<typeof f>) =>
          set(list.map((v, j) => (i === j ? { ...v, ...patch } : v)))
        const move = (offset: number) => {
          const next = [...list]
          next.splice(i, 1)
          next.splice(i + offset, 0, f)
          set(next)
        }
        return (
          <div className="effect" key={i + f.type}>
            <div className="row">
              <Check label={f.type} checked={f.enabled} onChange={(enabled) => update({ enabled })} />
              <Button label={f.type + 'を上へ'} disabled={!i} onClick={() => move(-1)}>
                <ArrowUp />
              </Button>
              <Button label={f.type + 'を下へ'} disabled={i === list.length - 1} onClick={() => move(1)}>
                <ArrowDown />
              </Button>
              <Button label={f.type + 'を解除'} onClick={() => set(list.filter((_, j) => j !== i))}>
                <Trash2 />
              </Button>
            </div>
            {Object.entries({ ...effects[f.type], ...f.params }).map(([k, v]) => {
              const props = { label: k, key: k },
                change = (val: number | string | boolean) =>
                  update({ params: { ...f.params, [k]: val } })
              return typeof v === 'boolean' ? (
                <Check key={k} label={k} checked={v} onChange={change} />
              ) : typeof v === 'number' ? (
                <NumberField key={k} label={props.label} inline value={v} onChange={change} />
              ) : (
                <Select
                  key={k}
                  label={k}
                  value={v}
                  options={[
                    'top-left',
                    'top',
                    'top-right',
                    'right',
                    'bottom-right',
                    'bottom',
                    'bottom-left',
                    'left',
                  ]}
                  onChange={change}
                />
              )
            })}
          </div>
        )
      })}
    </Section>
  )
}
function FontPicker({ o, editor }: { o: Item; editor: Editor }) {
  const a = attributes(o),
    [query, setQuery] = useState(''),
    [category, setCategory] = useState(''),
    [sample, setSample] = useState('花鳥風月 Aa')
  const fonts = listFonts(),
    font = fonts.find((f) => f.name === a.fontFamily)!
  const matches = fonts.filter(
    (f) => (!category || category === f.category) && f.name.toLowerCase().includes(query.toLowerCase()),
  )
  return (
    <>
      <div className="pair">
        <input
          placeholder="書体を検索"
          aria-label="書体を検索"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Select
          label="書体分類"
          hide
          value={category}
          options={{ '': 'すべて', ...Object.fromEntries(fonts.map((f) => [f.category, f.category])) }}
          onChange={setCategory}
        />
      </div>
      <Select
        label="フォント"
        hide
        value={a.fontFamily}
        options={[...new Set([font, ...matches])].map((f) => f.name)}
        onChange={(fontFamily) => {
          const weights = fonts.find((f) => f.name === fontFamily)!.weights
          editor.patch({ fontFamily, fontWeight: weights.includes(a.fontWeight) ? a.fontWeight : 400 })
        }}
      />
      <div className="pair">
        <Select
          label="ウェイト"
          value={String(a.fontWeight)}
          options={font.weights.map(String)}
          onChange={(v) => editor.patch({ fontWeight: Number(v) })}
        />
        <NumberField
          label="サイズ"
          value={a.fontSize}
          onChange={(fontSize) => editor.patch({ fontSize })}
        />
      </div>
      <input
        aria-label="書体サンプル"
        value={sample}
        onChange={(e) => setSample(e.target.value)}
        style={{ fontFamily: family(font.name), fontWeight: a.fontWeight, fontSize: 20 }}
      />
      <small>
        {fontStatus(a.fontFamily, a.fontWeight)} ・ {font.category}
      </small>
    </>
  )
}
function Alignment({ editor, nodes, repeat }: Props) {
  const [base, setBase] = useState(editor.getSelection().length === 1 ? 'canvas' : 'selection'),
    [gap, setGap] = useState(20)
  return (
    <Section title="整列・配置" open={editor.getSelection().length > 1}>
      <Select
        label="整列基準"
        hide
        value={base}
        options={{ canvas: 'キャンバス基準', selection: '選択範囲基準' }}
        onChange={setBase}
      />
      <div className="row spread">
        {[
          AlignHorizontalJustifyStart,
          AlignHorizontalJustifyCenter,
          AlignHorizontalJustifyEnd,
          AlignVerticalJustifyStart,
          AlignVerticalJustifyCenter,
          AlignVerticalJustifyEnd,
        ].map((Icon, i) => (
          <Button
            key={i}
            label={['左揃え', '水平中央', '右揃え', '上揃え', '垂直中央', '下揃え'][i]}
            onClick={() =>
              editor.align(bounds(nodes), i < 3 ? 'x' : 'y', (i % 3) / 2, base === 'canvas')
            }
          >
            <Icon />
          </Button>
        ))}
      </div>
      {editor.getSelection().length > 1 && (
        <>
          <div className="pair">
            {(['x', 'y'] as const).map((k) => (
              <button
                key={k}
                onClick={() => editor.align(bounds(nodes), k, 'distribute', base === 'canvas')}
              >
                {k === 'x' ? '水平' : '垂直'}に均等
              </button>
            ))}
          </div>
          <NumberField label="間隔 px" inline value={gap} onChange={setGap} />
          <div className="pair">
            {(['x', 'y'] as const).map((k) => (
              <button
                key={k}
                onClick={() => editor.align(bounds(nodes), k, 'gap', base === 'canvas', gap)}
              >
                {k === 'x' ? '横' : '縦'}間隔を適用
              </button>
            ))}
          </div>
        </>
      )}
      <button className="outline wide" onClick={repeat}>
        <Grid3X3 /> 繰り返し配置
      </button>
    </Section>
  )
}
const labels: Partial<Record<keyof Attrs, string>> = {
  x: 'X',
  y: 'Y',
  width: '幅',
  height: '高さ',
  rotation: '回転 °',
  scaleX: '拡縮 X',
  scaleY: '拡縮 Y',
  skewX: '傾斜 X',
  skewY: '傾斜 Y',
  offsetX: '基準 X',
  offsetY: '基準 Y',
  radius: '半径',
  radiusX: '半径 X',
  radiusY: '半径 Y',
  innerRadius: '内半径',
  outerRadius: '外半径',
  numPoints: '頂点数',
  sides: '辺数',
  angle: '中心角',
  cornerRadius: '角丸',
  tension: '曲率',
  pointerWidth: '矢先幅',
  pointerLength: '矢先長',
  opacity: '不透明度',
  strokeWidth: '線幅',
  dashOffset: '破線位置',
  lineHeight: '行間',
  letterSpacing: '字間',
  padding: '余白',
  shadowBlur: 'ぼかし',
  shadowOffsetX: '影 X',
  shadowOffsetY: '影 Y',
  shadowOpacity: '影の濃さ',
  startX: '始点 X',
  startY: '始点 Y',
  endX: '終点 X',
  endY: '終点 Y',
  startRadius: '開始半径',
  endRadius: '終了半径',
  patternX: '移動 X',
  patternY: '移動 Y',
  patternRotation: '回転 °',
  patternScaleX: '倍率 X',
  patternScaleY: '倍率 Y',
  clipX: '開始 X',
  clipY: '開始 Y',
  clipWidth: 'クリップ幅',
  clipHeight: 'クリップ高',
  cropX: '切抜 X',
  cropY: '切抜 Y',
  cropWidth: '切抜幅',
  cropHeight: '切抜高',
}
function ObjectPanel(props: Props & { o: Item }) {
  const { o, editor, nodes, image } = props,
    { doc: d, ids } = editor.getState()
  const [ratio, setRatio] = useState(o.type === 'Image')
  const [shift, setShift] = useState({ x: 0, y: 0 })
  const a = attributes(o),
    type = o.type,
    single = ids.length === 1
  const patch = (attrs: Attrs) => editor.patch(attrs)
  function field(k: keyof Attrs) {
    const label = labels[k] ?? k
    return (
      <NumberField
        inline
        key={k}
        label={label}
        value={a[k] as number}
        onChange={(v) => {
          const attrs: Attrs = { [k]: v }
          if (ratio && k === 'width') attrs.height = (v * a.height) / a.width
          if (ratio && k === 'height') attrs.width = (v * a.width) / a.height
          patch(attrs)
        }}
      />
    )
  }
  const pair = (...keys: (keyof Attrs)[]) => <div className="pair">{keys.map(field)}</div>
  const select = (
    k: keyof Attrs,
    label: string,
    options: readonly string[] | Record<string, string>,
  ) => (
    <Select
      label={label}
      value={String(a[k])}
      options={options}
      onChange={(v) =>
        k === 'fillType' ? editor.setFillType(v as typeof a.fillType) : patch({ [k]: v })
      }
    />
  )
  const check = (k: keyof Attrs, label: string) => (
    <Check label={label} checked={!!a[k]} onChange={(v) => patch({ [k]: v })} />
  )
  const color = (k: keyof Attrs, label: string) => (
    <Color label={label} value={String(a[k])} onChange={(v) => patch({ [k]: v })} />
  )
  const text = (k: keyof Attrs, label: string) => (
    <Field label={label} value={String(a[k])} multi onChange={(v) => patch({ [k]: v })} />
  )
  const line = ['Arrow', 'Line'].includes(type),
    tag = ['Tag', 'Label'].includes(type),
    rich = type === 'RichText',
    img = type === 'Image',
    shape = !container(o) && !img && !rich
  const box = ['Text', 'Rect', 'Tag', 'RichText', 'Image'].includes(type)
  const local =
    single && props.ready
      ? nodes.get(o.id)?.getClientRect({ skipTransform: true, skipStroke: true, skipShadow: true })
      : undefined
  const selection = new Set(branch(d, ids)),
    dest = d.objects.filter((p) => container(p) && !selection.has(p))
  return (
    <>
      <div className="identity">
        {single ? (
          <>
            <small>
              {titles[type]}　/　{type}
            </small>
            <Field
              hide
              label="オブジェクト名"
              value={o.name}
              onChange={(name) => editor.updateObjects([{ id: o.id, name }])}
            />
          </>
        ) : (
          <b>{ids.length} 件を選択中</b>
        )}
        <Check
          label="ロック"
          checked={o.locked}
          onChange={(v) => editor.updateObjects(ids.map((id) => ({ id, locked: v })))}
        />
        {single && (
          <Check
            label="キャンバスで選択可能"
            checked={o.selectable}
            onChange={(selectable) => editor.updateObjects([{ id: o.id, selectable }])}
          />
        )}
      </div>
      <fieldset disabled={locked(d, o)}>
        {hasText(o) && (
          <Section title={rich ? 'リッチテキスト' : '文字'} open>
            {text('text', rich ? 'HTML' : '文字列')}
            {rich && (
              <>
                <div className="pair">
                  <button onClick={() => patch({ css: a.css + ';writing-mode:vertical-rl' })}>
                    縦書き
                  </button>
                  <button onClick={() => patch({ css: a.css + ';writing-mode:horizontal-tb' })}>
                    横書き
                  </button>
                </div>
                {text('css', 'CSS')}
                <small>
                  {nativeHTML() ? 'HTML-in-Canvas 対応' : 'SVG 代替描画'} ・ 許可したタグと装飾のみ
                </small>
              </>
            )}
            <FontPicker o={o} editor={editor} />
            {pair('lineHeight', 'letterSpacing')}
            {pair('padding')}
            {check('italic', '斜体')}
            <div className="pair">
              {select('align', '横揃え', ['left', 'center', 'right', 'justify'])}
              {select('verticalAlign', '縦揃え', ['top', 'middle', 'bottom'])}
            </div>
            <div className="pair">
              {select('wrap', '折り返し', ['word', 'char', 'none'])}
              {select('textDecoration', '装飾', {
                '': 'なし',
                underline: '下線',
                'line-through': '取消線',
                'underline line-through': '両方',
              })}
            </div>
            {type === 'Label' && color('textColor', '文字色')}
            {rich && color('fill', '文字色')}
          </Section>
        )}
        {(line || tag || type === 'Path' || type === 'TextPath') && (
          <Section title="形状" open>
            {line && (
              <>
                <Field
                  multi
                  label="頂点座標 x, y, …"
                  value={a.points.join(', ')}
                  onChange={(v) => patch({ points: numbers(v) })}
                />
                {field('tension')}
                {check('closed', '閉じる')}
                <Check
                  label="ベジェ曲線"
                  checked={a.bezier}
                  onChange={(bezier) => {
                    if (bezier && (a.points.length - 2) % 6) {
                      const [x, y] = a.points,
                        ex = a.points.at(-2)!,
                        ey = a.points.at(-1)!
                      patch({
                        bezier,
                        tension: 0,
                        points: [
                          x,
                          y,
                          x + (ex - x) / 3,
                          y - 90,
                          x + (2 * (ex - x)) / 3,
                          ey + 90,
                          ex,
                          ey,
                        ],
                      })
                    } else patch({ bezier, tension: 0 })
                  }}
                />
                {a.bezier && <small>始点に続けて、制御点2点と終点を入力します。</small>}
              </>
            )}
            {type === 'Arrow' && (
              <>
                {check('pointerAtBeginning', '始点に矢印')}
                {check('pointerAtEnding', '終点に矢印')}
              </>
            )}
            {tag && select('pointerDirection', '方向', ['none', 'left', 'right', 'up', 'down'])}
            {(tag || type === 'Arrow') && pair('pointerWidth', 'pointerLength')}
            {!line && !tag && text('data', 'SVGパス d')}
          </Section>
        )}
        <Section title="位置とサイズ" open>
          {!single && (
            <>
              <div className="pair">
                <NumberField
                  inline
                  label="移動 X"
                  value={shift.x}
                  onChange={(x) => setShift({ ...shift, x })}
                />
                <NumberField
                  inline
                  label="移動 Y"
                  value={shift.y}
                  onChange={(y) => setShift({ ...shift, y })}
                />
              </div>
              <Button className="wide outline" label="まとめて移動" onClick={() => editor.move(shift)}>
                まとめて移動
              </Button>
              <small>以下は先頭の値です。編集した項目を一括適用します。</small>
            </>
          )}
          {pair('x', 'y')}
          {!box && local && local.width > 0 && local.height > 0 && (
            <div className="pair">
              {(['width', 'height'] as const).map((side, index) => {
                const key = index ? 'scaleY' : 'scaleX'
                return (
                  <NumberField
                    key={side}
                    inline
                    label={index ? '実高' : '実幅'}
                    value={Math.abs(a[key]) * local[side]}
                    onChange={(v) => patch({ [key]: (Math.sign(a[key]) * v) / local[side] })}
                  />
                )
              })}
            </div>
          )}
          {box && (
            <>
              {pair('width', 'height')}
              <Check
                label="縦横比を固定"
                icon={ratio ? <Link /> : <Unlink />}
                checked={ratio}
                onChange={setRatio}
              />
            </>
          )}
          {['Circle', 'RegularPolygon', 'Wedge'].includes(type) && field('radius')}
          {['Rect', 'Image', 'Tag', 'Label'].includes(type) && field('cornerRadius')}
          {type === 'Ellipse' && pair('radiusX', 'radiusY')}
          {['Ring', 'Arc', 'Star'].includes(type) && pair('innerRadius', 'outerRadius')}
          {type === 'Star' && field('numPoints')}
          {type === 'RegularPolygon' && field('sides')}
          {['Arc', 'Wedge'].includes(type) && (
            <>
              {field('angle')}
              {check('clockwise', '時計回り')}
            </>
          )}
          <div className="row">
            {field('rotation')}
            <Button label="水平反転" onClick={() => patch({ scaleX: -a.scaleX })}>
              <FlipHorizontal2 />
            </Button>
            <Button label="垂直反転" onClick={() => patch({ scaleY: -a.scaleY })}>
              <FlipVertical2 />
            </Button>
          </div>
        </Section>
        {img && (
          <Section title="画像" open>
            <button className="wide outline" onClick={() => image('replace')}>
              画像を差し替え
            </button>
            {select('fit', '配置', ['cover', 'contain', 'stretch'])}
            {pair('cropX', 'cropY', 'cropWidth', 'cropHeight')}
            <small>切抜幅・高さが 0 の場合は画像端まで</small>
          </Section>
        )}
        <Section title="変形">
          {pair('scaleX', 'scaleY', 'skewX', 'skewY', 'offsetX', 'offsetY')}
          {single && (
            <Select
              label="基準点を変更"
              value=""
              options={['', '左上', '上', '右上', '左', '中央', '右', '左下', '下', '右下'].reduce(
                (acc, v, i) => ({ ...acc, [i ? String(i - 1) : '']: v || '選択…' }),
                {},
              )}
              onChange={(v) => {
                if (!v) return
                const b = nodes
                  .get(o.id)!
                  .getClientRect({ skipTransform: true, skipShadow: true, skipStroke: true })
                editor.pivot(o.id, {
                  x: b.x + ((Number(v) % 3) * b.width) / 2,
                  y: b.y + (Math.floor(Number(v) / 3) * b.height) / 2,
                })
              }}
            />
          )}
        </Section>
        <Alignment {...props} />
        <Section title="外観" open>
          {field('opacity')}
          {select('blend', 'ブレンドモード', blends)}
          <small>
            不透明度は 0〜1。全レイヤーで合成。フィルター付きグループ内は独立して合成します。
          </small>
        </Section>
        {shape && (
          <Section title="塗り" open>
            {select('fillType', '種類', {
              color: '単色',
              'linear-gradient': '線形グラデーション',
              'radial-gradient': '放射状グラデーション',
              pattern: '画像パターン',
              none: 'なし',
            })}
            {a.fillType === 'color' && color('fill', '塗り色')}
            {a.fillType.endsWith('gradient') && (
              <>
                {pair('startX', 'startY', 'endX', 'endY')}
                {a.fillType === 'radial-gradient' && pair('startRadius', 'endRadius')}
                {a.stops.map(([p, c], i) => {
                  const update = (position: number, value: string) =>
                    patch({ stops: a.stops.map((v, j) => (i === j ? [position, value] : v)) })
                  return (
                    <div key={i} className="stop">
                      <NumberField
                        label={'位置 ' + (i + 1)}
                        hide
                        value={p}
                        onChange={(n) => update(n, c)}
                      />
                      <Color label={'色 ' + (i + 1)} value={c} onChange={(v) => update(p, v)} />
                      <Button
                        label={'色 ' + (i + 1) + ' を削除'}
                        disabled={a.stops.length < 3}
                        onClick={() => patch({ stops: a.stops.filter((_, j) => j !== i) })}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  )
                })}
                <button onClick={() => patch({ stops: [...a.stops, [0.5, '#ffffff']] })}>
                  <Plus />
                  色を追加
                </button>
              </>
            )}
            {a.fillType === 'pattern' && (
              <>
                <button className="outline wide" onClick={() => image('pattern')}>
                  パターン画像を選ぶ
                </button>
                {select('repeat', '繰り返し', ['repeat', 'repeat-x', 'repeat-y', 'no-repeat'])}
                {pair('patternX', 'patternY', 'patternScaleX', 'patternScaleY')}
                {field('patternRotation')}
              </>
            )}
          </Section>
        )}
        {!container(o) && (
          <>
            <Section title="線">
              {color('stroke', '線の色')}
              {field('strokeWidth')}
              <div className="pair">
                {select('lineCap', '線端', ['round', 'butt', 'square'])}
                {select('lineJoin', '接合', ['round', 'bevel', 'miter'])}
              </div>
              <Field
                label="破線（カンマ区切り）"
                value={a.dash.join(', ')}
                onChange={(v) => patch({ dash: numbers(v) })}
              />
              {field('dashOffset')}
            </Section>
            <Section title="シャドウ">
              <small>影の濃さを 0 より大きくすると有効になります。</small>
              {color('shadowColor', '影の色')}
              {pair('shadowOpacity', 'shadowBlur', 'shadowOffsetX', 'shadowOffsetY')}
            </Section>
          </>
        )}
        <Section title="クリッピング">
          {select('clip', '領域', { none: 'なし', rect: '矩形', path: 'SVGパス' })}
          {a.clip === 'rect' && pair('clipX', 'clipY', 'clipWidth', 'clipHeight')}
          {a.clip === 'path' && text('clipPath', 'クリップパス d')}
        </Section>
        <Filters o={o} editor={editor} />
        {type !== 'Layer' && (
          <Section title="所属先" open>
            <Select
              label="レイヤー・グループへ移動"
              value={o.parent ?? ''}
              options={Object.fromEntries(dest.map((p) => [p.id, p.name + ' · ' + p.id.slice(0, 4)]))}
              onChange={(id) => editor.reparent(id)}
            />
          </Section>
        )}
      </fieldset>
    </>
  )
}
export function Inspector(props: Props) {
  const { editor, nodes, ready, notify } = props,
    { doc: d, ids } = editor.getState(),
    o = find(d, ids[0])
  const [info, setInfo] = useState(false)
  const data = useMemo(
    () => (info && ready ? measureObjects(d, ids.length ? ids : d.objects.map((o) => o.id), nodes) : []),
    [info, ready, d, ids, nodes],
  )
  const json = useMemo(
    () => JSON.stringify(data, (_, v) => (typeof v === 'number' ? Number(v.toFixed(5)) : v), 2),
    [data],
  )
  return (
    <aside className="right">
      <nav className="tabs">
        <button aria-pressed={!info} onClick={() => setInfo(false)}>
          <Settings2 />
          プロパティ
        </button>
        <button aria-pressed={info} onClick={() => setInfo(true)}>
          <Maximize />
          計測・情報
        </button>
      </nav>
      <div className="scroll" key={String(info) + o?.id}>
        {info ? (
          <div className="metrics">
            <Button
              label="計測JSONをコピー"
              className="outline wide"
              onClick={async () => {
                await navigator.clipboard.writeText(json)
                notify('計測結果をコピーしました')
              }}
            >
              <Copy /> JSONをコピー
            </Button>
            <p>
              {ids.length ? '選択中' : '全体'} · {data.length} 件
            </p>
            <small>bounds は変形後、paint は線と影を含む範囲。クリップ前の概算です。</small>
            <pre id="measurements">{ready ? json : '計測中…'}</pre>
          </div>
        ) : o ? (
          <ObjectPanel {...props} o={o} />
        ) : (
          <DocumentPanel {...props} />
        )}
      </div>
    </aside>
  )
}
