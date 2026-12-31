import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import Preview from './Preview.jsx'
import '../../src/index.css'
import './preview.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Preview params={new URLSearchParams(location.search)} />
  </StrictMode>,
)
