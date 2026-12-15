// Carte de la flotte en direct (maquette « Carte »).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MapContainer, Marker, Polyline, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import MapBaseLayer from '../../components/MapBaseLayer'
import fleetApi from '../../lib/fleetApi'
import {
  C, TONES, ICONS, Icon, Pill, Card, Label, PageHeader, Btn, LinkBtn, Loading, ErrorBox, Empty,
  ago, telHref, waHref, errMsg, useOnFleetAlert,
} from './fleetUi'

const DAKAR_CENTER = [14.6937, -17.4441]
const COLORS = { available: '#12A36E', busy: '#00B4D8', offline: '#9AA9B6', sos: '#C0262D' }
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]))

function stateOf(d) {
  if (d.sos) return 'sos'
  if (d.currentOrder) return 'busy'
  if (d.isAvailable) return 'available'
  return 'offline'
}

function driverIcon(d, selected) {
  const st = stateOf(d)
  const c = COLORS[st]
  const size = selected || st === 'busy' || st === 'sos' ? 44 : 38
  const label = `${esc((d.name ?? '').split(/\s+/)[0] || 'Coursier')}${st === 'busy' ? ' · en course' : st === 'sos' ? ' · SOS' : ''}`
  const tagBg = st === 'busy' ? '#0077B6' : st === 'sos' ? '#C0262D' : '#FFFFFF'
  const tagFg = st === 'busy' || st === 'sos' ? '#FFFFFF' : st === 'offline' ? '#4A5A6A' : '#03045E'
  return L.divIcon({
    className: '',
    html: `<div style="display:flex;flex-direction:column;align-items:center;gap:6px;transform:translate(-50%,-100%);position:absolute;left:0;top:0;font-family:Montserrat,system-ui,sans-serif">
      <span style="padding:6px 10px;border-radius:10px;background:${tagBg};color:${tagFg};font-size:12px;font-weight:700;white-space:nowrap;box-shadow:0 4px 12px rgba(3,4,94,.14)">${label}</span>
      <span style="width:${size}px;height:${size}px;border-radius:50%;background:${c};border:4px solid #fff;box-sizing:border-box;box-shadow:${st === 'busy' ? '0 0 0 10px rgba(0,180,216,.18)' : st === 'sos' ? '0 0 0 12px rgba(248,113,113,.3)' : '0 6px 16px rgba(3,4,94,.2)'}"></span>
    </div>`,
    iconSize: [0, 0],
  })
}

const pointIcon = (color) => L.divIcon({
  className: '',
  html: `<span style="position:absolute;left:-9px;top:-9px;width:18px;height:18px;border-radius:4px;background:${color};border:3px solid #fff;transform:rotate(45deg);box-shadow:0 2px 6px rgba(3,4,94,.25)"></span>`,
  iconSize: [0, 0],
})
const PICKUP = pointIcon('#0077B6')
const DROPOFF = pointIcon('#03045E')

function FitAll({ points, trigger }) {
  const map = useMap()
  useEffect(() => {
    if (!points.length) return
    map.fitBounds(L.latLngBounds(points), { padding: [60, 60], maxZoom: 15 })
  }, [trigger]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}
function FlyTo({ target }) {
  const map = useMap()
  useEffect(() => { if (target) map.flyTo(target, Math.max(map.getZoom(), 15), { duration: .6 }) }, [target, map])
  return null
}

export default function FleetMap() {
  const [drivers, setDrivers] = useState(null)
  const [error, setError] = useState('')
  const [updatedAt, setUpdatedAt] = useState(null)
  const [selected, setSelected] = useState(null)
  const [fit, setFit] = useState(0)
  const first = useRef(true)

  const load = useCallback(async () => {
    try {
      const { data } = await fleetApi.get('/chefs-de-flotte/me/drivers/live')
      setDrivers(Array.isArray(data) ? data : (data?.drivers ?? []))
      setUpdatedAt(new Date()); setError('')
      if (first.current) { first.current = false; setFit(f => f + 1) }
    } catch (e) {
      setError(e?.response?.data?.code === 'CHEF_NOT_ACTIVE' ? 'La carte s’ouvre quand DEM a validé votre compte chef de flotte.' : errMsg(e, 'Carte indisponible. Vérifiez votre connexion.'))
      setDrivers(d => d ?? [])
    }
  }, [])

  useEffect(() => {
    load()
    const t = setInterval(load, 15000)
    return () => clearInterval(t)
  }, [load])
  useOnFleetAlert(load)

  const list = useMemo(() => {
    const rank = { sos: 0, busy: 1, available: 2, offline: 3 }
    return [...(drivers ?? [])].sort((a, b) => rank[stateOf(a)] - rank[stateOf(b)])
  }, [drivers])
  const located = list.filter(d => d.latitude != null && d.longitude != null)
  const counts = { available: 0, busy: 0, offline: 0 }
  for (const d of list) { const s = stateOf(d); counts[s === 'sos' ? 'busy' : s]++ }
  const points = located.map(d => [d.latitude, d.longitude])
  const sel = list.find(d => d.id === selected) ?? list.find(d => d.currentOrder || d.sos) ?? null
  const target = selected && sel?.latitude != null ? [sel.latitude, sel.longitude] : null
  const o = sel?.currentOrder

  return (
    <>
      <PageHeader eyebrow={updatedAt ? `En direct · mis à jour ${ago(updatedAt)}` : 'En direct'} title="Carte">
        <Pill tone="green" size={13}>{counts.available} disponible{counts.available > 1 ? 's' : ''}</Pill>
        <Pill tone="blue" size={13}>{counts.busy} en course</Pill>
        <Pill tone="grey" size={13}>{counts.offline} hors ligne</Pill>
      </PageHeader>
      {error && <ErrorBox onRetry={load}>{error}</ErrorBox>}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'stretch' }}>
        <div role="region" aria-label="Carte de vos coursiers" style={{ flex: '3 1 560px', minWidth: 0, height: 'min(720px, 75vh)', minHeight: 380, position: 'relative', overflow: 'hidden', borderRadius: 24, border: '1px solid #D5EEF6', background: C.soft }}>
          {drivers === null ? <Loading label="Chargement de la carte…" /> : (
            <MapContainer center={DAKAR_CENTER} zoom={12} style={{ width: '100%', height: '100%' }} zoomControl={false}>
              <MapBaseLayer />
              <FitAll points={points} trigger={fit} />
              <FlyTo target={target} />
              {located.map(d => (
                <Marker key={d.id} position={[d.latitude, d.longitude]} icon={driverIcon(d, d.id === sel?.id)} eventHandlers={{ click: () => setSelected(d.id) }} zIndexOffset={d.sos ? 1000 : d.currentOrder ? 500 : 0} />
              ))}
              {o?.pickupLatitude != null && <Marker position={[o.pickupLatitude, o.pickupLongitude]} icon={PICKUP} />}
              {o?.deliveryLatitude != null && <Marker position={[o.deliveryLatitude, o.deliveryLongitude]} icon={DROPOFF} />}
              {o?.pickupLatitude != null && o?.deliveryLatitude != null && (
                <Polyline positions={[[o.pickupLatitude, o.pickupLongitude], [o.deliveryLatitude, o.deliveryLongitude]]} pathOptions={{ color: C.turquoise, weight: 4, dashArray: '8 8' }} />
              )}
            </MapContainer>
          )}
          <div style={{ position: 'absolute', right: 16, bottom: 16, zIndex: 500 }}>
            <Btn variant="ghost" h={48} aria-label="Recentrer sur ma flotte" onClick={() => { setSelected(null); setFit(f => f + 1) }} style={{ width: 48, padding: 0, background: '#FFFFFF' }}>
              <Icon d={ICONS.target} size={22} color={C.navy} />
            </Btn>
          </div>
        </div>

        <Card as="aside" aria-label="Coursiers sur la carte" style={{ flex: '1 1 300px', borderRadius: 24, padding: 20, gap: 12 }}>
          <Label>Vos coursiers</Label>
          {list.length === 0 && drivers !== null && <Empty title="Aucun coursier validé" text="Vos coursiers apparaissent ici dès que DEM les a validés." />}
          {sel && (
            <div style={{ padding: 14, borderRadius: 16, background: sel.sos ? TONES.red.soft : C.soft2, border: `1px solid ${sel.sos ? TONES.red.line : '#CDEBF4'}`, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ fontWeight: 700, fontSize: 14 }}>{sel.name ?? sel.phone}</span>
                <Pill tone={sel.sos ? 'red' : sel.currentOrder ? 'blue' : sel.isAvailable ? 'green' : 'grey'}>{sel.sos ? 'SOS' : sel.currentOrder ? 'En course' : sel.isAvailable ? 'Disponible' : 'Hors ligne'}</Pill>
              </div>
              <span style={{ fontSize: 13, color: C.muted }}>
                {[sel.moto?.plate, o ? `${o.pickupArea ?? 'Départ'} → ${o.dropoffArea ?? 'Arrivée'}` : null, sel.locationAt || sel.lastSeenAt ? `position ${ago(sel.locationAt ?? sel.lastSeenAt)}` : 'pas de position'].filter(Boolean).join(' · ')}
              </span>
              {sel.phone && (
                <div style={{ display: 'flex', gap: 8 }}>
                  <LinkBtn href={telHref(sel.phone)} variant={sel.sos ? 'sos' : 'outline'} style={{ flex: 1 }}>Appeler</LinkBtn>
                  <LinkBtn href={waHref(sel.phone)} variant={sel.sos ? 'danger' : 'outline'} style={{ flex: 1 }}>WhatsApp</LinkBtn>
                </div>
              )}
            </div>
          )}
          {list.filter(d => d.id !== sel?.id).map((d, i, arr) => {
            const s = stateOf(d)
            return (
              <button key={d.id} type="button" onClick={() => setSelected(d.id)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '12px 4px', border: 'none', borderBottom: i < arr.length - 1 ? `1px solid ${C.line2}` : 'none', background: 'none', cursor: 'pointer', color: C.navy, textAlign: 'left' }}>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                  <span style={{ fontWeight: 700, fontSize: 14 }}>{d.name ?? d.phone}</span>
                  {d.latitude == null && <span style={{ fontSize: 12, color: C.muted }}>pas de position</span>}
                </span>
                <Pill tone={s === 'sos' ? 'red' : s === 'busy' ? 'blue' : s === 'available' ? 'green' : 'grey'}>{s === 'sos' ? 'SOS' : s === 'busy' ? 'En course' : s === 'available' ? 'Disponible' : 'Hors ligne'}</Pill>
              </button>
            )
          })}
        </Card>
      </div>
    </>
  )
}
