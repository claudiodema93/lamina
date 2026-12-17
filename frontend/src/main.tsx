import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { ready } from './i18n'
import App from './App.tsx'
import { TooltipProvider } from '@/components/ui/tooltip'

ready.then(() => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TooltipProvider><App /></TooltipProvider>
  </StrictMode>,
))
