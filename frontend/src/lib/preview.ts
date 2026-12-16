// A small picture of the 3D view, for a library card: the view drawn again and read in the same moment (the canvas
// keeps no drawing between frames), scaled into 320 × 240 as the original page's snapshot() made it.
let draw: (() => HTMLCanvasElement | null) | null = null
export const setDraw = (f: typeof draw) => { draw = f }
export function preview(): string {
  const src = draw?.(); if (!src || !src.width) return ''
  const c = document.createElement('canvas'); c.width = 320; c.height = 240
  const g = c.getContext('2d')!, k = Math.max(320 / src.width, 240 / src.height), w = src.width * k, h = src.height * k
  g.drawImage(src, (320 - w) / 2, (240 - h) / 2, w, h)
  return c.toDataURL('image/webp', 0.8)
}
// the view as it is now, as a PNG file at its full size
export function picture(file: string) {
  const src = draw?.(); if (!src) return
  const a = document.createElement('a'); a.href = src.toDataURL('image/png'); a.download = file; a.click()
}
