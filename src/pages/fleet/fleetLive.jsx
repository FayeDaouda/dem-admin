// Temps réel de l'Espace flotte, comme l'app (fleet_live.dart) : socket
// `fleet:alert` { type, driverId, incidentId? } envoyé au chef (SOS, coursier
// introuvable, suspension, document refusé, assurance, dette, moto…).
// Chaque alerte relance le compteur du menu, la liste des SOS ouverts et
// prévient les pages ouvertes (événement fenêtre « dem:fleet-alert »).
// Filet de sécurité : relecture toutes les 30 s (socket coupé, onglet en veille).
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import fleetApi from '../../lib/fleetApi'
import { useFleetAuth } from '../../contexts/FleetAuthContext'

const FleetLiveContext = createContext({ alertsCount: 0, sos: [], stats: null, refresh: () => {} })

export function FleetLiveProvider({ children }) {
  const { fleetUser } = useFleetAuth()
  const [alertsCount, setAlertsCount] = useState(0)
  const [stats, setStats] = useState(null)
  const [sos, setSos] = useState([])
  const busy = useRef(false)

  const refresh = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    try {
      const [s, live] = await Promise.allSettled([
        fleetApi.get('/chefs-de-flotte/me/stats'),
        fleetApi.get('/chefs-de-flotte/me/drivers/live'), // 403 tant que DEM n'a pas validé le chef
      ])
      if (s.status === 'fulfilled') { setStats(s.value.data); setAlertsCount(s.value.data?.alertsCount ?? 0) }
      if (live.status === 'fulfilled') setSos((live.value.data ?? []).filter(d => d.sos))
    } finally { busy.current = false }
  }, [])

  useEffect(() => {
    if (!fleetUser) return undefined
    refresh()
    const timer = setInterval(refresh, 30_000)
    const onVisible = () => { if (!document.hidden) refresh() }
    document.addEventListener('visibilitychange', onVisible)

    const url = import.meta.env.VITE_API_URL ?? 'http://localhost:3000'
    const socket = io(url, {
      auth: cb => cb({ token: localStorage.getItem('dem_fleet_token') }),
      transports: ['websocket'],
    })
    socket.on('fleet:alert', (payload) => {
      refresh()
      window.dispatchEvent(new CustomEvent('dem:fleet-alert', { detail: payload ?? {} }))
    })
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      socket.removeAllListeners()
      socket.disconnect()
    }
  }, [fleetUser, refresh])

  return (
    <FleetLiveContext.Provider value={{ alertsCount, sos, stats, refresh }}>
      {children}
    </FleetLiveContext.Provider>
  )
}

export const useFleetLive = () => useContext(FleetLiveContext)
