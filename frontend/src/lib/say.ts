// A coded sentence of the plan ({code, params}, lamina/core/messages.py) said in the page's language. The templates
// are Python format strings, `{name}` or `{name:spec}`, and the numbers are written as Python writes them, in every
// language: the same digits, rounding and decimal point as the English text the server says.

export type Said = { code: string; params: Record<string, unknown> }

const SEP: Record<string, string> = { list: '; ', items: ', ' }   // a list param's sentences, by its name's ending
const isSaid = (v: unknown): v is Said => typeof v === 'object' && v !== null && 'code' in v && 'params' in v

// |v| rounded to n decimals (n < 0 rounds to tens, hundreds…) as Python does: on the float's exact value, a tie to
// even. Returns the integer q, the value being q / 10^n. toFixed(100) is that exact value for |v| < 1e21.
function round(v: number, n: number): bigint {
  // eslint-disable-next-line number-arg-out-of-range -- toFixed takes up to 100 since ES2018
  const N = BigInt(Math.abs(v).toFixed(100).replace('.', '')), d = 10n ** BigInt(100 - n), half = d / 2n
  let q = N / d
  const r = N % d
  if (r > half || (r === half && q % 2n === 1n)) q++
  return q
}
const fixed = (q: bigint, n: number) => {
  if (n <= 0) return (q * 10n ** BigInt(-n)).toString()
  const s = q.toString().padStart(n + 1, '0')
  return `${s.slice(0, -n)}.${s.slice(-n)}`
}

// The format specs the templates use: '', g, .Ng, .Nf, +.Nf, .N%.
export function number(v: number, spec: string): string {
  const m = /^(\+)?(?:\.(\d+))?([fg%])?$/.exec(spec)
  // shortcut: '' is JSON's number, so a float that is whole (6.0) reads "6" where Python says "6.0"; the templates give
  // lengths a spec, so only counts take ''. Past 1e21 too, the number is JavaScript's.
  if (!m || !m[3] || !Number.isFinite(v) || Math.abs(v) >= 1e21) return String(v)
  const [, plus, digits, type] = m
  let p = digits === undefined ? 6 : +digits, body: string
  if (type === '%') { v *= 100; body = fixed(round(v, p), p) + '%' }
  else if (type === 'f') body = fixed(round(v, p), p)
  else {                                                    // g: p significant digits, trailing zeros dropped
    p = Math.max(p, 1)
    const strip = (s: string) => s.includes('.') ? s.replace(/\.?0+$/, '') : s
    if (v === 0) body = '0'
    else {
      let exp = Math.floor(Math.log10(Math.abs(v)))
      if (Math.abs(v) < 10 ** exp) exp--                      // log10 a hair off at a power of ten
      if (Math.abs(v) >= 10 ** (exp + 1)) exp++
      let q = round(v, p - 1 - exp)
      if (q >= 10n ** BigInt(p)) { exp++; q = round(v, p - 1 - exp) }   // 9.9999 rounded up to 10
      if (exp >= -4 && exp < p) body = strip(fixed(q, p - 1 - exp))
      else body = `${strip(fixed(q, p - 1))}e${exp < 0 ? '-' : '+'}${String(Math.abs(exp)).padStart(2, '0')}`
    }
  }
  const negative = v < 0 || Object.is(v, -0)
  return (negative ? '-' : plus ? '+' : '') + body
}

// `template(code)` is the sentence's template in the page's language (the English one when it has none).
export function say(said: Said, template: (code: string) => string): string {
  const value = (v: unknown, spec: string): string =>
    isSaid(v) ? say(v, template) : typeof v === 'number' ? number(v, spec) : String(v ?? '')
  return template(said.code).replace(/\{(\w+)(?::([^}]*))?\}/g, (_, name: string, spec = '') => {
    const v = said.params[name], sep = SEP[name.split('_').pop()!]
    return sep && Array.isArray(v) ? v.map(x => value(x, spec)).join(sep) : value(v, spec)
  })
}
