// The lights of lib/light.ts on the 3D view: each light with its bright source, in a room whose floor, walls and
// ceiling catch its light and the shadows the parts throw (the original page's js/light.js). Off, nothing of it is on
// the scene and the view is as without it.
// shortcut: three.js's own soft shadows (PCF, the blur set by the source's size) stand in for the original page's
// contact-hardening ones, which patched a shadow shader that three.js has since rewritten; port them if the look matters
import { TransformControls } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { aimOf, FLOOR, type Lamp, type Light, listOf, roomBox, roomOf, setLight, spotGain, WALLS } from '@/lib/light'
import { matrix, type Plan } from '@/lib/plan'

// the parts' box, every part shown or not (the room stays put while the steps run), from the plan's own outlines
export function planBox(plan: Plan) {
  const b = new THREE.Box3(), v = new THREE.Vector3()
  for (const s of plan.slices) if (s.group !== 'B') for (const pc of s.pieces) for (const f of pc.facets) {
    const M = matrix(f.M)
    for (const poly of f.rings) for (const [x, y] of poly[0] ?? []) b.expandByPoint(v.set(x, y, 0).applyMatrix4(M))
  }
  return b
}

const glow = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64
  const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.15, 'rgba(255,255,255,.4)'); r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r; g.fillRect(0, 0, 64, 64)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
})()

// pick: the light the Light panel has picked, given arrows to drag it by (null: none); setLamp takes where it went
export function Lamp3D({ plan, lamp, pick = null, setLamp }: { plan: Plan; lamp: Lamp; pick?: number | null; setLamp?: (l: Lamp) => void }) {
  const gl = useThree(s => s.gl), invalidate = useThree(s => s.invalidate)
  const box = useMemo(() => planBox(plan), [plan])
  const handle = useMemo(() => new THREE.Object3D(), [])   // what the arrows move: the picked light's place
  // the renderer while the light is on: shadows, and a tone map that keeps a bright inside from clipping to flat colour
  useEffect(() => {
    const was = [gl.toneMapping, gl.toneMappingExposure] as const
    gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.toneMapping = THREE.AgXToneMapping; gl.toneMappingExposure = 1.5
    invalidate()
    return () => { gl.shadowMap.enabled = false; [gl.toneMapping, gl.toneMappingExposure] = was; invalidate() }
  }, [gl, invalidate])
  if (box.isEmpty()) return null
  const c = box.getCenter(new THREE.Vector3()), S = box.getSize(new THREE.Vector3()), r = S.length(), O = new THREE.Vector3(c.x, c.y, box.min.z)
  const list = listOf(lamp, S.z), room = roomOf(lamp), { half, high, K, far } = roomBox(list, room, r)
  const small = list.filter(l => l.on && l.kind === 'bulb').length > 2
  const held = pick !== null && setLamp && list[pick]?.on ? pick : null
  if (held !== null) handle.position.copy(O).add(new THREE.Vector3(...list[held].pos))
  const moved = () => {                                   // where the arrows took it, to a tenth of a mm, from the floor's middle
    const p = handle.position.clone().sub(O), pos = [p.x, p.y, Math.max(0, p.z)].map(v => Math.round(v * 10) / 10) as Light['pos']
    setLamp!({ ...lamp, lights: setLight(list, held!, 'pos', pos, S.z) })
  }
  const wall = new THREE.Color(WALLS[room.walls]), floor = room.floor === 'walls' ? wall.clone().multiplyScalar(0.85) : new THREE.Color(FLOOR[room.floor]!)
  return (
    <group>
      <hemisphereLight args={[0xffd6a8, 0x5a4a3c, room.back / 100]} position={[0, 0, 1]} />
      {list.map((l, i) => {
        if (!l.on) return null
        const P = O.clone().add(new THREE.Vector3(...l.pos)), R = l.size / 2
        const radius = THREE.MathUtils.clamp(R / r * 40, 1, 8)   // a bigger source, a softer edge
        const source = <>
          <mesh position={P} scale={R}><sphereGeometry args={[1, 24, 16]} /><meshBasicMaterial color={0xfff6e8} toneMapped={false} /></mesh>
          <sprite position={P} scale={R * 3 + r * 0.06}><spriteMaterial map={glow} color={l.color} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} /></sprite>
        </>
        if (l.kind === 'bulb') return (
          <group key={i}>
            <pointLight ref={o => o?.shadow.camera.updateProjectionMatrix()} position={P} color={l.color} intensity={K * l.lm} decay={2} castShadow
              shadow-mapSize={[small ? 512 : 1024, small ? 512 : 1024]} shadow-bias={-0.001} shadow-normalBias={0.3} shadow-radius={radius} shadow-camera-far={far} />
            {source}
          </group>)
        const a = Math.min(l.angle, 170) * Math.PI / 360
        const A = l.aim === 'middle' && P.distanceTo(c) > 1 ? c.clone() : P.clone().add(l.aim === 'free' ? new THREE.Vector3(...aimOf(l)) : new THREE.Vector3(0, 0, l.aim === 'down' ? -1 : 1))
        return (
          <group key={i}>
            <Spot P={P} A={A} color={l.color} intensity={K * l.lm * spotGain(l.angle)} angle={a} penumbra={l.soft / 100} far={far} radius={radius} />
            {source}
          </group>)
      })}
      {held !== null && <>
        <primitive object={handle} />
        <TransformControls object={handle} mode="translate" size={0.7} onObjectChange={moved} />
      </>}
      {room.show && (
        <mesh position={[c.x, c.y, box.min.z - r * 0.002 + high / 2]} scale={[half * 2, half * 2, high]} receiveShadow>
          <boxGeometry />
          {/* faces +x −x +y −y, ceiling, floor; drawn from the inside, so a wall between the camera and the model is not drawn */}
          {[0, 1, 2, 3, 4, 5].map(k => <meshStandardMaterial key={k} attach={`material-${k}`} color={k === 5 ? floor : wall} roughness={k === 5 ? 0.9 : 0.95} side={THREE.BackSide} />)}
        </mesh>
      )}
    </group>
  )
}

// a spot and what it points at: the target is an object of the scene, placed where the light aims
function Spot({ P, A, color, intensity, angle, penumbra, far, radius }: { P: THREE.Vector3; A: THREE.Vector3; color: string; intensity: number; angle: number; penumbra: number; far: number; radius: number }) {
  const target = useMemo(() => new THREE.Object3D(), [])
  target.position.copy(A); target.updateMatrixWorld()
  return (
    <>
      <primitive object={target} />
      <spotLight ref={o => o?.shadow.camera.updateProjectionMatrix()} position={P} target={target} color={color} intensity={intensity} angle={angle} penumbra={penumbra} decay={2} castShadow
        shadow-mapSize={[2048, 2048]} shadow-bias={-0.0002} shadow-normalBias={0.3} shadow-radius={radius} shadow-camera-near={far * 0.005} shadow-camera-far={far} />
    </>
  )
}
