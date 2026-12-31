import { z } from 'zod'
import fonts from './fonts.json'
export const types = [
  'Rect',
  'Circle',
  'Ellipse',
  'Line',
  'Arrow',
  'RegularPolygon',
  'Star',
  'Ring',
  'Arc',
  'Wedge',
  'Path',
  'Label',
  'Tag',
  'Text',
  'TextPath',
  'RichText',
  'Image',
  'Group',
  'Layer',
] as const
export type Kind = (typeof types)[number]
export const titles: Record<Kind, string> = {
  Rect: '長方形',
  Circle: '円',
  Ellipse: '楕円',
  Line: '線',
  Arrow: '矢印',
  RegularPolygon: '正多角形',
  Star: '星',
  Ring: 'リング',
  Arc: '円弧',
  Wedge: '扇形',
  Path: 'パス',
  Label: 'ラベル',
  Tag: 'タグ',
  Text: 'テキスト',
  TextPath: 'パス上の文字',
  RichText: 'リッチテキスト',
  Image: '画像',
  Group: 'グループ',
  Layer: 'レイヤー',
}
export const blends = [
  'source-over',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'color-dodge',
  'color-burn',
  'hard-light',
  'soft-light',
  'difference',
  'exclusion',
  'hue',
  'saturation',
  'color',
  'luminosity',
  'source-in',
  'source-out',
  'source-atop',
  'destination-over',
  'destination-in',
  'destination-out',
  'destination-atop',
  'lighter',
  'copy',
  'xor',
] as const
export const effects = {
  Blur: { blurRadius: 8 },
  Brighten: { brightness: 0.2 },
  Brightness: { brightness: 1.2 },
  Contrast: { contrast: 30 },
  Emboss: {
    embossStrength: 0.5,
    embossWhiteLevel: 0.5,
    embossDirection: 'top-left',
    embossBlend: false,
  },
  Enhance: { enhance: 0.5 },
  Grayscale: {},
  HSL: { hue: 90, saturation: 0, luminance: 0 },
  HSV: { hue: 90, saturation: 0, value: 0 },
  Invert: {},
  Kaleidoscope: { kaleidoscopeAngle: 0, kaleidoscopePower: 3 },
  Mask: { threshold: 10 },
  Noise: { noise: 0.1 },
  Pixelate: { pixelSize: 12 },
  Posterize: { levels: 0.15 },
  RGB: { red: 200, green: 90, blue: 60 },
  RGBA: { red: 80, green: 90, blue: 240, alpha: 0.45 },
  Sepia: {},
  Solarize: {},
  Threshold: { threshold: 0.5 },
}
export type Effect = keyof typeof effects
const num = z.number().min(-1e6).max(1e6),
  pos = num.positive(),
  unit = z.number().min(0).max(1)
const color = z
  .string()
  .min(1)
  .refine(
    (v) => typeof CSS === 'undefined' || (CSS.supports('color', v) && !v.includes('var(')),
    '色が無効です',
  )
const bool = z.boolean()
const fx = z
  .object({
    type: z.enum(Object.keys(effects) as Effect[]),
    enabled: bool,
    params: z.record(z.string(), z.union([num, bool, z.string()])),
  })
  .refine(
    ({ type, params }) =>
      Object.entries(params).every(
        ([k, v]) =>
          Object.hasOwn(effects[type], k) &&
          typeof v === typeof (effects[type] as Record<string, unknown>)[k],
      ) &&
      Number(params.pixelSize ?? 1) >= 1 &&
      Number(params.blurRadius ?? 1) >= 0 &&
      Number(params.blurRadius ?? 1) <= 254,
    'フィルターのパラメータが無効です',
  )
const id = z
  .string()
  .regex(/^[a-zA-Z0-9_-]+$/)
  .refine((v) => !Object.hasOwn(Object.prototype, v))
const list = z.array(num)
const attrSchema = z
  .object({
    x: num,
    y: num,
    width: pos.max(32768),
    height: pos.max(32768),
    rotation: num,
    scaleX: num,
    scaleY: num,
    skewX: num,
    skewY: num,
    offsetX: num,
    offsetY: num,
    opacity: unit,
    blend: z.enum(blends),
    fill: color,
    fillType: z.enum(['color', 'linear-gradient', 'radial-gradient', 'pattern', 'none']),
    startX: num,
    startY: num,
    endX: num,
    endY: num,
    startRadius: num.nonnegative(),
    endRadius: pos,
    stops: z.array(z.tuple([unit, color])).min(2),
    pattern: z.string(),
    repeat: z.enum(['repeat', 'repeat-x', 'repeat-y', 'no-repeat']),
    patternX: num,
    patternY: num,
    patternRotation: num,
    patternScaleX: num,
    patternScaleY: num,
    stroke: color,
    strokeWidth: num.nonnegative(),
    lineCap: z.enum(['round', 'square', 'butt']),
    lineJoin: z.enum(['round', 'bevel', 'miter']),
    dash: z.array(num.nonnegative()),
    dashOffset: num,
    shadowColor: color,
    shadowBlur: num.nonnegative(),
    shadowOpacity: unit,
    shadowOffsetX: num,
    shadowOffsetY: num,
    clip: z.enum(['none', 'rect', 'path']),
    clipX: num,
    clipY: num,
    clipWidth: pos,
    clipHeight: pos,
    clipPath: z.string(),
    radius: pos,
    radiusX: pos,
    radiusY: pos,
    cornerRadius: num.nonnegative(),
    innerRadius: num.nonnegative(),
    outerRadius: pos,
    sides: z.int().min(3).max(1000),
    numPoints: z.int().min(2).max(1000),
    angle: num,
    clockwise: bool,
    points: list.min(4).refine((a) => a.length % 2 === 0),
    closed: bool,
    tension: num,
    bezier: bool,
    pointerLength: pos,
    pointerWidth: pos,
    pointerAtBeginning: bool,
    pointerAtEnding: bool,
    pointerDirection: z.enum(['up', 'right', 'down', 'left', 'none']),
    data: z.string(),
    text: z.string(),
    css: z.string(),
    fontFamily: z.enum(fonts.map((f) => f.name)),
    fontSize: pos.max(4000),
    fontWeight: z.int(),
    italic: bool,
    lineHeight: pos,
    letterSpacing: num,
    align: z.enum(['left', 'center', 'right', 'justify']),
    verticalAlign: z.enum(['top', 'middle', 'bottom']),
    padding: num.nonnegative(),
    wrap: z.enum(['word', 'char', 'none']),
    textDecoration: z.enum(['', 'underline', 'line-through', 'underline line-through']),
    textColor: color,
    image: z.string(),
    fit: z.enum(['contain', 'cover', 'stretch']),
    cropX: num.nonnegative(),
    cropY: num.nonnegative(),
    cropWidth: num.nonnegative(),
    cropHeight: num.nonnegative(),
    filters: z.array(fx),
  })
  .partial()
  .strict()
export type Attrs = z.infer<typeof attrSchema>
export const itemSchema = z.object({
  id,
  name: z.string(),
  type: z.enum(types),
  parent: id.nullable(),
  visible: bool.default(true),
  locked: bool.default(false),
  selectable: bool.default(true),
  attrs: attrSchema,
})
export type Item = z.infer<typeof itemSchema>
const size = z.int().min(1).max(16384)
export const docSchema = z.object({
  version: z.literal(1),
  name: z.string(),
  width: size,
  height: size,
  background: color,
  transparent: bool,
  objects: z.array(itemSchema).max(10000),
  assets: z.record(id, z.string().regex(/^data:image\/(png|jpeg|webp|gif|avif);base64,[a-z0-9+/]+=*$/i)),
  guides: z.object({ x: list, y: list }).default({ x: [], y: [] }),
})
export type Doc = z.infer<typeof docSchema>
export const defaults: Required<Attrs> = {
  x: 0,
  y: 0,
  width: 240,
  height: 160,
  rotation: 0,
  scaleX: 1,
  scaleY: 1,
  skewX: 0,
  skewY: 0,
  offsetX: 0,
  offsetY: 0,
  opacity: 1,
  blend: 'source-over',
  fill: '#5367ea',
  fillType: 'color',
  startX: 0,
  startY: 0,
  endX: 240,
  endY: 160,
  startRadius: 0,
  endRadius: 160,
  stops: [
    [0, '#4865ff'],
    [1, '#e787ed'],
  ],
  pattern: '',
  repeat: 'repeat',
  patternX: 0,
  patternY: 0,
  patternRotation: 0,
  patternScaleX: 1,
  patternScaleY: 1,
  stroke: '#192033',
  strokeWidth: 0,
  lineCap: 'round',
  lineJoin: 'round',
  dash: [],
  dashOffset: 0,
  shadowColor: '#111827',
  shadowBlur: 0,
  shadowOpacity: 0,
  shadowOffsetX: 0,
  shadowOffsetY: 0,
  clip: 'none',
  clipX: 0,
  clipY: 0,
  clipWidth: 200,
  clipHeight: 140,
  clipPath: 'M0 0 H240 L120 160 Z',
  radius: 90,
  radiusX: 120,
  radiusY: 80,
  cornerRadius: 0,
  innerRadius: 48,
  outerRadius: 100,
  sides: 6,
  numPoints: 5,
  angle: 100,
  clockwise: false,
  points: [0, 0, 240, 0],
  closed: false,
  tension: 0,
  bezier: false,
  pointerLength: 24,
  pointerWidth: 24,
  pointerAtBeginning: false,
  pointerAtEnding: true,
  pointerDirection: 'down',
  data: 'M0 120 Q120 -90 240 120 T480 120',
  text: 'テキスト',
  css: '',
  fontFamily: 'Noto Sans JP',
  fontSize: 54,
  fontWeight: 400,
  italic: false,
  lineHeight: 1.25,
  letterSpacing: 0,
  align: 'left',
  verticalAlign: 'top',
  padding: 0,
  wrap: 'char',
  textDecoration: '',
  textColor: '#ffffff',
  image: '',
  fit: 'cover',
  cropX: 0,
  cropY: 0,
  cropWidth: 0,
  cropHeight: 0,
  filters: [],
}
export const attributes = (o: Item) => ({ ...defaults, ...o.attrs })
export const container = (o: Item) => o.type === 'Layer' || o.type === 'Group'
export const hasText = (o: Item) => ['Text', 'TextPath', 'Label', 'RichText'].includes(o.type)
export const uid = (): string => crypto.randomUUID()
export function make(
  type: Kind,
  attrs: Attrs = {},
  name = titles[type],
  parent: string | null = null,
): Item {
  const init: Partial<Record<Kind, Attrs>> = {
    Text: { fill: '#172235', width: 380, height: 100 },
    TextPath: { fill: '#172235', fontSize: 40 },
    RichText: {
      fill: '#172235',
      width: 420,
      height: 220,
      text: '<ruby>言葉<rt>ことば</rt></ruby>の彩り',
    },
    Label: { padding: 16, cornerRadius: 8, fontSize: 36 },
    Tag: { cornerRadius: 8 },
    Line: { strokeWidth: 6, fillType: 'none' },
    Arrow: { strokeWidth: 6, fill: '#192033' },
    Path: { strokeWidth: 6, fillType: 'none' },
  }
  return {
    id: uid(),
    type,
    name,
    parent,
    visible: true,
    locked: false,
    selectable: true,
    attrs: { ...init[type], ...attrs },
  }
}
export function createDocument(
  width = 1280,
  height = 720,
  name = '名称未設定',
  background = '#ffffff',
): Doc {
  return {
    version: 1,
    name,
    width,
    height,
    background,
    transparent: false,
    objects: [make('Layer', {}, 'レイヤー 1')],
    assets: {},
    guides: { x: [], y: [] },
  }
}
export function parseDocument(value: unknown): Doc {
  const result = docSchema.safeParse(value)
  if (!result.success) {
    const issue = result.error.issues[0]
    throw Error(issue.path.join('.') + ' · ' + issue.message)
  }
  const d = result.data,
    map = new Map(d.objects.map((o) => [o.id, o]))
  if (d.width * d.height > 40000000) throw Error('キャンバスは4000万画素以下にしてください')
  if (map.size !== d.objects.length) throw Error('IDが重複しています')
  for (const o of d.objects) {
    if ((o.type === 'Layer') !== (o.parent === null)) throw Error('最上位にはレイヤーを配置してください')
    let p = o.parent,
      depth = 0
    while (p) {
      const node = map.get(p)
      if (!node || !container(node) || ++depth > 64) throw Error('親子関係が無効です')
      p = node.parent
    }
    const a = attributes(o)
    if (
      (o.type === 'Image' && !a.image) ||
      [a.image, a.pattern].some((k) => k && !Object.hasOwn(d.assets, k))
    )
      throw Error('画像素材が見つかりません')
    if (!fonts.find((f) => f.name === a.fontFamily)?.weights.includes(a.fontWeight) && hasText(o))
      throw Error('このウェイトは利用できません')
    if (Math.abs(a.scaleX * a.scaleY * (1 - a.skewX * a.skewY)) < 1e-10)
      throw Error('変換行列が無効です')
    if (a.bezier && (a.points.length - 2) % 6 !== 0)
      throw Error('ベジェ曲線には始点と制御点2組・終点が必要です')
    if (typeof Path2D !== 'undefined') {
      if (o.type === 'Path' || o.type === 'TextPath') new Path2D(a.data)
      if (a.clip === 'path') new Path2D(a.clipPath)
    }
  }
  return d
}
export const presets: Record<string, number[]> = {
  'Full HD': [1920, 1080],
  HD: [1280, 720],
  '4K': [3840, 2160],
  '4:3': [1440, 1080],
  VGA: [640, 480],
  正方形: [1080, 1080],
  縦型: [1080, 1920],
}
