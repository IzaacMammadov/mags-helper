import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import '@fontsource-variable/public-sans'
import './index.css'

import App from './App.tsx'
import { loadAll } from './offences'
import { withTables } from './tables'

loadAll()

const root = createRoot(document.getElementById('root')!)
void withTables(() =>
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
)
