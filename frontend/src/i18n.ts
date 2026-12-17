import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { say, type Said } from '@/lib/say'
import en from '@/locales/en.json'
import it from '@/locales/it.json'

// The page's own words (src/locales) go through i18next. The repo's catalogues (i18n/*.json) are read as they are:
// their keys hold dots ("stacked.thickness.label") and their message templates are Python's, not i18next's.
export const LANGUAGES = { en: 'English', it: 'Italiano' } as const
export type Language = keyof typeof LANGUAGES
type Catalogue = { ui: Record<string, string>; messages: Record<string, string> }
// a catalogue is a quarter of a megabyte: only the language on show is fetched, when it is first shown
const FETCH: Record<Language, () => Promise<{ default: Catalogue }>> = {
  en: () => import('../../i18n/en.json'), it: () => import('../../i18n/it.json'),
}
const CATALOGUES: Partial<Record<Language, Catalogue>> = {}
export const loadCatalogue = async (l: Language) => { CATALOGUES[l] ??= (await FETCH[l]()).default }

const asked = localStorage.getItem('lang') ?? navigator.language.slice(0, 2)
const lng: Language = asked in LANGUAGES ? (asked as Language) : 'en'
document.documentElement.lang = lng

export const ready = loadCatalogue(lng)   // the page is drawn once its language's catalogue is here

i18n.use(initReactI18next).init({
  lng,
  fallbackLng: 'en',
  resources: { en: { translation: en }, it: { translation: it } },
  interpolation: { escapeValue: false },   // React escapes
})

export async function setLanguage(l: Language) {
  await loadCatalogue(l)
  localStorage.setItem('lang', l)
  document.documentElement.lang = l
  i18n.changeLanguage(l)
}

const lookup = (part: 'ui' | 'messages', key: string): string | undefined =>
  CATALOGUES[i18n.language as Language]?.[part][key]

/** A catalogue text by its key, in the page's language (every catalogue has every key: tests/test_i18n.py), else `fallback`. */
export const ui = (key: string, fallback = '') => lookup('ui', key) ?? fallback

/** A sentence of the plan in the page's language: from its code when it has one, else the server's English. */
export const sentence = (text: string, said?: Said) => (said ? say(said, c => lookup('messages', c) ?? text) : text)

export default i18n
