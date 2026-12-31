import { createDocument, make, uid, type Attrs, type Doc, type Kind } from './core/model'
import { Editor } from './core/editor'

function random(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
function canvasImage(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  draw(el.getContext('2d')!)
  return el.toDataURL()
}
function addTo(d: Doc) {
  return (type: Kind, name: string, attrs: Attrs, parent: string | null = d.objects[0].id) => {
    const o = make(type, attrs, name, parent)
    d.objects.push(o)
    return o.id
  }
}
const serif = 'Noto Serif JP'
const latin = {
  fontFamily: 'Inter',
  height: 44,
  fontWeight: 600,
  lineHeight: 1,
  letterSpacing: 4,
} as const
export function mountain() {
  const d = createDocument(1280, 800, '山の記憶', '#f8f2df')
  d.objects[0].name = '風景'
  const rand = random(72),
    add = addTo(d)
  const navy = '#102f50',
    red = '#ed4b2c',
    paper = '#faf4df'
  add('Circle', '太陽', { x: 388, y: 243, radius: 162, fill: red })
  const clouds = add('Group', '霞', {})
  for (const [x, y, w, h] of [
    [6, 199, 308, 8],
    [152, 214, 200, 4],
    [215, 228, 63, 3],
    [473, 152, 170, 6],
    [495, 165, 262, 3],
    [23, 184, 146, 3],
    [792, 298, 170, 4],
    [685, 311, 207, 6],
  ]) {
    add('Rect', '雲', { x, y, width: w, height: h, fill: paper, cornerRadius: h }, clouds)
  }
  const birds = add('Group', '渡り鳥', {})
  for (const [x, y, s] of [
    [692, 163, 1],
    [764, 133, 0.65],
    [805, 178, 0.48],
    [736, 208, 0.37],
    [623, 199, 0.48],
  ]) {
    add(
      'Path',
      '鳥',
      {
        x,
        y,
        scaleX: s,
        scaleY: s,
        rotation: -12,
        strokeWidth: 0,
        fillType: 'color',
        fill: navy,
        data: 'M0 0 Q16 -4 28 10 Q38 -1 58 0 Q40 2 29 17 L26 16 Q15 3 0 0Z',
      },
      birds,
    )
  }
  const fuji = add('Group', '富士山', {})
  const top =
    'M-28 466 Q160 432 302 366 L394 316 L451 273 L476 246 L493 244 L506 247 L516 243 L545 247 L558 244 L574 256 L588 274 L637 314 L696 348 Q819 420 1050 455'
  const path = (name: string, data: string, fill: string, parent = fuji) =>
    add('Path', name, { data, fill, fillType: 'color', strokeWidth: 0 }, parent)
  path('山肌', top + ' L1050 570 H-28Z', '#3978b7')
  path(
    '陰影',
    'M553 249 L574 256 L588 274 L637 314 L696 348 Q819 420 1050 455 V533 H100 L370 393 L480 312 L453 350 L534 274 L494 338Z',
    '#21559a',
  )
  path(
    '雪',
    top +
      ' L825 413 L759 392 L718 370 L689 365 L634 334 L658 355 L605 325 L623 346 L572 307 L609 361 L565 329 L544 294 L546 322 L527 303 L501 359 L508 321 L472 359 L492 310 L411 381 L458 323 L405 357 L434 325 L376 367 L331 383 L364 360 L230 411 L259 395 L71 451 Z',
    '#fff9e6',
  )
  for (let j = 0; j < 80; j++) {
    const x = 385 + rand() * 256,
      y = 273 + Math.abs(x - 527) * 0.56 + rand() * 42,
      l = rand() * 66,
      dx = (x - 534) * 0.019 * l
    path(
      '稜線',
      'M' + x + ' ' + y + 'l' + dx + ' ' + l + ' ' + (-dx + rand() * 6) + ' ' + -l * 0.93 + 'Z',
      rand() > 0.6 ? '#8bb6ce' : '#3266a1',
    )
  }
  function ridge(name: string, ys: number[], color: string, rough: number, trees: number) {
    let data = 'M-3 804 '
    for (let x = -2; x <= 1282; x += 2) {
      const i = Math.max(0, Math.min(ys.length - 1.001, (x / 1280) * (ys.length - 1))),
        j = Math.floor(i)
      const y =
        ys[j] +
        (ys[j + 1] - ys[j]) * (i - j) +
        rough * (Math.sin(x / 16) * 0.4 + Math.cos(x / 47) + rand())
      data += 'L' + x + ' ' + Math.round(y)
      if (trees && rand() > 0.42) {
        const h = (0.1 + rand() ** 3) * trees
        data += 'l2 -' + Math.round(h) + ' 2 ' + Math.round(h)
      }
    }
    path(name, data + 'V804Z', color, d.objects[0].id)
  }
  ridge('遠山', [392, 436, 485, 490, 505, 458, 430, 419, 373], '#709ec2', 6, 0)
  ridge('山並み', [412, 457, 484, 513, 493, 507, 476, 434, 425, 383, 406], '#306ca2', 5, 6)
  add('Rect', '湖面', {
    x: 0,
    y: 507,
    width: 1280,
    height: 293,
    fillType: 'linear-gradient',
    startY: 0,
    endX: 0,
    endY: 245,
    stops: [
      [0, '#d8dfcb'],
      [0.26, '#88bed0'],
      [1, '#4288b4'],
    ],
  })
  const lights = add('Group', 'さざ波', {})
  for (let i = 0; i < 80; i++) {
    const x = rand() * 1280,
      y = 510 + rand() * 144
    add(
      'Rect',
      '光',
      {
        x,
        y,
        width: rand() * 205 + 2,
        height: rand() * 2 + 0.4,
        fill: rand() > 0.55 ? paper : '#23589c',
        opacity: 0.64,
      },
      lights,
    )
  }
  ridge('湖畔', [453, 498, 524, 557, 568, 590, 558, 550, 534, 513, 492, 439, 427], '#1e5989', 4, 12)
  // Leave a tapering channel between the two shores.
  path(
    '水面',
    'M314 547 H875 L677 570 H945 L740 588 H643 L807 607 H537 L597 590 L425 577 H606Z',
    '#a3cad1',
    d.objects[0].id,
  )
  ridge('青い森', [463, 510, 559, 582, 599, 625, 615, 573, 554, 523, 510, 481], '#163f6c', 5, 23)
  ridge('手前の森', [512, 553, 613, 635, 659, 685, 654, 617, 604, 540, 532], '#0b2846', 6, 33)
  const trees = add('Group', '松林', {})
  for (const [x, y, h] of [
    [28, 624, 208],
    [88, 624, 143],
    [132, 657, 180],
    [170, 670, 126],
    [215, 677, 83],
    [1215, 648, 182],
    [1265, 652, 247],
    [1136, 664, 134],
    [1084, 661, 94],
    [1007, 677, 77],
  ]) {
    let data = 'M' + x + ' ' + (y - h)
    for (let i = 1; i < 26; i++) {
      const w = i * h * 0.006 * (0.6 + rand() * 0.5),
        v = y - h + (h * i) / 26
      data +=
        ' L' +
        (x - w) +
        ' ' +
        (v + 7) +
        ' L' +
        x +
        ' ' +
        (v - 14) +
        ' L' +
        (x + w) +
        ' ' +
        (v + 6) +
        ' L' +
        x +
        ' ' +
        (v - 12)
    }
    path('松', data + ' V' + y + 'h-4Z', '#0b2846', trees)
  }
  const grain = uid()
  d.assets[grain] = canvasImage(320, 320, (c) => {
    const im = c.createImageData(320, 320)
    for (let i = 0; i < im.data.length; i += 4) {
      const v = rand() > 0.5 ? 255 : 0
      im.data.set([v, v, v, rand() * 40], i)
    }
    c.putImageData(im, 0, 0)
  })
  const texture = add('Rect', '紙の質感', {
    width: d.width,
    height: d.height,
    fillType: 'pattern',
    pattern: grain,
    opacity: 0.67,
    blend: 'soft-light',
  })
  d.objects.find((o) => o.id === texture)!.locked = true
  const type = add('Layer', 'タイポグラフィ', {}, null)
  add(
    'Text',
    '山の記憶',
    {
      x: 1000,
      y: 49,
      width: 119,
      height: 352,
      text: '山\nの\n記\n憶',
      fontFamily: serif,
      fontSize: 78,
      lineHeight: 1.08,
      fontWeight: 600,
      fill: '#10263b',
      align: 'center',
    },
    type,
  )
  add(
    'Text',
    '日本の風景',
    {
      x: 953,
      y: 60,
      width: 30,
      height: 220,
      text: '日\n本\nの\n風\n景',
      fontFamily: serif,
      fontSize: 21,
      lineHeight: 1.45,
      fontWeight: 600,
      fill: navy,
      align: 'center',
    },
    type,
  )
  add('Rect', '落款', { x: 951, y: 230, width: 34, height: 38, cornerRadius: 4, fill: '#db432a' }, type)
  add(
    'Text',
    '印',
    {
      x: 951,
      y: 234,
      width: 34,
      height: 34,
      align: 'center',
      text: '山',
      fontFamily: serif,
      fontWeight: 700,
      fontSize: 24,
      fill: paper,
    },
    type,
  )
  add(
    'Text',
    'MOUNTAIN MEMORIES',
    {
      ...latin,
      x: 58,
      y: 728,
      width: 530,
      text: 'MOUNTAIN MEMORIES',
      fontSize: 20,
      letterSpacing: 6,
      fill: paper,
    },
    type,
  )
  add(
    'Line',
    '罫線',
    { x: 464, y: 739, points: [0, 0, 470, 0], stroke: paper, strokeWidth: 1, opacity: 0.8 },
    type,
  )
  add(
    'Text',
    '富士山の座標',
    {
      ...latin,
      x: 947,
      y: 730,
      width: 277,
      text: '35°21′ N   138°43′ E',
      align: 'right',
      fontSize: 17,
      letterSpacing: 3,
      fill: paper,
    },
    type,
  )
  return d
}
export function winter() {
  const d = createDocument(1280, 720, '秋田の冬', '#10243f'),
    add = addTo(d)
  add('Rect', '朱色の面', { x: 152, y: 124, width: 406, height: 468, fill: '#ef772b' })
  add('Line', '水平線', { x: 84, y: 521, points: [0, 0, 1030, 0], stroke: '#ffeed7', strokeWidth: 1 })
  add('Line', '垂直線', { x: 997, y: 78, points: [0, 0, 0, 554], stroke: '#ffeed7', strokeWidth: 1 })
  add('RichText', '秋田の冬', {
    x: 799,
    y: 93,
    width: 150,
    height: 527,
    fontFamily: serif,
    fontSize: 92,
    letterSpacing: 18,
    css: 'writing-mode: vertical-rl',
    text: '秋田の冬',
    fill: '#fff5df',
  })
  add('Text', 'AKITA', {
    ...latin,
    x: 163,
    y: 627,
    text: 'AKITA    /    WINTER',
    fontSize: 18,
    width: 530,
    fill: '#f9ebd0',
  })
  return d
}
export function geometry() {
  const d = createDocument(1080, 1080, '形のリズム', '#fff3d8'),
    add = addTo(d)
  add('Rect', '光の帯', {
    x: 74,
    y: 77,
    width: 932,
    height: 689,
    fillType: 'linear-gradient',
    endX: 837,
    endY: 640,
    stops: [
      [0, '#ff622d'],
      [1, '#ffd645'],
    ],
  })
  add('Path', '三角形', {
    data: 'M74 766 L528 77 L1006 766 Z',
    fillType: 'color',
    strokeWidth: 0,
    fill: '#ff829f',
    blend: 'multiply',
  })
  const id = add('Circle', '反復', { x: 211, y: 229, radius: 111, fill: '#135bff', blend: 'multiply' })
  const editor = new Editor(d)
  editor.setSelection([id])
  editor.repeat({
    columns: 5,
    rows: 3,
    dx: 161,
    dy: 190,
    circular: false,
    angle: 0,
    scale: 1,
    cx: 0,
    cy: 0,
    rotate: false,
  })
  const result = editor.getDocument()
  addTo(result)('Text', '形のリズム', {
    x: 65,
    y: 804,
    width: 950,
    height: 211,
    fontSize: 148,
    fontWeight: 900,
    text: '形のリズム',
    fill: '#142452',
    letterSpacing: 12,
  })
  return result
}
export function collage() {
  const d = createDocument(1280, 720, '海辺の休日', '#ede8d9'),
    add = addTo(d)
  const image = uid(),
    rand = random(420)
  d.assets[image] = canvasImage(780, 820, (c) => {
    const gradient = c.createLinearGradient(0, 0, 0, 820)
    ;['#418cb9', '#fbbda5', '#feeed5', '#11637a', '#59bfc2', '#def3e2', '#edbea3'].forEach((v, i) =>
      gradient.addColorStop([0, 0.38, 0.49, 0.491, 0.72, 0.85, 1][i], v),
    )
    c.fillStyle = gradient
    c.fillRect(0, 0, 780, 820)
    c.fillStyle = '#fff6cf'
    c.beginPath()
    c.arc(416, 291, 77, 0, Math.PI * 2)
    c.fill()
    for (let i = 0; i < 9000; i++) {
      const y = rand() * 300 + 402,
        x = rand() * 780
      c.fillStyle =
        'rgba(255,246,213,' + (Math.abs(x - 400) < rand() * 120 ? rand() * 0.9 : rand() * 0.3) + ')'
      c.fillRect(x, y, rand() * 47, rand() * 3)
    }
  })
  add('Image', '夕暮れの海', {
    x: 535,
    y: 42,
    width: 650,
    height: 636,
    image,
    cropX: 60,
    cropY: 36,
    cropWidth: 670,
    cropHeight: 740,
    clip: 'path',
    clipPath: 'M0 636V325A325 325 0 0 1 650 325V636Z',
    filters: [
      { type: 'Contrast', enabled: true, params: { contrast: 18 } },
      { type: 'Enhance', enabled: true, params: { enhance: 0.12 } },
    ],
  })
  add('Circle', '光', { x: 537, y: 469, radius: 175, fill: '#f56139', opacity: 0.72 })
  add('Text', '海辺の休日', {
    x: 82,
    y: 212,
    width: 609,
    height: 200,
    text: '海辺の休日',
    fontSize: 94,
    fontFamily: serif,
    fontWeight: 700,
    fill: '#103b42',
  })
  add('Text', 'OCEAN DAYS', {
    ...latin,
    x: 93,
    y: 373,
    width: 500,
    text: 'OCEAN DAYS',
    fontSize: 25,
    fill: '#123f4a',
  })
  return d
}
export const demos = { 山の記憶: mountain, 秋田の冬: winter, 形のリズム: geometry, 海辺の休日: collage }
