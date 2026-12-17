import { createContext, useContext } from 'react'
import type { Unit } from './units'

// the unit lengths are shown in: the `units` setting, given by the page to every field and panel under it
export const UnitContext = createContext<Unit>('mm')
export const useUnit = () => useContext(UnitContext)
