import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { registerSW } from 'virtual:pwa-register'
import { iniciarNube } from './data/nube'
import { cobroActual } from './data/db'
import { AJUSTE_POR_COBRO, fijarAjusteApertura } from './engine/reportes'

fijarAjusteApertura(AJUSTE_POR_COBRO[cobroActual()] ?? 0)

iniciarNube()

// Carga sola la versión nueva cuando se publica.
registerSW({ immediate: true, onNeedRefresh() { location.reload() } })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
