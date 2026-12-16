import { Bounds, GizmoHelper, GizmoViewport, OrbitControls, useBounds } from '@react-three/drei'
import { Canvas, useLoader } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import * as THREE from 'three'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

// What the 3D view reads of a plan (lamina/core/plan.py): every slice's pieces, each a set of flat facets. A facet is
// polygons in its own 2D frame (rings: the outline, then its holes) and M, the 4×4 that puts that frame in the model.
type Ring = [number, number][]
type Facet = { M: number[][]; rings: Ring[][]; t?: number }
type Piece = { label: string; facets: Facet[] }
type Slice = { label: string; group: string; thickness: number; errors: unknown[]; pieces: Piece[] }
export type Plan3D = { slices: Slice[]; bbox: number[]; clip?: [number[], number[]] }

// a family's colour (the old page's, js/catalog.js); the families in STRIPED are striped too, so two families differ
// by pattern and not by colour alone
const COLORS: Record<string, number> = { X: 0xd9a760, Y: 0x7fb0d9, Z: 0xcc79a7, S: 0xd9c080, R: 0x8fd08f, C: 0x0072b2, F: 0xc9a0e0, J: 0xf0c060, P: 0x9a9a9a, B: 0x4fd1ff, W: 0x0072b2 }
const STRIPED = 'CYJZ'
const BAD = 0xff5555

const stripes = (turn: number) => {
  const c = document.createElement('canvas'); c.width = c.height = 16
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, 16, 16); g.fillStyle = '#555'; g.fillRect(0, 0, 16, 8)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.rotation = turn
  return t
}
const STRIPES = stripes(Math.PI / 4), ACROSS = stripes(-Math.PI / 4)   // the band lattice's third family runs the other way

const matrix = (M: number[][]) => new THREE.Matrix4().set(...(M.flat() as Parameters<THREE.Matrix4['set']>))
const shape = ([outer, ...holes]: Ring[]) => {
  const s = new THREE.Shape(outer.map(([x, y]) => new THREE.Vector2(x, y)))
  for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))))
  return s
}

// One solid per piece: its facets extruded through the sheet's thickness, centred on their plane, and merged.
// shortcut: a printed panel's grooved edges (facet.bevel) and its paper panes are drawn as plain solids; the old page
// draws them in layers (js/scene.js). Do that when the 3D view shows folding.
function pieceGeometry(slice: Slice, piece: Piece) {
  const parts: THREE.BufferGeometry[] = []
  for (const f of piece.facets) {
    const t = f.t || slice.thickness, M = matrix(f.M)
    for (const polygon of f.rings) {
      if (polygon[0]?.length < 3) continue
      const g = new THREE.ExtrudeGeometry(shape(polygon), { depth: t, bevelEnabled: false })
      g.translate(0, 0, -t / 2); g.applyMatrix4(M); parts.push(g)
    }
  }
  if (!parts.length) return null
  const merged = parts.length === 1 ? parts[0] : mergeGeometries(parts)
  if (parts.length > 1) parts.forEach(g => g.dispose())
  return merged
}

type Part = { key: string; geometry: THREE.BufferGeometry; group: string; bad: boolean }

function Parts({ plan }: { plan: Plan3D }) {
  const parts = useMemo(() => {
    const out: Part[] = []
    for (const s of plan.slices) for (const p of s.pieces) {
      const geometry = pieceGeometry(s, p)
      if (geometry) out.push({ key: `${s.label}/${p.label}`, geometry, group: s.group, bad: s.errors.length > 0 })
    }
    return out
  }, [plan])
  useEffect(() => () => parts.forEach(p => p.geometry.dispose()), [parts])
  useEffect(() => { for (const t of [STRIPES, ACROSS]) t.repeat.setScalar(20 / Math.max(...plan.bbox)) }, [plan])   // about 20 stripes across the model
  return (
    <group>
      {parts.map(p => (
        <mesh key={p.key} geometry={p.geometry} name={p.key}>
          <meshStandardMaterial color={p.bad ? BAD : COLORS[p.group] ?? 0xaaaaaa} roughness={0.7} metalness={0.05}
            map={p.bad ? null : p.group === 'Z' ? ACROSS : STRIPED.includes(p.group) ? STRIPES : null}
            polygonOffset={p.bad} polygonOffsetFactor={1} polygonOffsetUnits={1} />
          {/* a part with errors is red and netted: red alone is lost on a colour-blind eye */}
          {p.bad && <mesh geometry={p.geometry} raycast={() => null}><meshBasicMaterial color={0x111111} wireframe /></mesh>}
        </mesh>
      ))}
    </group>
  )
}

// The model the parts were cut from, see-through behind them; a plaque's is cut at the plate's front face (plan.clip).
function Ghost({ url, clip, onLoad }: { url: string; clip?: Plan3D['clip']; onLoad: (url: string) => void }) {
  const stl = useLoader(STLLoader, url)
  useEffect(() => onLoad(url), [url, onLoad])
  const geometry = useMemo(() => toCreasedNormals(stl, Math.PI / 6), [stl])   // shaded smooth across the triangles, a corner kept a corner
  const planes = useMemo(() => clip ? [new THREE.Plane(new THREE.Vector3(...clip[1]), -new THREE.Vector3(...clip[0]).dot(new THREE.Vector3(...clip[1])))] : [], [clip])
  return (
    <mesh geometry={geometry} raycast={() => null}>
      <meshStandardMaterial color={0x8899aa} transparent opacity={0.18} depthWrite={false} clippingPlanes={planes} />
    </mesh>
  )
}

// Frames the model when another one is opened, once there is something of it to frame (its mesh, then its parts: they
// arrive one after the other); a new slice of the same model leaves the camera where you put it.
function Fit({ what }: { what: string }) {
  const bounds = useBounds()
  useEffect(() => { bounds.refresh().clip().fit() }, [what, bounds])
  return null
}

export function Viewer3D({ plan, model, showModel }: { plan: Plan3D | null; model?: string; showModel: boolean }) {
  const { t } = useTranslation()
  const id = model?.replace(/\?.*$/, '') ?? ''       // the model's file, not this slice's version of it
  const [loaded, setLoaded] = useState('')             // the mesh last loaded
  const shown = [plan?.slices.length ? 'parts' : '', loaded.replace(/\?.*$/, '') === id ? 'model' : ''].join()
  return (
    <Canvas frameloop="demand" gl={{ antialias: true, localClippingEnabled: true }} aria-label={t('view3d')} role="img"
      camera={{ up: [0, 0, 1], position: [300, -400, 250], fov: 40, near: 1, far: 100000 }}>
      <color attach="background" args={['#141517']} />
      <hemisphereLight args={[0xffffff, 0x334455, 1.1]} />
      <directionalLight position={[1, -1, 2]} intensity={1.2} />
      <Bounds margin={1.2} maxDuration={matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 0.4}>
        <Fit what={`${id}|${shown}`} />
        {plan && <Parts plan={plan} />}
        {model && showModel && <Suspense fallback={null}><Ghost url={model} clip={plan?.clip} onLoad={setLoaded} /></Suspense>}
      </Bounds>
      <OrbitControls makeDefault enableDamping zoomToCursor />
      <GizmoHelper alignment="top-right" margin={[64, 64]}>
        <GizmoViewport axisColors={['#ff5c5c', '#5cff7a', '#5c9cff']} labelColor="#141517" />
      </GizmoHelper>
    </Canvas>
  )
}
