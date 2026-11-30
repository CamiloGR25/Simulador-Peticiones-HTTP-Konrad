import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/konrad.css'
import './styles/simulador.css'
import { Simulador } from '@/konrad'
import contenido from './contenido'

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <Simulador cfg={contenido} />
  </StrictMode>,
)
