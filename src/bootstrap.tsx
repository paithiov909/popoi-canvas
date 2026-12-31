import { createRoot } from 'react-dom/client'
import { Editor } from './core/editor'
import { mountain } from './demos'
import { restore } from './io'
import { App } from './main'

const root = createRoot(document.getElementById('root')!)
if (import.meta.hot) import.meta.hot.dispose(() => root.unmount())
async function start() {
  let doc,
    warning = ''
  try {
    doc = await restore()
  } catch {
    warning = '自動保存の復元に失敗しました。'
  }
  root.render(<App editor={new Editor(doc ?? mountain())} warning={warning} />)
}
start()
