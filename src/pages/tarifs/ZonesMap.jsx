import { useEffect, useMemo, useRef } from 'react'
import { MapContainer, Polygon, Marker, CircleMarker, Tooltip, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import MapBaseLayer from '../../components/MapBaseLayer'
import { ZONE_COLORS } from './shared'
import { round5 } from './geo'

// Carte des 13 zones (maquette lot 40, écran 2). Zone en modification :
// points orange à glisser ; petit point sur un trait = ajoute un point ;
// clic droit sur un point = le retire. Les points des zones voisines posés
// au même endroit (à ~30 m près) suivent : la frontière reste commune.

const LINK_DEG = 0.0003

const handle = L.divIcon({ className: '', iconSize: [16, 16], iconAnchor: [8, 8], html: '<div style="width:16px;height:16px;border-radius:50%;background:#fff;border:4px solid #f59e0b;box-sizing:border-box;box-shadow:0 1px 4px rgba(0,0,0,.35)"></div>' })
const midHandle = L.divIcon({ className: '', iconSize: [10, 10], iconAnchor: [5, 5], html: '<div style="width:10px;height:10px;border-radius:50%;background:rgba(245,158,11,.75);border:2px solid #fff;box-sizing:border-box"></div>' })
const pinIcon = L.divIcon({ className: '', iconSize: [26, 34], iconAnchor: [13, 32], html: '<svg width="26" height="34" viewBox="0 0 26 34"><path d="M13 1C6.4 1 1 6.2 1 12.8 1 22 13 33 13 33s12-11 12-20.2C25 6.2 19.6 1 13 1z" fill="#00b4d8" stroke="#fff" stroke-width="2.5"/><circle cx="13" cy="12.5" r="4.5" fill="#fff"/></svg>' })

function FitOnce({ zones }) {
  const map = useMap()
  const done = useRef(false)
  useEffect(() => {
    if (done.current || !zones?.length) return
    done.current = true
    map.fitBounds(L.latLngBounds(zones.flatMap(z => z.polygon)), { padding: [16, 16] })
  }, [map, zones])
  return null
}

function FlyTo({ target }) {
  const map = useMap()
  useEffect(() => { if (target) map.flyTo([target.lat, target.lng], Math.max(map.getZoom(), 14), { duration: 0.6 }) }, [map, target])
  return null
}

export default function ZonesMap({ zones, quartiers, editZoneId, onZonesChange, onSelectZone, tested, flyTarget, misplacedIdx, height = 560 }) {
  const dragLinks = useRef(null)
  const editIdx = zones.findIndex(z => z.id === editZoneId)
  const edit = editIdx >= 0 ? zones[editIdx] : null

  const mids = useMemo(() => {
    if (!edit) return []
    return edit.polygon.map((p, i) => {
      const q = edit.polygon[(i + 1) % edit.polygon.length]
      return { at: i + 1, lat: (p[0] + q[0]) / 2, lng: (p[1] + q[1]) / 2 }
    })
  }, [edit])

  const update = (fn) => onZonesChange(fn(zones.map(z => ({ ...z, polygon: z.polygon.map(p => [...p]) }))))

  function startDrag(vIdx) {
    const [lat, lng] = edit.polygon[vIdx]
    const links = []
    zones.forEach((z, zi) => {
      if (zi === editIdx) return
      z.polygon.forEach((p, pi) => { if (Math.abs(p[0] - lat) < LINK_DEG && Math.abs(p[1] - lng) < LINK_DEG) links.push([zi, pi]) })
    })
    dragLinks.current = links
  }

  function moveVertex(vIdx, latlng) {
    const pt = [round5(latlng.lat), round5(latlng.lng)]
    update(next => {
      next[editIdx].polygon[vIdx] = pt
      for (const [zi, pi] of dragLinks.current ?? []) next[zi].polygon[pi] = [...pt]
      return next
    })
  }

  function insertVertex(at, lat, lng) {
    update(next => { next[editIdx].polygon.splice(at, 0, [round5(lat), round5(lng)]); return next })
  }

  function removeVertex(vIdx) {
    if (edit.polygon.length <= 3) return
    update(next => { next[editIdx].polygon.splice(vIdx, 1); return next })
  }

  return (
    <div style={{ height, borderRadius: 12, overflow: 'hidden', border: '1px solid rgba(0,119,182,.12)' }}>
      <style>{'.dv-label{background:transparent;border:0;box-shadow:none;font:800 12px Inter,system-ui,sans-serif;color:#03045e;text-align:center;text-shadow:0 0 3px #fff,0 0 3px #fff}.dv-label:before{display:none}'}</style>
      <MapContainer center={[14.715, -17.46]} zoom={12} style={{ height: '100%', width: '100%' }} scrollWheelZoom>
        <MapBaseLayer />
        <FitOnce zones={zones} />
        <FlyTo target={flyTarget} />
        {zones.map((z, i) => (
          <Polygon key={z.id} positions={z.polygon}
            pathOptions={{ color: z.id === editZoneId ? '#f59e0b' : '#ffffff', weight: z.id === editZoneId ? 3 : 2, fillColor: ZONE_COLORS[i], fillOpacity: z.id === editZoneId ? 0.55 : 0.42 }}
            eventHandlers={{ click: () => onSelectZone?.(z.id) }}>
            <Tooltip permanent direction="center" className="dv-label">{`${z.id}\n${z.name}`.split('\n').map((t, k) => <div key={k}>{t}</div>)}</Tooltip>
          </Polygon>
        ))}
        {quartiers.map((q, i) => (
          <CircleMarker key={`${q.name}-${i}`} center={[q.lat, q.lng]} radius={misplacedIdx?.has(i) ? 7 : 4}
            pathOptions={{ color: '#fff', weight: 1.5, fillColor: misplacedIdx?.has(i) ? '#f59e0b' : '#03045e', fillOpacity: 0.9 }}>
            <Tooltip direction="top">{q.name}{q.approx ? ' (position à vérifier)' : ''}</Tooltip>
          </CircleMarker>
        ))}
        {edit && edit.polygon.map((p, vi) => (
          <Marker key={`v${vi}`} position={p} icon={handle} draggable
            eventHandlers={{ dragstart: () => startDrag(vi), drag: e => moveVertex(vi, e.target.getLatLng()), dragend: e => moveVertex(vi, e.target.getLatLng()), contextmenu: () => removeVertex(vi) }} />
        ))}
        {edit && mids.map(m => (
          <Marker key={`m${m.at}`} position={[m.lat, m.lng]} icon={midHandle} eventHandlers={{ click: () => insertVertex(m.at, m.lat, m.lng) }} />
        ))}
        {tested && (
          <Marker position={[tested.lat, tested.lng]} icon={pinIcon}>
            <Tooltip permanent direction="right" offset={[12, -18]}>{tested.label}</Tooltip>
          </Marker>
        )}
      </MapContainer>
    </div>
  )
}
