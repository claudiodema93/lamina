import createClient from 'openapi-fetch'
import type { components, paths } from './schema'

export type Mode = components['schemas']['Mode']
export type Param = components['schemas']['Param']
export type SliceResult = components['schemas']['SliceResult']
export type Preset = components['schemas']['Preset']

// Relative, like the old page's `api/…`: the app works under any path, and where there is no server
// static/browser.js answers these same requests from Pyodide. `fetch` is looked up per call, so that shim wins.
export const api = createClient<paths>({ baseUrl: '.', fetch: (r: Request) => fetch(r) })

// This tab's id: its uploads, jobs and session on the server (the 32 hex digits client_dir accepts).
export const CLIENT: string = sessionStorage.client ??
  (sessionStorage.client = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''))

/** The error a request answered with, as one line. */
export const detail = (e: unknown, status?: number) =>
  typeof e === 'object' && e && 'detail' in e && typeof e.detail === 'string' ? e.detail : `HTTP ${status ?? '?'}`
