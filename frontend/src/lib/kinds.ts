import { CircleX, Info, TriangleAlert } from 'lucide-react'

// each kind of message: its icon and its colour, the most serious first
export const KINDS = [['errors', CircleX, 'text-destructive'], ['warnings', TriangleAlert, 'text-warning'], ['notes', Info, 'text-muted-foreground']] as const
