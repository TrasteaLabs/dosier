import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './core/ui/fonts.css'
import './core/ui/symbols/symbols.css'
import './core/ui/tokens.css'
import './core/ui/base.css'
import './core/ui/cristal.css'
import './core/ui/components.css'
import './app/screens.css'
import { syncSystemBars } from './core/theme/systemBars'
import { watchTextScale } from './core/ui/textScale'
import App from './app/App'

syncSystemBars()
watchTextScale()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
