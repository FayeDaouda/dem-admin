import { useEffect, useState } from 'react'
import api from './api'

// État du mode maintenance du Market (Super seul) : réglages et fenêtre
// ouverte. Composants : pages/MarketMaintenance.jsx.
export function useMarketMaintenance(enabled) {
  const [settings, setSettings] = useState(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!enabled) return undefined
    let alive = true
    api.get('/admin/market/maintenance').then(r => { if (alive) setSettings(r.data.settings) }, () => {})
    return () => { alive = false }
  }, [enabled])
  return { settings, setSettings, open, setOpen }
}
