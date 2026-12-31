# popoi-canvas

A Japanese-language, object-based still-image editor for people and browser agents. It runs entirely in a browser. Projects are versioned JSON files with embedded image assets. The app needs no account, API key, server-side code, or database service.

## Run locally

Use a current Node.js 24 LTS or Node.js 26 installation with npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Use localhost or HTTPS for clipboard access and secure browser APIs. The desktop layout targets widths of 820 CSS pixels and above.

```sh
npm test
npm run build
npm run preview
```

The test command exercises document validation, edits, hierarchy, coordinate transforms, asset copies, distribution, repetition, serialization, and history. The build type-checks the source and tests, then writes a static site to `dist/`.

## Publish with GitHub Pages

1. In the GitHub repository, open **Settings → Pages**. Under **Build and deployment**, choose **GitHub Actions**.
2. Push the files, including the lockfile and [Pages workflow](.github/workflows/pages.yml), to `main`. You can also run the **GitHub Pages** workflow manually from the Actions tab.
3. Check the build and deployment jobs. Open the URL reported by the deployment job, normally `https://paithiov909.github.io/popoi-canvas/` for this repository.

Vite emits relative asset URLs with `base: './'`. The workflow tests and builds with Node 24, uploads only `dist/`, and uses the GitHub Pages environment. Serving the same directory under another HTTP subpath requires no route rewrites.

## Editing

The initial illustration is editable. **ファイル → 新規作成** starts a blank project. **ファイル → サンプルを開く** opens a sample.

| Project | Canvas | Techniques |
| --- | --- | --- |
| 山の記憶 | 1280 × 800 | Layered paths, texture pattern, Japanese type |
| 秋田の冬 | 1280 × 720 | Vertical RichText in Noto Serif JP, orange rectangle and rules |
| 形のリズム | 1080 × 1080 | Repeated circles, a gradient rectangle, SVG path, multiply, heavy gothic title |
| 海辺の休日 | 1280 × 720 | Embedded seaside illustration, crop, arched SVG clip, stacked filters, translucent circle, two fonts |

- Click the document name to rename it. Press Esc or click the size in the footer to edit the canvas. Choose a preset or enter dimensions. Enable **オブジェクトも拡縮** before changing dimensions to scale the root layers. Each axis scales independently. Guides are document coordinates.
- Use the floating toolbar. The rectangle dropdown includes shapes, paths, labels, tags and groups. The text dropdown includes Text, TextPath and RichText. Add layers with the plus in **レイヤー**. New objects enter the selected container or the selected item's parent.
- Select from the tree, click artwork, or drag a rectangle from a blank area. Use Shift, Ctrl or Command for multiple selection. The tree remains available for hidden, locked and non-pickable items. Use its bottom buttons for stacking, grouping, duplication and deletion. Grouping requires siblings. Change the parent under **所属先**.
- Enter values under **プロパティ**. Blur or press Enter to commit. For multiline fields, use Ctrl/Command + Enter. Most numeric values are in document pixels. Rotation is in degrees, skew uses Konva shear factors and opacity uses 0–1. The object position refers to its pivot. Changing the preset pivot preserves its world position on the page by compensating for the offset.
- Use **整列・配置** to align to the canvas or selection, distribute by gaps, or repeat. Counts include originals. Grid pitches are origin-to-origin distances. Circular placement orbits each pivot around the supplied canvas point. Scale is a per-step multiplier. All copies are independent.
- Line points are comma-separated x/y pairs. Cubic Bézier data starts with one point followed by sets of two control points and one endpoint. Path, TextPath and SVG clipping use SVG path data. Clips and paint coordinates are local to the object. Color fields accept CSS color strings. Gradient stops use positions from 0 to 1.
- Load PNG, JPEG, WebP, GIF or AVIF through the image dialog, file drop, image paste or a CORS-enabled HTTP(S) URL. Imported bytes are embedded in the project. Crop values refer to source pixels. A zero crop extent reaches the image edge. The fit options are contain, cover and stretch.
- The footer keyboard button or **?** shows shortcuts. Use V to select, H or held Space to pan, the wheel to zoom at the pointer, 0 to fit and 1 for 100%. Arrow keys nudge by 1 px or 10 px with Shift. Ctrl/Command + C, V, D, G, Shift+G, Z and Shift+Z copy, paste, duplicate, group, ungroup, undo and redo. Object copies live in the editor session. An image on the system clipboard takes priority during keyboard paste. The file menu can always paste internal objects.

### Compositing and filters

Logical layers render as groups on one Konva scene layer. Canvas composite modes therefore see already painted content across layers, including an opaque document background. Enabling filters caches an object or group in a separate raster buffer. Children then blend inside that buffer, and the result blends into the surrounding scene. Group opacity and blending can look different after caching. Ungrouping retains geometry but removes group-level effects, opacity and clipping.

Filters can be added multiple times, toggled, reordered and deleted. Each entry owns its parameters. The supported Konva 10.14 filters are Blur, Brighten, Brightness, Contrast, Emboss, Enhance, Grayscale, HSL, HSV, Invert, Kaleidoscope, Mask, Noise, Pixelate, Posterize, RGB, RGBA, Sepia, Solarize and Threshold. Noise may vary between renders. Raster filters can be expensive at high resolutions.

### Text and fonts

The font list in [fonts.json](src/core/fonts.json) contains 20 Japanese and five Latin families with weights from [Google Fonts metadata](https://fonts.google.com/metadata/fonts). Noto Sans JP, Noto Serif JP and Inter are bundled as variable fonts through Fontsource. Their licenses are in [public/licenses](public/licenses). Other families load on demand from Google Fonts. The app waits for the required fonts and images before export. If a remote font fails, check connectivity or select a bundled family.

RichText accepts a restricted HTML fragment and a list of CSS declarations. For example, use this fragment with the CSS below in a tall text box.

```html
<ruby>秋田<rt>あきた</rt></ruby>の<span style="text-emphasis: filled sesame">冬</span>
<span style="text-combine-upright: all">12</span>月
```

```css
writing-mode: vertical-rl;
line-height: 1.8;
letter-spacing: 0.12em;
```

The [resource loader](src/render/resources.ts) parses fragments with htmlparser2, creates allowlisted text and layout elements, and applies individual allowlisted styles. It discards event handlers, external resource elements, scripts, stylesheets and URL values. Inline color, background-color, font, decoration, ruby, emphasis, vertical text, padding, columns and flex properties are available. Use catalog names for inline font families. CSS selectors and arbitrary code are unsupported.

When available, [HTML-in-Canvas](https://developer.chrome.com/docs/web-platform/html-in-canvas/2d?hl=en) paints a drawable subtree into a dedicated canvas. The fallback rasterizes SVG foreignObject content with embedded font subsets. Both feed Konva.Image so the text is part of the final pixels. Engines can differ in typography, font rasterization and foreignObject support. RichText is rasterized at document or export resolution. Large object transforms can soften it. Native Text and TextPath follow Konva's supported layout and decoration behavior.

## Saving and export

- **ファイル → プロジェクトを保存** or Ctrl/Command + S downloads a self-contained JSON project. Open a file, drop it, or paste the entire project under **JSON の入出力**. The in-memory history retains up to 60 edits. Undo can recover the previous project after opening another in the same session.
- A debounced IndexedDB save restores the latest document on startup. It is one local slot per origin and browser profile. Opening a sample or another project replaces that slot. Save a file before switching projects. Browser storage can be cleared or exceed its quota. View state, history and selection are session-only.
- **書き出し** produces PNG or JPEG with adjustable scale, region, selection and JPEG quality. **背景を透過** omits the document background on PNG export. Selection export isolates the selected branches and their ancestors and uses their painted bounding box. Transparent JPEG areas become white. Clipboard output uses PNG. The export stage is independent of editor zoom and device pixel ratio.
- A document can have up to 10,000 objects and 64 parent levels. A repeat operation permits up to 1,000 sets. Document dimensions are limited to 16,384 px per side and 40 million pixels. Export allows up to 16×, 16,384 px per side and 64 million pixels. Browser memory, canvas limits and filter caches may impose lower limits. Large embedded assets increase file and memory usage.

## Browser automation

| Target | Meaning |
| --- | --- |
| `#file-menu`, `#document-name`, `#project-file`, `#save-project` | File actions, title and JSON input |
| `#add-Rect`, `#add-Text`, `[data-add="RichText"]`, `#add-image`, `#image-file` | Toolbar commands, submenu actions and image input |
| `[data-object-id][data-kind]` | Tree row with a named selection button and aria-pressed state |
| `#artboard`, `#measurements` | Editing surface and JSON under **計測・情報** |
| `#preview-fit`, `#preview`, `#export`, `#download` | Preview and output commands |

Use labels to fill fields. In the information tab, select one or more objects to narrow the report. It includes effective attributes, IDs, ancestry, local and absolute pivot positions, transformed bounds, stroke and shadow extents, text metrics, font status, overflow and bounding-box overlaps. These are geometric estimates before clipping. Text metrics use laid-out lines where available and the layout box for RichText. Overlaps do not test individual pixels.

For screenshots, open **プレビュー** (fit) or its menu (100% or fullscreen). Wait for `#preview[data-render-ready="true"]`, then capture that element. Inspect `data-render-error` if rendering fails. `data-width` and `data-height` describe the source canvas. `data-scale`, `data-display-width` and `data-display-height` describe its CSS presentation. Use 100% and a CSS-pixel screenshot for original dimensions. Use PNG export to retain transparency. Esc returns to editing.

### Browser smoke check

With the app running, Chrome installed and a disposable Playwright CLI session, run the following commands from the repository root. The check replaces the session's autosaved project.

```sh
mkdir -p output/playwright
npx --yes --package @playwright/cli playwright-cli -s=popoi-check open http://localhost:5173/ --browser=chrome
npx --yes --package @playwright/cli playwright-cli -s=popoi-check run-code --filename=tests/browser-smoke.js
npx --yes --package @playwright/cli playwright-cli -s=popoi-check close
```

The check opens each sample, saves a JSON file, edits the document, reopens the file, captures the actual-size preview and compares the decoded screenshot against downloaded PNG pixels. Different browser engines or color management settings may affect pixel equality.

## Architecture and future WebMCP adapter

| Module | Responsibility |
| --- | --- |
| [core/model.ts](src/core/model.ts) | Zod v1 schema, defaults, shape and filter catalogs, graph and asset validation |
| [core/editor.ts](src/core/editor.ts) | Editor commands, selection, copy buffer, immutable snapshots and subscriptions |
| [core/history.ts](src/core/history.ts) | Bounded undo and redo |
| [core/queries.ts](src/core/queries.ts) | Tree traversal, coordinate transforms, geometry |
| [render/Artwork.tsx](src/render/Artwork.tsx) | Shared react-konva scene, cropping, paint, clipping and filter caches |
| [render/resources.ts](src/render/resources.ts), [render/measure.ts](src/render/measure.ts) | Font and image readiness, HTML rasterization, layout queries |
| [io.tsx](src/io.tsx) | JSON, idb-keyval persistence, image import and isolated export |
| [main.tsx](src/main.tsx), [ui/](src/ui/) | React UI, Lucide icons, keyboard and pointer interactions |
| [demos.ts](src/demos.ts) | Editable samples generated locally |

The v1 project has a flat `objects` array. Each item has a stable ID, name, type, parent ID, visibility, lock, selectability and sparse `attrs`. Only Layer has a null parent. Sibling array order runs from back to front. Asset IDs resolve to raster data URLs. View, DOM and Konva instances stay outside the serialized model. Unknown versions are rejected. Introduce migrations before `parseDocument` when adding a new version.

A future WebMCP adapter can receive the live `Editor` instance and node registry from the React composition root. Validate tool arguments, use `createDocument` and `editor.replace` for new projects, and call `addObjects`, `updateObjects`, `removeObjects`, `duplicateObjects`, `groupObjects`, `ungroupObjects`, `reparent`, `reorderObjects`, `align`, `repeat`, `setSelection`, `undo`, `redo` and `setPreviewMode` directly. Read snapshots through `getDocument` and `getSelection` and treat them as immutable. Wait for the corresponding scene revision before using `measureObjects` or `measureText`. Use `listFonts`, `loadFont` and `exportImage` for resource and output tools. No WebMCP server or arbitrary-script interface is registered.
