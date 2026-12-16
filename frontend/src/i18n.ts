import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import enCatalogue from '../../i18n/en.json'
import itCatalogue from '../../i18n/it.json'
import { say, type Said } from '@/lib/say'
import en from '@/locales/en.json'
import it from '@/locales/it.json'

// The page's own words (src/locales) go through i18next. The repo's catalogues (i18n/*.json) are read as they are:
// their keys hold dots ("stacked.thickness.label") and their message templates are Python's, not i18next's.
export const LANGUAGES = { en: 'English', it: 'Italiano' } as const
export type Language = keyof typeof LANGUAGES
const CATALOGUES: Record<Language, { ui: Record<string, string>; messages: Record<string, string> }> = { en: enCatalogue, it: itCatalogue }

const asked = localStorage.getItem('lang') ?? navigator.language.slice(0, 2)
const lng: Language = asked in LANGUAGES ? (asked as Language) : 'en'
document.documentElement.lang = lng

i18n.use(initReactI18next).init({
  lng,
  fallbackLng: 'en',
  resources: { en: { translation: en }, it: { translation: it } },
  interpolation: { escapeValue: false },   // React escapes
})

export function setLanguage(l: Language) {
  localStorage.setItem('lang', l)
  document.documentElement.lang = l
  i18n.changeLanguage(l)
}

const lookup = (part: 'ui' | 'messages', key: string): string | undefined =>
  CATALOGUES[i18n.language as Language]?.[part][key] ?? CATALOGUES.en[part][key]

/** A catalogue text by its key, in the page's language, else English, else `fallback`. */
export const ui = (key: string, fallback = '') => lookup('ui', key) ?? fallback

/** A sentence of the plan in the page's language: from its code when it has one, else the server's English. */
export const sentence = (text: string, said?: Said) => (said ? say(said, c => lookup('messages', c) ?? text) : text)

export default i18n
