import type { Point } from '../core/queries'
export const defaultView = {
  zoom: 0,
  pan: { x: 0, y: 0 } as Point,
  tool: 'select',
  grid: false,
  snap: false,
  step: 40,
  center: false,
  safe: false,
  margin: 10,
  guides: true,
}
export type View = typeof defaultView
export type ViewChange = (v: Partial<View>) => void
