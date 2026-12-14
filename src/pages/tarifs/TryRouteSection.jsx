import { useCallback, useEffect, useState } from 'react'
import api from '../../lib/api'
import AddressField from '../../components/AddressField'
import { C, card, h2, input, btnPrimary, fmtF, fmtKm, pill, errMsg } from './shared'

// ── Essayer un trajet + cas de test VF3 (maquette lot 40, écran 4) ───────────
// Calcul fait par le serveur avec les réglages en cours d'édition (pas encore
// enregistrés compris) : POST /admin/pricing/simulate et /test-cases.

const RULES = { SAME_ZONE: 'Même zone', NEAR: 'Moins de {km} km', GRID: 'Grille' }

function todayAt(hhmm) {
  const [h, m] = String(hhmm || '00:00').split(':').map(Number)
  const d = new Date()
  // Heure de Dakar = UTC
  d.setUTCHours(h || 0, m || 0, 0, 0)
  return d.toISOString()
}

export default function TryRouteSection({ dv }) {
  const { draft } = dv
  const [from, setFrom] = useState(null)
  const [to, setTo] = useState(null)
  const [time, setTime] = useState(() => new Date().toISOString().slice(11, 16))
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [cases, setCases] = useState(null)
  const [casesError, setCasesError] = useState('')

  const runCases = useCallback(async (settings) => {
    try {
      const { data } = await api.post('/admin/pricing/test-cases', { settings })
      setCases(data.results); setCasesError('')
    } catch (e) { setCasesError(errMsg(e, 'Cas de test impossibles.')) }
  }, [])

  // Relancés à l'ouverture et à chaque enregistrement de la grille
  useEffect(() => { if (dv.saved) runCases(dv.saved) }, [dv.saved, runCases])

  async function compute() {
    if (!from || !to) return
    setBusy(true); setError('')
    try {
      const { data } = await api.post('/admin/pricing/simulate', { settings: draft, pickup: from, dropoff: to, at: todayAt(time) })
      setResult(data)
    } catch (e) { setError(errMsg(e, 'Calcul impossible.')) } finally { setBusy(false) }
  }

  if (!draft) return null
  const row = (k, v) => <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 13, color: C.lighter }}><span>{k}</span><span>{v}</span></div>

  return (
    <>
      <section aria-labelledby="t-essai" style={{ ...card, flexDirection: 'row', flexWrap: 'wrap', gap: 18, alignItems: 'stretch' }}>
        <div style={{ flex: '3 1 440px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 id="t-essai" style={h2}>Essayer un trajet</h2>
          <AddressField label="Départ" value={from} onChange={setFrom} placeholder="Ex. : Point E, rue de Kaolack" />
          <AddressField label="Arrivée" value={to} onChange={setTo} placeholder="Ex. : Fass, près du marché" />
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700 }}>Heure
              <input type="time" value={time} onChange={e => setTime(e.target.value)} style={{ ...input, width: 110, textAlign: 'center', fontSize: 14 }} />
            </label>
            <button onClick={compute} disabled={!from || !to || busy} style={{ ...btnPrimary, fontSize: 13, fontWeight: 800, minHeight: 44, opacity: from && to ? 1 : 0.55 }}>{busy ? 'Calcul…' : 'Calculer le prix'}</button>
          </div>
          {error && <span role="alert" style={{ fontSize: 12.5, color: C.danger }}>{error}</span>}
        </div>
        <div style={{ flex: '2 1 320px', minWidth: 260, borderRadius: 14, padding: 16, background: `linear-gradient(135deg, ${C.navy}, ${C.blue})`, color: '#fff', display: 'flex', flexDirection: 'column', gap: 9 }}>
          <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.08em', color: C.light }}>RÉSULTAT</span>
          {!result && <span style={{ fontSize: 13, color: C.lighter }}>Choisissez un départ et une arrivée.</span>}
          {result?.refused && (
            <>
              {row('Point hors zone', result.side === 'pickup' ? 'le départ' : 'l’arrivée')}
              {result.place && row('Lieu le plus proche', result.place)}
              <div style={{ height: 1, background: 'rgba(255,255,255,.25)' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}><span style={{ fontSize: 13, fontWeight: 700 }}>Course</span><span style={{ fontSize: 24, fontWeight: 800 }}>Refusée</span></div>
              <span style={{ fontSize: 12, color: C.light }}>{result.message}</span>
            </>
          )}
          {result?.ok && (
            <>
              {row('Zones', `${result.zoneA.id} · ${result.zoneA.name} → ${result.zoneB.id} · ${result.zoneB.name}`)}
              {row('Distance par la route', fmtKm(result.roadKm))}
              {row('Règle appliquée', `${RULES[result.rule].replace('{km}', String(draft.nearKm).replace('.', ','))} → ${fmtF(result.gridPrice)}`)}
              {row('Heure de pointe', result.peakAdd ? `oui (+ ${fmtF(result.peakAdd)})` : `non (${time.replace(':', ' h ')})`)}
              <div style={{ height: 1, background: 'rgba(255,255,255,.25)' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}><span style={{ fontSize: 13, fontWeight: 700 }}>Le client paie</span><span style={{ fontSize: 28, fontWeight: 800 }}>{fmtF(result.total)}</span></div>
              <span style={{ fontSize: 12, color: C.light }}>Grille seule : {fmtF(draft.matrix[result.zoneA.id - 1][result.zoneB.id - 1])} · DEM {fmtF(result.demFee)} · coursier {fmtF(result.driverPrice)}</span>
            </>
          )}
        </div>
      </section>

      <section aria-labelledby="t-cas" style={{ ...card, gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <h2 id="t-cas" style={h2}>Cas de test</h2>
          <span style={{ ...pill('ok'), fontSize: 12, padding: '6px 12px' }}>Relancés à chaque enregistrement de la grille</span>
        </div>
        {casesError && <span role="alert" style={{ fontSize: 12.5, color: C.danger }}>{casesError}</span>}
        <div style={{ overflowX: 'auto', borderRadius: 12, border: '1px solid rgba(0,119,182,.14)', background: '#fff' }}>
          <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 13 }}>
            <thead><tr style={{ background: C.navy, color: '#fff' }}>
              <th scope="col" style={{ textAlign: 'left', padding: '9px 12px' }}>Départ → Arrivée</th>
              <th scope="col" style={{ textAlign: 'left', padding: '9px 12px' }}>Zones</th>
              <th scope="col" style={{ textAlign: 'right', padding: '9px 12px' }}>Attendu</th>
              <th scope="col" style={{ textAlign: 'right', padding: '9px 12px' }}>Calculé</th>
              <th scope="col" style={{ textAlign: 'center', padding: '9px 12px' }}>État</th>
            </tr></thead>
            <tbody>
              {!cases && !casesError && <tr><td colSpan={5} style={{ padding: 12, color: C.muted }}>Calcul…</td></tr>}
              {cases?.map(c => (
                <tr key={c.label} style={{ borderTop: '1px solid #eef4f8' }}>
                  <td style={{ padding: '8px 12px', fontWeight: 600 }}>{c.label}</td>
                  <td style={{ padding: '8px 12px', color: C.muted }}>{c.zones}</td>
                  <td style={{ padding: '8px 12px', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{c.expected == null ? 'Refusé' : fmtF(c.expected)}</td>
                  <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{c.got == null ? 'Refusé' : fmtF(c.got)}</td>
                  <td style={{ padding: '8px 12px', textAlign: 'center' }}><span style={pill(c.ok ? 'ok' : 'warn')}>{c.ok ? 'OK' : 'Différent'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <span style={{ fontSize: 12, color: C.muted }}>Prix attendus du document de tarification. « Différent » après un changement de prix voulu : normal.</span>
      </section>
    </>
  )
}
