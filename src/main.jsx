import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { focusManager } from '@tanstack/react-query'
import './index.css'
import App from './App.jsx'

focusManager.setEventListener((notify) => {
  const onFocus = () => notify()
  window.addEventListener('focus', onFocus)
  document.addEventListener('visibilitychange', onFocus)
  return () => {
    window.removeEventListener('focus', onFocus)
    document.removeEventListener('visibilitychange', onFocus)
  }
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
