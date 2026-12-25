import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import '@fontsource-variable/public-sans'
import './index.css'

import App from './App.tsx'
import { loadAll } from './offences'

loadAll()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
