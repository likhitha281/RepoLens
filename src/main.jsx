import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import RepoLens from './RepoLens'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <RepoLens />
  </StrictMode>
)