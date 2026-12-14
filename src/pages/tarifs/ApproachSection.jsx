import { useEffect, useState } from 'react'
import api from '../../lib/api'
import { C, card, h2, fmtKm, errMsg } from './shared'

// ── Approche des coursiers (maquette lot 40, écran 6) ───────────────────────
// Distance coursier → point de départ à l'acceptation (route estimée),
// enregistrée depuis la mise en ligne de Dakar ville : GET /admin/pricing/approach.

const PERIODS = [[1, 'Aujourd’hui'], [7, '7 jours'], [30, '30 jours']]
const ALERT_PCT = 10
const MOTO_KMH = 20 // vitesse moto moyenne en ville, pour l'ordre de grandeur

export default function ApproachSection() {
  const [days, setDays] = useState(7)
  const [loaded, setLoaded] = useState(null) // réponse du serveur, avec sa période
  const [error, setError] = useState('')

  useEffect(() => {
    api.get('/admin/pricing/approach', { params: { days } })
      .then(r => { setLoaded(r.data); setError('') })
      .catch(e => setError(errMsg(e, 'Chargement impossible.')))
  }, [days])
  const data = loaded?.days === days ? loaded : null

  const kpi = { flex: '1 1 220px', borderRadius: 16, padding: 18, display: 'flex', flexDirection: 'column', gap: 4 }

  return (
    <section aria-labelledby="t-approche" style={{ marginBottom: 18, display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h2 id="t-approche" style={{ ...h2, fontSize: 18 }}>Approche des coursiers</h2>
          <span style={{ fontSize: 13, color: C.muted }}>Distance entre le coursier et le point de départ, au moment où il accepte</span>
        </div>
        <div role="group" aria-label="Période" style={{ display: 'flex', gap: 4, background: 'rgba(255,255,255,.75)', padding: 4, borderRadius: 12 }}>
          {PERIODS.map(([d, label]) => (
            <button key={d} onClick={() => setDays(d)} aria-pressed={days === d}
              style={{ font: 'inherit', fontSize: 12.5, fontWeight: days === d ? 800 : 700, color: days === d ? '#fff' : C.muted, background: days === d ? `linear-gradient(135deg, ${C.cyan}, ${C.blue})` : 'transparent', border: 0, borderRadius: 9, padding: '8px 12px', cursor: 'pointer' }}>{label}</button>
          ))}
        </div>
      </div>
      {error && <span role="alert" style={{ fontSize: 12.5, color: C.danger }}>{error}</span>}
      {!data && !error && <span style={{ fontSize: 13, color: C.muted }}>Chargement…</span>}
      {data && (
        <>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
            <div style={{ ...kpi, background: `linear-gradient(135deg, ${C.navy}, ${C.blue})`, color: '#fff' }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: C.light }}>Approche moyenne</span>
              <span style={{ fontSize: 30, fontWeight: 800 }}>{fmtKm(data.averageKm)}</span>
              <span style={{ fontSize: 12, color: C.lighter }}>{data.averageKm != null ? `environ ${Math.max(1, Math.round((data.averageKm / MOTO_KMH) * 60))} min à moto` : 'pas encore de course'}</span>
            </div>
            <div style={{ ...kpi, background: 'rgba(255,255,255,.75)', boxShadow: '0 8px 32px rgba(0,119,182,.10)' }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: C.muted }}>Courses avec approche &gt; {data.farKm} km</span>
              <span style={{ fontSize: 30, fontWeight: 800, color: (data.farPct ?? 0) > ALERT_PCT ? C.amber : C.navy }}>{data.farPct != null ? `${data.farPct} %` : '—'}</span>
              <span style={{ fontSize: 12, color: C.muted }}>{data.farCount} course{data.farCount > 1 ? 's' : ''} sur {data.count}</span>
            </div>
            <div style={{ ...kpi, background: 'rgba(255,255,255,.75)', boxShadow: '0 8px 32px rgba(0,119,182,.10)' }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: C.muted }}>Seuil d’alerte</span>
              <span style={{ fontSize: 30, fontWeight: 800, color: C.navy }}>{ALERT_PCT} %</span>
              <span style={{ fontSize: 12, color: C.muted }}>au-delà, revoir la grille ou les coursiers</span>
            </div>
          </div>

          <section aria-labelledby="t-zones-app" style={{ ...card, marginBottom: 0, gap: 12 }}>
            <h2 id="t-zones-app" style={h2}>Par zone de départ</h2>
            {data.count === 0 && <span style={{ fontSize: 13, color: C.muted }}>Aucune course acceptée sur la période avec une distance enregistrée.</span>}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {data.zones.map(z => (
                <div key={z.id} style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 13 }}>
                  <span style={{ flex: '0 0 170px', fontWeight: 600 }}>{z.id} · {z.name}</span>
                  <div style={{ flex: '1 1 auto', height: 12, borderRadius: 999, background: '#e6f1f7', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${Math.min(100, Math.round(((z.averageKm ?? 0) / data.farKm) * 100))}%`, borderRadius: 999, background: `linear-gradient(90deg, ${C.cyan}, ${C.blue})` }} />
                  </div>
                  <span style={{ flex: '0 0 64px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: C.muted }}>{fmtKm(z.averageKm)}</span>
                  <span style={{ flex: '0 0 52px', textAlign: 'center', fontSize: 12, fontWeight: 800, padding: '3px 0', borderRadius: 999, ...((z.farPct ?? 0) > ALERT_PCT ? { color: C.amber, background: 'rgba(245,158,11,.16)' } : { color: C.green, background: 'rgba(34,197,94,.12)' }) }}>{z.farPct != null ? `${z.farPct} %` : '—'}</span>
                </div>
              ))}
            </div>
            <span style={{ fontSize: 12, color: C.muted }}>Barre : approche moyenne. Pastille : part des courses avec plus de {data.farKm} km d’approche (orange au-delà de {ALERT_PCT} %).</span>
          </section>

          <section style={{ borderRadius: 14, padding: '14px 18px', background: 'rgba(0,180,216,.10)', border: '1px solid rgba(0,180,216,.35)', fontSize: 13, lineHeight: 1.5 }}>
            <b>Pourquoi ce suivi ?</b> Le prix Dakar ville ne paie que le trajet départ → arrivée. Si les coursiers font souvent plus de {data.farKm} km pour aller chercher le colis, la grille ou la répartition des coursiers doit être revue. Chaque course enregistre désormais sa distance d’approche.
          </section>
        </>
      )}
    </section>
  )
}
