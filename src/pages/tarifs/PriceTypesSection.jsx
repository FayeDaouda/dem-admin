import { useEffect, useState } from 'react'
import api from '../../lib/api'
import { C, card, h2, input, btnPrimary, btnSecondary, btnSoft, fmtF, typeAdd, same } from './shared'

// ── Prix par type de course (maquette lot 40, écran 7) ───────────────────────
// Course simple et Express partent du prix de la grille et appliquent leur
// réglage (grille, montant fixe ou pourcentage, part du coursier, plafond).
// Mission garde sa fenêtre à part (MissionSettingsSection) : son forfait
// s'ajoute au prix de la course.

const MODES = [['GRID', 'Prix de la grille'], ['FIXED', 'Montant fixe'], ['PERCENT', 'Pourcentage']]
// Trajets du tableau « Ce que paie le client » : [libellé, zone départ, zone arrivée]
const TRIPS = [['Sacré-Cœur → Point E', 1, 1], ['Mermoz → Médina', 1, 3], ['Mermoz → Plateau', 1, 4], ['Plateau → Almadies', 4, 8]]

const badge = (bg) => ({ width: 40, height: 40, borderRadius: 12, background: bg, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 17, flex: 'none' })

function Switch({ on, onChange, disabled, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange?.(!on)}
      style={{ width: 44, height: 26, borderRadius: 999, border: 0, padding: 0, flex: 'none', position: 'relative', cursor: disabled ? 'default' : 'pointer', background: on ? `linear-gradient(135deg, ${C.cyan}, ${C.blue})` : '#cbd5e1', opacity: disabled ? 0.7 : 1 }}>
      <span style={{ position: 'absolute', top: 3, left: on ? 21 : 3, width: 20, height: 20, borderRadius: 999, background: '#fff', transition: 'left .15s' }} />
    </button>
  )
}

export default function PriceTypesSection({ dv, canEdit }) {
  const { saved, draft, setDraft, data } = dv
  // Express ouverte aux clients : valeur enregistrée tant qu'on n'y touche pas
  const [expressOverride, setExpressOpen] = useState(null)
  const expressOpen = expressOverride ?? data?.clientExpressEnabled ?? null
  const [mission, setMission] = useState(null)

  useEffect(() => { api.get('/admin/mission-settings').then(r => setMission(r.data)).catch(() => setMission(null)) }, [])
  if (!draft) return null

  const dirty = !same(saved.types, draft.types) || (expressOpen != null && expressOpen !== data.clientExpressEnabled)
  const setType = (k, patch) => setDraft(d => ({ ...d, types: { ...d.types, [k]: { ...d.types[k], ...patch } } }))
  const grid = (a, b) => (a === b ? draft.nearPrice : draft.matrix[a - 1][b - 1])
  const missionFee = mission?.fee ?? null
  const roundTripPct = mission?.roundTripDiscountPct ?? 15
  // Aller-retour (mission.js, serveur) : grille aller + grille retour, moins
  // la remise aller-retour arrondie à 50 F, plus le forfait Mission
  const roundTrip = (a, b) => {
    const legs = grid(a, b) + grid(b, a)
    return legs - Math.round((legs * roundTripPct) / 100 / 50) * 50 + (missionFee ?? 0)
  }

  const typeCard = (k, { name, sub, icon, bg, switchProps, extra, note }) => {
    const t = draft.types[k]
    const modeBtn = (m, label) => (
      <button key={m} type="button" disabled={!canEdit} onClick={() => setType(k, { type: m })}
        style={{ flex: 1, font: 'inherit', fontSize: 12, fontWeight: t.type === m ? 800 : 700, color: t.type === m ? '#fff' : C.muted, background: t.type === m ? `linear-gradient(135deg, ${C.cyan}, ${C.blue})` : 'transparent', border: 0, borderRadius: 8, padding: '8px 6px', cursor: canEdit ? 'pointer' : 'default' }}>{label}</button>
    )
    const isPct = t.type === 'PERCENT'
    return (
      <article style={{ background: 'rgba(255,255,255,.8)', border: '1px solid rgba(255,255,255,.9)', borderRadius: 16, boxShadow: '0 8px 32px rgba(0,119,182,.10)', padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={badge(bg)}>{icon}</span>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 16, fontWeight: 800, color: C.navy }}>{name}</span>
            <span style={{ fontSize: 12, color: C.muted }}>{sub}</span>
          </div>
          <Switch {...switchProps} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 700 }}>Réglage du prix</span>
          <div role="group" style={{ display: 'flex', gap: 4, background: '#eef4f8', padding: 4, borderRadius: 10 }}>{MODES.map(([m, l]) => modeBtn(m, l))}</div>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <label style={{ flex: '1 1 120px', display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700 }}>{isPct ? 'Ajout (%)' : 'Ajout (F)'}
            <input type="number" min="0" step={isPct ? 1 : 50} disabled={!canEdit || t.type === 'GRID'}
              value={t.type === 'GRID' ? 0 : isPct ? t.percent : t.amount}
              onChange={e => setType(k, isPct ? { percent: Number(e.target.value) || 0 } : { amount: Number(e.target.value) || 0 })}
              style={{ ...input, color: C.navy }} />
          </label>
          <label style={{ flex: '1 1 120px', display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700 }}>Part du coursier sur l’ajout (%)
            <input type="number" min="0" max="100" disabled={!canEdit || t.type === 'GRID'} value={t.driverSharePct}
              onChange={e => setType(k, { driverSharePct: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })}
              style={{ ...input, color: C.navy }} />
          </label>
          {isPct && (
            <label style={{ flex: '1 1 120px', display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700 }}>Plafond de l’ajout (F)
              <input type="number" min="0" step="50" disabled={!canEdit} value={t.cap ?? ''} placeholder="Aucun"
                onChange={e => setType(k, { cap: e.target.value === '' ? null : Number(e.target.value) })}
                style={{ ...input, color: C.navy }} />
            </label>
          )}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, borderRadius: 12, background: '#f1f7fb', padding: '10px 12px' }}>
          {extra.map(([kk, v]) => (
            <div key={kk} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, fontSize: 13 }}><span>{kk}</span><b style={{ color: C.navy }}>{v}</b></div>
          ))}
        </div>
        <span style={{ fontSize: 12, lineHeight: 1.45, color: C.muted }}>{note}</span>
      </article>
    )
  }

  const ex = draft.types.EXPRESS
  const expressExample = grid(1, 4) + typeAdd(ex, grid(1, 4))

  return (
    <section aria-labelledby="t-types" style={{ marginBottom: 18, display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ borderRadius: 16, padding: '18px 20px', background: `linear-gradient(135deg, ${C.navy}, ${C.blue})`, color: '#fff', display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
        <div style={{ flex: '1 1 520px', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span id="t-types" style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.08em', color: C.light }}>PRIX PAR TYPE DE COURSE</span>
          <span style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.45 }}>Chaque type part du prix de la grille Dakar ville, puis applique son propre réglage. Le client voit un seul prix, tout compris, avant de commander.</span>
        </div>
        <span style={{ fontSize: 12.5, color: C.lighter, flex: '0 1 300px' }}>Ordre : grille (ou {fmtF(draft.nearPrice)} sous {String(draft.nearKm).replace('.', ',')} km) → réglage du type → heures de pointe → arrondi à 50 F.</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14 }}>
        {typeCard('SIMPLE', {
          name: 'Course simple', sub: 'Colis, paiement à la livraison, groupée', icon: 'S', bg: `linear-gradient(135deg, ${C.cyan}, ${C.blue})`,
          switchProps: { on: true, disabled: true, label: 'Course simple : toujours ouverte' },
          extra: [['Prix', `${fmtF(draft.nearPrice)} à ${fmtF(Math.max(...draft.matrix.flat()))}`], ['Coursier', 'prix − mise en relation'], ['DEM', 'mise en relation']],
          note: 'C’est la grille Dakar ville telle quelle. Le colis et l’espèces n’ajoutent plus rien.',
        })}
        {typeCard('EXPRESS', {
          name: 'Express', sub: 'Prise en charge en priorité', icon: 'E', bg: 'linear-gradient(135deg, #f59e0b, #d97706)',
          switchProps: { on: !!expressOpen, disabled: !canEdit, onChange: setExpressOpen, label: 'Express ouverte aux clients' },
          extra: [['Ouverte aux clients', expressOpen ? 'oui (DEM Pro : toujours)' : 'non (DEM Pro : toujours)'], ['Mermoz → Plateau', `${fmtF(grid(1, 4))} → ${fmtF(expressExample)}`], ['Plafond de l’ajout', ex.cap != null ? fmtF(ex.cap) : 'aucun']],
          note: 'Par défaut +40 %, comme avant. En montant fixe, par exemple +500 F, le prix devient plus facile à annoncer.',
        })}
        <article style={{ background: 'rgba(255,255,255,.8)', border: '1px solid rgba(255,255,255,.9)', borderRadius: 16, boxShadow: '0 8px 32px rgba(0,119,182,.10)', padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={badge(`linear-gradient(135deg, ${C.navy}, #3a56a5)`)}>M</span>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontSize: 16, fontWeight: 800, color: C.navy }}>Mission</span>
              <span style={{ fontSize: 12, color: C.muted }}>On récupère pour vous · aller-retour</span>
            </div>
            <Switch on={mission?.switchOn ?? mission?.enabled ?? true} disabled label="Mission ouverte (réglée dans Mission)" />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, borderRadius: 12, background: '#f1f7fb', padding: '10px 12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span>Forfait Mission</span><b style={{ color: C.navy }}>{missionFee != null ? `+ ${fmtF(missionFee)}` : '—'}</b></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span>Remise aller-retour</span><b style={{ color: C.navy }}>− {roundTripPct} %</b></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span>Mermoz ⇄ Médina (aller-retour)</span><b style={{ color: C.navy }}>{missionFee != null ? fmtF(roundTrip(1, 3)) : '—'}</b></div>
          </div>
          <span style={{ fontSize: 12, lineHeight: 1.45, color: C.muted }}>Une Mission se calcule comme une tournée, trajet par trajet : chaque trajet prend le prix de la grille de ses zones, puis le forfait Mission s’ajoute. Aller-retour : grille aller + grille retour, moins la remise aller-retour, plus le forfait. Forfaits, attente et remise se règlent dans Mission.</span>
          <button type="button" onClick={() => document.getElementById('mission-settings')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} style={{ ...btnSoft, alignSelf: 'flex-start' }}>Régler dans Mission ↓</button>
        </article>
      </div>

      <section aria-labelledby="t-apercu" style={{ ...card, marginBottom: 0, gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <h2 id="t-apercu" style={h2}>Ce que paie le client</h2>
          <span style={{ fontSize: 12, color: C.muted }}>Hors heures de pointe · DEM garde la mise en relation + sa part de l’ajout</span>
        </div>
        <div style={{ overflowX: 'auto', borderRadius: 12, border: '1px solid rgba(0,119,182,.14)', background: '#fff' }}>
          <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 13.5 }}>
            <thead><tr style={{ background: C.navy, color: '#fff' }}>
              <th scope="col" style={{ textAlign: 'left', padding: '10px 12px' }}>Trajet</th>
              <th scope="col" style={{ textAlign: 'right', padding: '10px 12px' }}>Course simple</th>
              <th scope="col" style={{ textAlign: 'right', padding: '10px 12px' }}>Express</th>
              <th scope="col" style={{ textAlign: 'right', padding: '10px 12px' }}>Mission</th>
            </tr></thead>
            <tbody>
              {TRIPS.map(([label, a, b]) => {
                const g = grid(a, b)
                const simple = g + typeAdd(draft.types.SIMPLE, g)
                return (
                  <tr key={label} style={{ borderTop: '1px solid #eef4f8' }}>
                    <td style={{ padding: '9px 12px', fontWeight: 600 }}>{label}</td>
                    <td style={{ padding: '9px 12px', textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{fmtF(simple)}</td>
                    <td style={{ padding: '9px 12px', textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: C.blue }}>{fmtF(g + typeAdd(ex, g))}</td>
                    <td style={{ padding: '9px 12px', textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: C.navy }}>{missionFee != null ? fmtF(simple + missionFee) : '—'}</td>
                  </tr>
                )
              })}
              <tr style={{ borderTop: '1px solid #eef4f8' }}>
                <td style={{ padding: '9px 12px', fontWeight: 600 }}>Mermoz ⇄ Médina (aller-retour)</td>
                <td style={{ padding: '9px 12px', textAlign: 'right', color: C.muted }}>—</td>
                <td style={{ padding: '9px 12px', textAlign: 'right', color: C.muted }}>—</td>
                <td style={{ padding: '9px 12px', textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: C.navy }}>{missionFee != null ? fmtF(roundTrip(1, 3)) : '—'}</td>
              </tr>
            </tbody>
          </table>
        </div>
        {canEdit && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button onClick={() => { dv.cancel(); setExpressOpen(null) }} disabled={!dirty} style={{ ...btnSecondary, fontSize: 13, padding: '11px 18px', minHeight: 44 }}>Annuler</button>
            <button onClick={async () => { if (await dv.save(expressOpen !== data.clientExpressEnabled ? { clientExpressEnabled: expressOpen } : {})) setExpressOpen(null) }} disabled={!dirty || dv.saving}
              style={{ ...btnPrimary, fontSize: 13, fontWeight: 800, padding: '11px 18px', minHeight: 44, opacity: dirty ? 1 : 0.55 }}>{dv.saving ? 'Enregistrement…' : 'Enregistrer'}</button>
          </div>
        )}
      </section>
    </section>
  )
}
