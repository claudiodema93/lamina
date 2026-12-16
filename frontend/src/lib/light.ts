// The lights of the project (the original page's js/light.js): bulbs (all round) and spots (a cone) in and around the
// model, in a room whose floor, walls and ceiling catch their light and the shadows the parts throw. They are saved
// with the project (state.light, state.lights, state.room, as the original page wrote them) and never reach the slicer.
// A light is {on, like, kind, angle, soft, size, lm, color, pos, aim}: lengths in mm, `pos` from the middle of the
// model's footprint on the floor. Until one is changed there is no list: the one light is a small LED in the middle of
// the model, wherever that is, so a new model starts with its lamp in the right place.

export type Aim = 'up' | 'down' | 'middle' | 'free'
export type Light = { on: boolean; like: string; kind: 'bulb' | 'spot'; angle: number; soft: number; size: number; lm: number; color: string; pos: [number, number, number]; aim: Aim; tilt?: number; turn?: number }
export type Room = { show: boolean; size: number; walls: keyof typeof WALLS; floor: keyof typeof FLOOR; back: number }
export type Lamp = { light?: boolean; lights?: Light[]; room?: Partial<Room>; light_video?: boolean }

export const MAX = 4, MARK = ['#E69F00', '#56B4E9', '#009E73', '#CC79A7']   // Okabe-Ito; a light is known by its number, the colour only helps
export const WARM = '#ffcf9e'
export const WHITES = ['#ffcf9e', '#ffe6cc', '#eef2ff']   // warm 2700 K, neutral 4000 K, daylight 6500 K
export const LIKE: Record<string, Partial<Light>> = {
  led: { kind: 'bulb', size: 6, lm: 400 }, filament: { kind: 'bulb', size: 25, lm: 500 }, frosted: { kind: 'bulb', size: 45, lm: 600 },
  gu10: { kind: 'spot', angle: 36, soft: 25, size: 50, lm: 350 }, desk: { kind: 'spot', angle: 60, soft: 40, size: 40, lm: 500 }, own: {},
}
export const WALLS = { white: 0xf0eeea, grey: 0xa3a19e, dark: 0x3b3a38 }
export const FLOOR = { walls: null, wood: 0x9a6a40, dark: 0x2c2b2a }

export const fresh = (z: number): Light => ({ on: true, like: 'led', kind: 'bulb', angle: 60, soft: 30, size: 6, lm: 400, color: WARM, pos: [0, 0, z], aim: 'up' })
export const roomOf = (l: Lamp): Room => ({ show: true, size: 2, walls: 'white', floor: 'walls', back: 10, ...l.room })
// h: the model's height, for the one light there is before any is changed
export const listOf = (l: Lamp, h: number | null) => l.lights ?? (h === null ? [] : [fresh(+(h / 2).toFixed(1))])

// a free direction: `tilt` from straight up (0) through level (90) to straight down (180), `turn` round the upright from x.
// The tilt and turn a spot has now, whatever it points at: what the two sliders show, and where a move of one starts
export function angles(l: Light, h: number): [number, number] {
  if (l.aim === 'free') return [l.tilt ?? 45, l.turn ?? 0]
  if (l.aim !== 'middle') return [l.aim === 'down' ? 180 : 0, 0]
  const v = [0 - l.pos[0], 0 - l.pos[1], h / 2 - l.pos[2]], n = Math.hypot(...v)   // 0 - x, not -x: atan2 of -0 is a half turn
  if (n < 1) return [0, 0]
  return [Math.round(Math.acos(v[2] / n) * 180 / Math.PI), Math.round((Math.atan2(v[1], v[0]) * 180 / Math.PI + 360) % 360)]
}
export function aimOf(l: Light): [number, number, number] {
  const t = (l.tilt ?? 45) * Math.PI / 180, f = (l.turn ?? 0) * Math.PI / 180
  return [Math.sin(t) * Math.cos(f), Math.sin(t) * Math.sin(f), Math.cos(t)]
}

// one setting of light i changed: a lamp's own value makes it "my own", a pick of a real lamp sets what that lamp has,
// tilt or turn points it in a direction of its own from where it points now
export function setLight(list: Light[], i: number, k: keyof Light | 'like', v: unknown, h: number): Light[] {
  const out = list.map(x => ({ ...x, pos: [...x.pos] as Light['pos'] })), l = out[i]
  if (k === 'like') Object.assign(l, LIKE[v as string], { like: v })
  else if (k === 'tilt' || k === 'turn') { [l.tilt, l.turn] = angles(l, h); l[k] = v as number; l.aim = 'free' }
  else { (l as Record<string, unknown>)[k] = v; if (['kind', 'angle', 'soft', 'size', 'lm'].includes(k)) l.like = 'own' }
  return out
}

// how bright and how far: 400 lm on a wall half a room away is about as bright at any size of model. r: the model's
// box diagonal; the room holds the model with air round it, and every light: one put outside the model is still inside
export function roomBox(list: Light[], room: Room, r: number) {
  let half = r * 0.45 * room.size, high = r * 0.8 * room.size
  for (const l of list) { half = Math.max(half, Math.abs(l.pos[0]) + r * 0.3, Math.abs(l.pos[1]) + r * 0.3); high = Math.max(high, l.pos[2] + r * 0.3) }
  return { half, high, K: 3 * (r * 0.9) ** 2 / 400, far: Math.hypot(2 * half, 2 * half, high) * 1.05 }
}
// the same lumens in a narrower cone are brighter along it; at most 8 times a bulb's, or a narrow spot burns the picture white
export const spotGain = (angle: number) => Math.min(8, 2 / (1 - Math.cos(Math.min(angle, 170) * Math.PI / 360)))
