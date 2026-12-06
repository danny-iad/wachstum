import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './styles.css'

// Rücksprung aus dem Bestätigungslink von Supabase: Token im Hash stören den HashRouter.
if (/access_token=|error_description=/.test(location.hash)) history.replaceState(null, '', location.pathname)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
