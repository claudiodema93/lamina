import { Bounds, GizmoHelper, GizmoViewport, Html, Line, OrbitControls, useBounds } from '@react-three/drei'
import { Canvas, useLoader, useThree, type ThreeEvent } from '@react-three/fiber'
import { memo, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Handle } from '@/lib/points'
import { useResolvedTheme } from '@/lib/theme'
import { setDraw } from '@/lib/preview'
import type { Lamp } from '@/lib/light'
import { Lamp3D } from '@/components/Lamp3D'
import * as THREE from 'three'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { EDGE } from '@/lib/edges'
import { edgeKind, faceTriangles, fromFile, matrix, vec, type Edge, type Plan, type Pt, type Slice } from '@/lib/plan'

export type Tool = 'select' | 'seams' | 'faces' | 'points'
export { EDGE }
// How the parts are looked at, never what is cut: pulled apart from the middle (explode, 1 = in place), cut open by a
// plane square to an axis (section, 0 = off, 100 = all of it gone), and only the first `steps` parts of the build
// order (null = all of them); folded panels from flat (fold 0) to folded (1). The original page's view bar (js/scene.js applyExplode, applySection).
// one: every part in one plain colour, no stripes; panels: how opaque folded panels are, to see the connectors inside;
// ortho: no perspective, a part the same size near or far (remembered in this browser, as the original page did)
export type Look = { explode: number; section: { axis: 0 | 1 | 2; pct: number }; steps: number | null; fold: number; one: boolean; panels: number; ortho: boolean }
export const LOOK: Look = { explode: 1, section: { axis: 2, pct: 0 }, steps: null, fold: 1, one: false, panels: 1, ortho: false }
const ONE = 0xc8c8c2   // the one colour: a light neutral
const SECTION = new THREE.Plane()   // one plane for every part's material: moved, never made again

// a family's colour (the old page's, js/catalog.js); the families in STRIPED are striped too, so two families differ
// by pattern and not by colour alone
export const COLORS: Record<string, number> = { X: 0xd9a760, Y: 0x7fb0d9, Z: 0xcc79a7, S: 0xd9c080, R: 0x8fd08f, C: 0x0072b2, F: 0xc9a0e0, J: 0xf0c060, P: 0x9a9a9a, B: 0x4fd1ff, W: 0x0072b2 }
const STRIPED = 'CYJZ'
const BAD = 0xff5555

const stripes = (turn: number) => {
  const c = document.createElement('canvas'); c.width = c.height = 16
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, 16, 16); g.fillStyle = '#555'; g.fillRect(0, 0, 16, 8)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.rotation = turn
  return t
}
const STRIPES = stripes(Math.PI / 4), ACROSS = stripes(-Math.PI / 4)   // the band lattice's third family runs the other way
// stripes in screen pixels, the same on every face: the selected faces
const HATCHED = new THREE.ShaderMaterial({
  transparent: true, side: THREE.DoubleSide, depthWrite: false,
  vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader: 'void main(){gl_FragColor=vec4(0.94,0.89,0.26,mod(gl_FragCoord.x+gl_FragCoord.y,10.0)<4.0?0.95:0.3);}',
})

const shape = ([outer, ...holes]: [number, number][][]) => {
  const s = new THREE.Shape(outer.map(([x, y]) => new THREE.Vector2(x, y)))
  for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))))
  return s
}

// One solid per piece: its facets extruded through the sheet's thickness, centred on their plane, and merged.
// shortcut: a printed panel's grooved edges (facet.bevel) and its paper panes are drawn as plain solids; the old page
// draws them in layers (js/scene.js). Do that when the 3D view shows folding.
function facetGeometry(slice: Slice, f: Slice['pieces'][number]['facets'][number]) {
  const t = f.t || slice.thickness, M = matrix(f.M), parts: THREE.BufferGeometry[] = []
  for (const polygon of f.rings) {
    if (polygon[0]?.length < 3) continue
    const g = new THREE.ExtrudeGeometry(shape(polygon), { depth: t, bevelEnabled: false })
    g.translate(0, 0, -t / 2); g.applyMatrix4(M); parts.push(g)
  }
  return merge(parts)
}
// the geometries as one; null for none. Each one given is used up
function merge(gs: THREE.BufferGeometry[]) {
  if (gs.length < 2) return gs[0] ?? null
  const merged = mergeGeometries(gs); gs.forEach(g => g.dispose())
  return merged
}
export function pieceGeometry(slice: Slice, piece: Slice['pieces'][number]) {
  return merge(piece.facets.map(f => facetGeometry(slice, f)).filter(g => g !== null))
}

// A folded panel part way to flat (web/static/js/scene.js applyFold): every facet hangs from the facet it was unfolded
// from and turns about the fold line between them by (1 - fold) of its angle, so at 0 the panel lies flat and at 1 it
// is the model. A facet's parent comes before it, so one pass moves each one from its parent's place.
function foldedGeometry(slice: Slice, piece: Slice['pieces'][number], fold: number) {
  const D: THREE.Matrix4[] = [], out: THREE.BufferGeometry[] = []
  piece.facets.forEach((f, i) => {
    const h = f.hinge
    D[i] = new THREE.Matrix4()
    if (h && D[h[0]]) {
      const [, px, py, pz, ax, ay, az, angle] = h
      D[i].copy(D[h[0]]).multiply(new THREE.Matrix4().makeTranslation(px, py, pz))
        .multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(ax, ay, az), (1 - fold) * angle))
        .multiply(new THREE.Matrix4().makeTranslation(-px, -py, -pz))
    }
    const g = facetGeometry(slice, f)
    if (g) out.push(g.applyMatrix4(D[i]))
  })
  return merge(out)
}

type Part = { key: string; slice: string; geometry: THREE.BufferGeometry; group: string; bad: boolean; i: number; origin: THREE.Vector3 }
type Handlers = {
  onPointerMove?: (e: ThreeEvent<PointerEvent>) => void
  onPointerDown?: (e: ThreeEvent<PointerEvent>) => void
  onClick?: (e: ThreeEvent<MouseEvent>) => void
  onPointerLeave?: () => void
}

function Parts({ plan, lit, handlers, moved, look, shadows }: { plan: Plan; lit: string | null; handlers: Handlers; moved?: Edits['moved']; look: Look; shadows: boolean }) {
  const parts = useMemo(() => {
    const out: Part[] = []
    let i = 0
    for (const s of plan.slices) for (const p of s.pieces) {
      const geometry = pieceGeometry(s, p)
      if (!geometry) continue
      geometry.computeBoundingBox()
      out.push({ key: `${s.label}/${p.label}`, slice: s.label, geometry, group: s.group, bad: s.errors.length > 0,
        i: s.group === 'B' ? -1 : i++, origin: new THREE.Vector3(s.M[0][3], s.M[1][3], s.M[2][3]) })   // B: a lobe plane, outside the build order
    }
    return out
  }, [plan])
  useEffect(() => () => parts.forEach(p => p.geometry.dispose()), [parts])
  // the part being slid, where the slider says, as the original page showed it (edit3d.js preview)
  const shift = useMemo(() => {
    const s = moved && plan.slices.find(x => x.label === moved.label)
    if (!s || !moved) return null
    const col = (i: number) => new THREE.Vector3(s.M[0][i], s.M[1][i], s.M[2][i]).normalize()
    if (moved.k === 'offset') return new THREE.Matrix4().makeTranslation(col(2).multiplyScalar(moved.by))
    const o = new THREE.Vector3(...moved.pivot), T = new THREE.Matrix4().makeTranslation(o)
    return T.clone().multiply(new THREE.Matrix4().makeRotationAxis(col(moved.k === 'tilt' ? 0 : 1), (moved.by * Math.PI) / 180)).multiply(T.invert())
  }, [moved, plan])
  useEffect(() => { for (const t of [STRIPES, ACROSS]) t.repeat.setScalar(20 / Math.max(...plan.bbox)) }, [plan])   // about 20 stripes across the model
  // each part pulled out along the line from the middle through its own plane's origin, as far as `explode` says
  // folded panels part way to flat: their geometry made again for the slider's value, the folded one at 1
  const folding = useMemo(() => {
    if (look.fold >= 1) return null
    const out = new Map<string, THREE.BufferGeometry>()
    for (const s of plan.slices) for (const pc of s.pieces) {
      if (!pc.facets.some(f => f.hinge)) continue
      const g = foldedGeometry(s, pc, look.fold)
      if (g) { g.computeBoundingBox(); out.set(`${s.label}/${pc.label}`, g) }
    }
    return out
  }, [plan, look.fold])
  useEffect(() => () => folding?.forEach(g => g.dispose()), [folding])
  const geometryOf = (p: Part) => folding?.get(p.key) ?? p.geometry
  const at = (p: Part) => (p.i < 0 ? new THREE.Vector3() : p.origin.clone().multiplyScalar(look.explode - 1))
  const cut = look.section.pct > 0
  useLayoutEffect(() => {                               // the section plane, over the parts as they stand: before the frame is drawn
    if (!cut) return
    const box = new THREE.Box3()
    for (const p of parts) if (p.i >= 0) box.union(geometryOf(p).boundingBox!.clone().translate(at(p)))
    const k = look.section.axis, max = box.max.getComponent(k)
    SECTION.normal.set(0, 0, 0).setComponent(k, -1)
    SECTION.constant = max - (max - box.min.getComponent(k)) * look.section.pct / 100
  }, [parts, look, cut, folding]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <group {...handlers}>
      {parts.map(p => (
        <mesh key={p.key} geometry={geometryOf(p)} userData={{ slice: p.slice }} position={at(p)} castShadow={shadows && p.i >= 0} receiveShadow={shadows && p.i >= 0}
          visible={look.steps === null || p.i < look.steps}
          matrixAutoUpdate={!(shift && p.slice === moved?.label)} matrix={shift && p.slice === moved?.label ? shift : undefined}>
          <meshStandardMaterial color={p.bad ? BAD : look.one && p.group !== 'B' ? ONE : COLORS[p.group] ?? 0xaaaaaa} roughness={0.7} metalness={0.05}
            transparent={p.group === 'F' && look.panels < 1} opacity={p.group === 'F' ? look.panels : 1} depthWrite={!(p.group === 'F' && look.panels < 1)}
            clippingPlanes={cut && p.i >= 0 ? [SECTION] : null} side={cut ? THREE.DoubleSide : THREE.FrontSide}
            emissive={p.slice === lit ? 0x664400 : 0x000000}
            map={p.bad || look.one ? null : p.group === 'Z' ? ACROSS : STRIPED.includes(p.group) ? STRIPES : null}
            polygonOffset={p.bad} polygonOffsetFactor={1} polygonOffsetUnits={1} />
          {/* a part with errors is red and netted: red alone is lost on a colour-blind eye */}
          {p.bad && <mesh geometry={geometryOf(p)} raycast={() => null}><meshBasicMaterial color={0x111111} wireframe /></mesh>}
        </mesh>
      ))}
    </group>
  )
}

// The model the parts were cut from, see-through behind them; a plaque's is cut at the plate's front face (plan.clip).
function Ghost({ url, clip, onLoad }: { url: string; clip?: Plan['clip']; onLoad: (url: string) => void }) {
  const stl = useLoader(STLLoader, url)
  useEffect(() => onLoad(url), [url, onLoad])
  const geometry = useMemo(() => toCreasedNormals(stl, Math.PI / 6), [stl])   // shaded smooth across the triangles, a corner kept a corner
  const planes = useMemo(() => clip ? [new THREE.Plane(vec(clip[1]), -vec(clip[0]).dot(vec(clip[1])))] : [], [clip])
  return (
    <mesh geometry={geometry} raycast={() => null}>
      <meshStandardMaterial color={0x8899aa} transparent opacity={0.18} depthWrite={false} clippingPlanes={planes} />
    </mesh>
  )
}

// Frames the model when another one is opened, once there is something of it to frame (its mesh, then its parts: they
// arrive one after the other); a new slice of the same model leaves the camera where you put it. A fold slid open or
// shut is framed again once the slider rests: laid flat, the panels reach far past where the folded shape was.
function Fit({ what, fold }: { what: string; fold: number }) {
  const bounds = useBounds()
  useEffect(() => { bounds.refresh().clip().fit() }, [what, bounds])
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    const id = setTimeout(() => bounds.refresh().clip().fit(), 250)
    return () => clearTimeout(id)
  }, [fold, bounds])
  return null
}

const lift = (plan: Plan) => Math.max(...plan.bbox) * 0.002 + 0.05   // a hair outside the surface, so a line is not half sunk in it
const corners = (ts: THREE.Triangle[], by: number, rim: boolean) => {   // the triangles' corners, lifted: three each, or their three edges
  const p: number[] = [], n = new THREE.Vector3()
  for (const t of ts) {
    t.getNormal(n).multiplyScalar(by)
    const q = [t.a, t.b, t.c].map(v => [v.x + n.x, v.y + n.y, v.z + n.z])
    p.push(...(rim ? [q[0], q[1], q[1], q[2], q[2], q[0]] : q).flat())
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
}

// The edges of a folded model: thin = fold, dashed = a seam the program chose, thick = a seam you chose, and the edge
// under the pointer lit, drawn through the model (an edge may be on the far side).
function EdgeLines({ plan, seams, hover }: { plan: Plan; seams: Pt[][]; hover: number | null }) {
  const by = useMemo(() => {
    const out = lift(plan), by: Record<string, THREE.Vector3[]> = { fold: [], seam: [], chosen: [] }
    for (const e of plan.edges3d ?? []) {
      const n = vec(e[4]).multiplyScalar(out)
      by[edgeKind(e, seams)].push(vec(e[2]).add(n), vec(e[3]).add(n))
    }
    return by
  }, [plan, seams])
  const lit = hover === null ? null : plan.edges3d?.find(e => e[0] === hover)
  const dash = Math.max(...plan.bbox) * 0.02 + 1
  return (
    <group>
      {by.fold.length > 0 && <Line points={by.fold} segments color={EDGE.fold} lineWidth={1} transparent opacity={0.75} />}
      {by.seam.length > 0 && <Line points={by.seam} segments color={EDGE.seam} lineWidth={2.5} dashed dashSize={dash} gapSize={dash * 0.6} />}
      {by.chosen.length > 0 && <Line points={by.chosen} segments color={EDGE.chosen} lineWidth={5} />}
      {lit && <Line points={[vec(lit[2]), vec(lit[3])]} color={EDGE.hover} lineWidth={7} depthTest={false} renderOrder={3} />}
    </group>
  )
}

// The selected faces, hatched, and the removed ones as dashed outlines: a click on one puts it back.
function FaceLayer({ plan, tris, selected, removed, onRestore }: {
  plan: Plan; tris: THREE.Triangle[]; selected: Set<number>; removed: Pt[][]; onRestore: (i: number) => void
}) {
  const o = lift(plan), big = Math.max(...plan.bbox)
  const sel = useMemo(() => [...selected].map(i => tris[i]).filter(Boolean), [selected, tris])
  const gone = useMemo(() => (plan.frame ? fromFile(plan, removed) : []), [plan, removed])
  const geos = useMemo(() => ({ fill: corners(sel, o, false), rim: corners(sel, o, true), ghost: corners(gone, o, true), pick: corners(gone, 0, false) }), [sel, gone, o])
  useEffect(() => () => Object.values(geos).forEach(g => g.dispose()), [geos])
  return (
    <group>
      <mesh geometry={geos.fill} material={HATCHED} raycast={() => null} frustumCulled={false} renderOrder={2} />
      <lineSegments geometry={geos.rim} raycast={() => null} frustumCulled={false}><lineBasicMaterial color={EDGE.hover} /></lineSegments>
      <lineSegments geometry={geos.ghost} raycast={() => null} frustumCulled={false} onUpdate={(l: THREE.LineSegments) => l.computeLineDistances()}>
        <lineDashedMaterial color={EDGE.seam} dashSize={big * 0.012 + 0.4} gapSize={big * 0.008 + 0.3} />
      </lineSegments>
      <mesh geometry={geos.pick} frustumCulled={false}
        onClick={e => { if (e.delta < 6 && e.faceIndex != null) { e.stopPropagation(); onRestore(e.faceIndex) } }}>
        <meshBasicMaterial transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

export type Edits = {
  selected: string | null; onSelect: (label: string | null) => void
  seams: Pt[][]; onSeams: (seams: Pt[][]) => void
  faces: Set<number>; onFaces: (faces: Set<number>) => void
  removed: Pt[][]; onRestore: (i: number) => void
  onPoint: (P: Pt, slice: string, shift: boolean) => void   // the points tool, or Alt+click: a point put or taken where the model was clicked
  handles: Handle[]; onHandle: (id: string, P: Pt) => void   // the points tool: ends and points to drag (lib/points.ts)
  onLine: (name: string, i: number, by: Pt) => void            // …and a whole axis or branch, moved by `by`
  // a part being slid, before it is cut again: along its normal (offset, mm) or turned about its middle (tilt, roll, °)
  moved?: { label: string; k: 'offset' | 'tilt' | 'roll'; by: number; pivot: Pt } | null
}

// The points tool's handles: a sphere a point, the axes and branches drawn between their ends. A drag moves a sphere —
// or a whole axis or branch, by its line — on a plane facing the camera through where it was taken (orbit to reach the
// third direction); the drop is what is kept.
const HUE = { axis: '#f5b84a', curve: '#4f8cff', branch: '#5fcf80' }
const UP = new THREE.Vector3(0, 1, 0)
type Drag = { id: string; plane: THREE.Plane; from: THREE.Vector3; by: Pt }
function Handles({ plan, handles, onHandle, onLine }: { plan: Plan; handles: Handle[]; onHandle: Edits['onHandle']; onLine: Edits['onLine'] }) {
  const { t } = useTranslation()
  const { camera } = useThree()
  const [drag, setDrag] = useState<Drag | null>(null)
  const [hover, setHover] = useState<{ id: string; at: Pt; kind: Handle['kind'] | 'line' } | null>(null)
  const r = Math.max(...plan.bbox) * 0.018
  const lineOf = (h: Handle) => h.id.replace(/:\d+$/, '')
  const moving = (h: Handle) => drag && (drag.id === h.id || drag.id === lineOf(h))
  const at = (h: Handle): Pt => (moving(h) ? (h.at.map((v, k) => v + drag!.by[k]) as Pt) : h.at)
  const ends = new Map<string, Handle[]>()
  for (const h of handles) if (h.kind !== 'curve') ends.set(lineOf(h), [...(ends.get(lineOf(h)) ?? []), h])
  // the pointer, the same for a sphere and a line: press takes, move slides, release keeps
  const grip = (id: string, done: (by: Pt) => void) => ({
    onPointerDown: (e: ThreeEvent<PointerEvent>) => {
      if (e.button !== 0) return
      e.stopPropagation(); (e.target as Element).setPointerCapture(e.pointerId)
      setDrag({ id, from: e.point.clone(), by: [0, 0, 0], plane: new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), e.point) })
    },
    onPointerMove: (e: ThreeEvent<PointerEvent>) => {
      if (drag?.id !== id) return
      e.stopPropagation()
      const P = e.ray.intersectPlane(drag.plane, new THREE.Vector3())
      if (P) setDrag({ ...drag, by: P.sub(drag.from).toArray() as Pt })
    },
    onPointerUp: (e: ThreeEvent<PointerEvent>) => {
      if (drag?.id !== id) return
      e.stopPropagation(); (e.target as Element).releasePointerCapture(e.pointerId)
      if (Math.hypot(...drag.by) > 1e-6) done(drag.by)
      setDrag(null)
    },
    onClick: (e: ThreeEvent<MouseEvent>) => e.stopPropagation(),
  })
  return (
    <group>
      {[...ends.entries()].map(([key, [a, b]]) => {
        if (!b) return null
        const A = vec(at(a)), B = vec(at(b)), d = B.clone().sub(A), lit = hover?.id === key || drag?.id === key
        return (
          <group key={key}>
            <Line points={[at(a), at(b)]} color={HUE[a.kind]} lineWidth={lit ? 4 : 2} dashed={!lit} dashSize={r * 1.5} gapSize={r} depthTest={false} renderOrder={3} />
            <mesh position={A.clone().lerp(B, 0.5)} quaternion={new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize())}
              onPointerOver={e => { e.stopPropagation(); setHover({ id: key, at: [e.point.x, e.point.y, e.point.z], kind: 'line' }) }} onPointerOut={() => setHover(null)}
              {...grip(key, by => { const [name, i] = key.split(':'); onLine(name, +i, by) })}>
              <cylinderGeometry args={[r * 0.7, r * 0.7, Math.max(d.length() - 2.4 * r, r), 8]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          </group>
        )
      })}
      {handles.map(h => (
        <mesh key={h.id} position={at(h)} renderOrder={4}
          onPointerOver={e => { e.stopPropagation(); setHover({ id: h.id, at: h.at, kind: h.kind }) }} onPointerOut={() => setHover(null)}
          {...grip(h.id, by => onHandle(h.id, h.at.map((v, k) => v + by[k]) as Pt))}>
          <sphereGeometry args={[hover?.id === h.id || drag?.id === h.id ? r * 1.35 : r, 20, 14]} />
          <meshBasicMaterial color={HUE[h.kind]} depthTest={false} transparent opacity={0.95} />
        </mesh>
      ))}
      {hover && !drag && <Html position={hover.at} center style={{ pointerEvents: 'none', transform: 'translateY(-1.6rem)' }}>
        <span className="rounded bg-card px-1.5 py-0.5 text-xs whitespace-nowrap text-card-foreground shadow">{t(`handle.${hover.kind === 'line' ? (hover.id.startsWith('axes') ? 'axisLine' : 'branchLine') : hover.kind}`)}</span>
      </Html>}
    </group>
  )
}

// Everything in the scene that a tool acts on, with the pointer routed to the tool in hand.
function Scene({ plan, tool, edits, look, lamp, moveLight }: { plan: Plan; tool: Tool; edits: Edits; look: Look; lamp?: Lamp; moveLight?: MoveLight }) {
  const { camera, size } = useThree()
  const [hoverEdge, setHoverEdge] = useState<number | null>(null)
  const [hoverPart, setHoverPart] = useState<string | null>(null)
  const [painting, setPainting] = useState<Pt[][] | null>(null)   // the seams a stroke has put so far: one re-slice for the whole stroke
  const stroke = useRef<Pt[][] | null>(null)                     // the same, for the pointer's handlers
  const from = useRef<[number, number] | null>(null)             // where a drag began
  const mmPerPx = (dist: number) => camera instanceof THREE.OrthographicCamera
    ? (camera.top - camera.bottom) / camera.zoom / size.height
    : (2 * dist * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360)) / size.height
  const lines = useMemo(() => {
    const out = lift(plan)
    return new Map((plan.edges3d ?? []).map(e => {
      const n = vec(e[4]).multiplyScalar(out)
      return [e[0], new THREE.Line3(vec(e[2]).add(n), vec(e[3]).add(n))] as const
    }))
  }, [plan])
  const tris = useMemo(() => faceTriangles(plan), [plan])
  // the edge nearest the point of the model under the pointer, within 14 px of it
  const edgeAt = (e: ThreeEvent<PointerEvent | MouseEvent>): Edge | undefined => {
    let best: number | null = null, bd = 14 * mmPerPx(e.distance)
    const q = new THREE.Vector3()
    for (const [k, L] of lines) { const d = L.closestPointToPoint(e.point, true, q).distanceTo(e.point); if (d < bd) { bd = d; best = k } }
    return best === null ? undefined : plan.edges3d?.find(x => x[0] === best)
  }
  // a part is its panel's faces and tabs: the face is the one nearest the point hit
  const faceAt = (p: THREE.Vector3) => {
    let best = -1, bd = Infinity
    const q = new THREE.Vector3()
    tris.forEach((t, i) => { const d = t.closestPointToPoint(p, q).distanceToSquared(p); if (d < bd) { bd = d; best = i } })
    return best
  }
  const isMine = (e: Edge, seams: Pt[][]) => edgeKind(e, seams) === 'chosen'
  const dragged = (e: ThreeEvent<PointerEvent>) =>
    !!from.current && (e.buttons & 1) === 1 && Math.hypot(e.nativeEvent.clientX - from.current[0], e.nativeEvent.clientY - from.current[1]) > 10

  const { onSeams } = edits
  useEffect(() => {
    const up = () => { from.current = null; if (stroke.current) onSeams(stroke.current); stroke.current = null; setPainting(null) }
    addEventListener('pointerup', up)
    return () => removeEventListener('pointerup', up)
  }, [onSeams])
  useEffect(() => {
    document.body.style.cursor = tool !== 'select' ? 'crosshair' : hoverPart ? 'pointer' : ''
    return () => { document.body.style.cursor = '' }
  }, [tool, hoverPart])

  const down = (e: ThreeEvent<PointerEvent>) => { if (e.button === 0) from.current = [e.nativeEvent.clientX, e.nativeEvent.clientY] }
  const handlers: Handlers = tool === 'select' ? {
    onPointerMove: e => { e.stopPropagation(); setHoverPart(e.object.userData.slice ?? null) },
    onPointerLeave: () => setHoverPart(null),
    onClick: e => {
      if (e.delta > 5) return
      e.stopPropagation()
      if (e.altKey && e.object.userData.slice) edits.onPoint([e.point.x, e.point.y, e.point.z], e.object.userData.slice, e.shiftKey)
      else edits.onSelect(e.object.userData.slice ?? null)
    },
  } : tool === 'points' ? {
    onPointerMove: e => { e.stopPropagation(); setHoverPart(e.object.userData.slice ?? null) },
    onPointerLeave: () => setHoverPart(null),
    onClick: e => {
      if (e.delta > 5 || !e.object.userData.slice) return
      e.stopPropagation(); edits.onPoint([e.point.x, e.point.y, e.point.z], e.object.userData.slice, e.shiftKey)
    },
  } : tool === 'seams' ? {
    onPointerDown: down,
    onPointerMove: e => {
      const ed = edgeAt(e); setHoverEdge(ed?.[0] ?? null)
      if (!ed || !dragged(e)) return
      const now = stroke.current ?? edits.seams
      if (!isMine(ed, now)) { stroke.current = [...now, [ed[2], ed[3]]]; setPainting(stroke.current) }   // a drag only adds
    },
    onPointerLeave: () => setHoverEdge(null),
    onClick: e => {
      if (e.delta > 5) return
      const ed = edgeAt(e)
      if (ed) edits.onSeams(isMine(ed, edits.seams) ? edits.seams.filter(l => !isMine(ed, [l])) : [...edits.seams, [ed[2], ed[3]]])
    },
  } : {
    onPointerDown: down,
    onPointerMove: e => {
      if (!dragged(e)) return
      const i = faceAt(e.point)
      if (i >= 0 && !edits.faces.has(i)) edits.onFaces(new Set(edits.faces).add(i))
    },
    onClick: e => {
      if (e.delta > 5) return
      const i = faceAt(e.point)
      if (i < 0) return
      const next = new Set(edits.faces)
      if (next.has(i)) next.delete(i); else next.add(i)
      edits.onFaces(next)
    },
  }
  return (
    <>
      <Parts plan={plan} lit={tool === 'select' ? (edits.selected ?? hoverPart) : tool === 'points' ? hoverPart : null} handlers={handlers} moved={edits.moved} look={tool === 'select' ? look : LOOK} shadows={!!lamp?.light} />
      {lamp?.light && <Lamp3D plan={plan} lamp={lamp} pick={moveLight?.pick} setLamp={moveLight?.setLamp} />}
      {tool === 'points' && <Handles plan={plan} handles={edits.handles} onHandle={edits.onHandle} onLine={edits.onLine} />}
      {tool === 'seams' && plan.edges3d && <EdgeLines plan={plan} seams={painting ?? edits.seams} hover={hoverEdge} />}
      {tool === 'faces' && plan.faces3d && <FaceLayer plan={plan} tris={tris} selected={edits.faces} removed={edits.removed} onRestore={edits.onRestore} />}
    </>
  )
}

// the light the Light panel has picked, to drag by its arrows, and where it goes
export type MoveLight = { pick: number; setLamp: (l: Lamp) => void }
export const Viewer3D = memo(function Viewer3D({ plan, model, showModel, tool, edits, look, lamp, moveLight }: {
  plan: Plan | null; model?: string; showModel: boolean; tool: Tool; edits: Edits; look?: Look; lamp?: Lamp; moveLight?: MoveLight
}) {
  const { t } = useTranslation()
  const lit = !!lamp?.light && !!plan                 // the lamp's own lights, in a dark room
  const dark = useResolvedTheme() === 'dark'
  const bg = lit ? '#050506' : dark ? '#141517' : '#eceef1'   // the view follows the theme
  const id = model?.replace(/\?.*$/, '') ?? ''       // the model's file, not this slice's version of it
  const [loaded, setLoaded] = useState('')             // the mesh last loaded
  const shown = [plan?.slices.length ? 'parts' : '', loaded.replace(/\?.*$/, '') === id ? 'model' : ''].join()
  const live = plan?.partial ? 'select' : tool         // parts drawn before their plan: nothing to edit yet
  // with a tool in hand the left button is the tool's: the right one turns the view, the middle one moves it
  const buttons = live === 'select'
    ? { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }
    : { LEFT: -1 as THREE.MOUSE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE }
  return (
    // another camera is another canvas: the view is framed again
    <Canvas key={look?.ortho ? 'ortho' : 'persp'} orthographic={!!look?.ortho} frameloop="demand" resize={{ debounce: { scroll: 50, resize: 220 } }} dpr={[1, 2]} gl={{ antialias: true, localClippingEnabled: true }} aria-label={t('view3d')} role="img"
      camera={look?.ortho ? { up: [0, 0, 1], position: [3000, -4000, 2500], near: 1, far: 100000 } : { up: [0, 0, 1], position: [300, -400, 250], fov: 40, near: 1, far: 100000 }}
      onCreated={st => setDraw(() => { const { gl, scene, camera } = st.get(); gl.render(scene, camera); return gl.domElement })}
      onPointerMissed={e => { if (live === 'select' && e.button === 0) edits.onSelect(null) }}>
      <color attach="background" args={[bg]} />
      <hemisphereLight args={[0xffffff, 0x334455, lit ? 0 : 1.1]} />
      <directionalLight position={[1, -1, 2]} intensity={lit ? 0 : 1.2} />
      <Bounds margin={1.2} maxDuration={matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 0.4}>
        <Fit what={`${id}|${shown}`} fold={look?.fold ?? 1} />
        {plan && <Scene plan={plan} tool={live} edits={edits} look={look ?? LOOK} lamp={lamp} moveLight={moveLight} />}
        {model && showModel && (look?.fold ?? 1) >= 1 && <Suspense fallback={null}><Ghost url={model} clip={plan?.clip} onLoad={setLoaded} /></Suspense>}
      </Bounds>
      <OrbitControls makeDefault enableDamping zoomToCursor mouseButtons={buttons} />
      <GizmoHelper alignment="top-right" margin={[64, 64]}>
        <GizmoViewport axisColors={['#ff5c5c', '#5cff7a', '#5c9cff']} labelColor={bg} />
      </GizmoHelper>
    </Canvas>
  )
})
