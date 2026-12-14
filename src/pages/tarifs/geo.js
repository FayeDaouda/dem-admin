// Géométrie des zones Dakar ville côté admin — même règle que le serveur
// (dem-backend src/modules/pricing/dakar-ville.js) : point dans un polygone
// [[lat, lng], …], lancer de rayon.

export function pointInPolygon(lat, lng, polygon) {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [yi, xi] = polygon[i]
    const [yj, xj] = polygon[j]
    if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

export function findZone(zones, lat, lng) {
  return zones.find(z => pointInPolygon(lat, lng, z.polygon)) ?? null
}

export function haversineKm(aLat, aLng, bLat, bLng) {
  const r = d => (d * Math.PI) / 180
  const h = Math.sin(r(bLat - aLat) / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(r(bLng - aLng) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

export function nearestOutside(outside, lat, lng) {
  let best = null
  for (const o of outside ?? []) {
    const d = haversineKm(lat, lng, o.lat, o.lng)
    if (d <= 15 && (!best || d < best.d)) best = { name: o.name, d }
  }
  return best?.name ?? null
}

export const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** Quartiers listés dont le point tombe dans une autre zone (ou hors zone). */
export function misplacedQuartiers(settings) {
  const out = []
  settings.quartiers.forEach((q, idx) => {
    const z = findZone(settings.zones, q.lat, q.lng)
    if (z?.id !== q.zone) out.push({ ...q, idx, foundZone: z?.id ?? null })
  })
  return out
}

export const round5 = n => Math.round(n * 1e5) / 1e5
