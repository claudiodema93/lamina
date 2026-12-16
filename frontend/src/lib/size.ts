// The size boxes read along the view's axes: box x shows the model dimension that lies along x once the model is stood
// up (up_axis) and turned (rotate), and a number typed there goes to that dimension, which is what `size` holds
// (web/static/js/form.js sizeAxes). shortcut: a turn that is not a quarter turn takes the nearest axis, as there.
type M3 = number[][]
const UP: Record<string, M3> = { z: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], x: [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], y: [[0, -1, 0], [0, 0, 1], [-1, 0, 0]] }
const mul = (a: M3, b: M3) => a.map(r => b[0].map((_, j) => r.reduce((s, x, k) => s + x * b[k][j], 0)))

export function sizeAxes(up: string, rotate: number[]): number[] {
  const [x, y, z] = rotate.map(d => (d * Math.PI) / 180), c = Math.cos, s = Math.sin
  const Rx = [[1, 0, 0], [0, c(x), -s(x)], [0, s(x), c(x)]], Ry = [[c(y), 0, s(y)], [0, 1, 0], [-s(y), 0, c(y)]], Rz = [[c(z), -s(z), 0], [s(z), c(z), 0], [0, 0, 1]]
  const u = UP[up] ?? UP.z, B = [0, 1, 2].map(r => [0, 1, 2].map(col => u[col][r]))   // the basis' vectors as columns
  const M = mul(mul(mul(Rz, Ry), Rx), B)                                                 // three.js Euler 'ZYX': Rz·Ry·Rx
  return [0, 1, 2].map(j => [0, 1, 2].reduce((a, i) => (Math.abs(M[j][i]) > Math.abs(M[j][a]) ? i : a), 0))
}
