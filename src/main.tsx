import { createRoot } from 'react-dom/client'
import '@fontsource/fusion-pixel-12px-proportional-sc'
import './ui/base.css'
import './ui/hud.css'
import './world/world.css'
import './ui/panels.css'
import App from './App'
createRoot(document.getElementById('root')!).render(<App />)
