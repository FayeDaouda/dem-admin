import { C, card, h2, h3, input, btnPrimary, btnSecondary, TIERS, toneOf, fmtNum } from './shared'

// ── Dakar ville · grille VF3 (maquette lot 40, écran 1) ──────────────────────
// Seuil et prix de proximité, message hors zone, grille 13 × 13 symétrique
// (changer A → B change aussi B → A), paliers de distance, ordre du calcul.

const PALIERS = [
  ['900 F', 'Même zone ou < 2 km'], ['1 100 F', '< 4,5 km'], ['1 400 F', '4,5 à 6,5 km'], ['1 700 F', '6,5 à 9 km'],
  ['2 000 F', '9 à 11,5 km'], ['2 300 F', '11,5 à 14 km'], ['2 600 F', '> 14 km'],
]

/** Nombre de changements par rapport à l'enregistré (une paire de la grille = 1). */
function gridChanges(saved, draft) {
  if (!saved || !draft) return 0
  let n = 0
  for (let i = 0; i < 13; i++) for (let j = i; j < 13; j++) if (saved.matrix[i][j] !== draft.matrix[i][j]) n++
  if (saved.nearKm !== draft.nearKm) n++
  if (saved.nearPrice !== draft.nearPrice) n++
  if (saved.message.text !== draft.message.text) n++
  return n
}

export default function DakarGridSection({ dv, canEdit, connectionFee }) {
  const { saved, draft, setDraft } = dv
  if (!draft) return null
  const n = gridChanges(saved, draft)
  const zones = draft.zones

  const setCell = (i, j, raw) => {
    const v = raw === '' ? 0 : Number(String(raw).replace(/\D/g, ''))
    if (!Number.isFinite(v)) return
    setDraft(d => {
      const m = d.matrix.map(r => [...r])
      m[i][j] = v
      m[j][i] = v
      return { ...d, matrix: m }
    })
  }
  const setField = (k, v) => setDraft(d => ({ ...d, [k]: v }))
  const edited = []
  for (let i = 0; i < 13; i++) for (let j = i + 1; j < 13; j++) {
    if (saved.matrix[i][j] !== draft.matrix[i][j]) edited.push(`${zones[i].name} → ${zones[j].name} ${fmtNum(saved.matrix[i][j])} → ${fmtNum(draft.matrix[i][j])} F`)
  }

  return (
    <section aria-labelledby="t-dakar" style={{ ...card, gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <h2 id="t-dakar" style={h2}>Dakar ville · grille VF3</h2>
          <span style={{ fontSize: 12.5, color: C.muted }}>Le prix suit la vraie distance par la route entre les deux zones. Le client paie exactement le prix affiché.</span>
        </div>
        {canEdit && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button onClick={() => { if (window.confirm('Remettre la grille, les zones et tous les réglages Dakar ville du document VF3 ?')) dv.reset() }} disabled={dv.saving} style={btnSecondary}>Remettre la grille VF3</button>
            <button onClick={() => dv.save()} disabled={!n || dv.saving} style={{ ...btnPrimary, opacity: n ? 1 : 0.55, cursor: n ? 'pointer' : 'default' }}>
              {dv.saving ? 'Enregistrement…' : n ? `Enregistrer · ${n} changement${n > 1 ? 's' : ''}` : 'Enregistré'}
            </button>
          </div>
        )}
      </div>
      {dv.error && <span role="alert" style={{ fontSize: 12.5, color: C.danger }}>{dv.error}</span>}
      {dv.notice && <span role="status" style={{ fontSize: 12.5, color: C.green }}>{dv.notice}</span>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700, color: C.text }}>Course courte : moins de
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="number" step="0.1" min="0" max="5" value={draft.nearKm} disabled={!canEdit} aria-label="Seuil de proximité en km"
              onChange={e => setField('nearKm', e.target.value === '' ? 0 : Number(e.target.value))} style={{ ...input, width: 70 }} />
            <span style={{ color: C.muted, fontWeight: 600 }}>km par la route</span>
          </span>
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700, color: C.text }}>Prix course courte et même zone
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="number" step="50" min="0" value={draft.nearPrice} disabled={!canEdit} aria-label="Prix de proximité en francs"
              onChange={e => setField('nearPrice', e.target.value === '' ? 0 : Number(e.target.value))} style={{ ...input, width: 90 }} />
            <span style={{ color: C.muted, fontWeight: 600 }}>F</span>
          </span>
        </label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700 }}>Mise en relation (incluse)
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, color: C.text }}>{fmtNum(connectionFee)} F
            <span style={{ fontSize: 11.5, fontWeight: 600, color: C.muted }}>part DEM · coursier = prix − {fmtNum(connectionFee)} F</span>
          </span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700 }}>Hors des 13 zones
          <span style={{ fontSize: 13, fontWeight: 700, color: C.danger }}>Course refusée, même pour les Pro</span>
        </div>
      </div>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700, color: C.text }}>Message affiché avant toute commande hors zone
        <input value={draft.message.text} disabled={!canEdit} maxLength={160}
          onChange={e => setDraft(d => ({ ...d, message: { ...d.message, text: e.target.value } }))}
          style={{ ...input, fontSize: 14, fontWeight: 600, padding: '10px 12px' }} />
      </label>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'flex-start' }}>
        <div style={{ flex: '3 1 640px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
            <h3 style={h3}>Grille départ → arrivée (F, tout compris)</h3>
            <span style={{ fontSize: 11.5, color: C.muted }}>Symétrique : changer A → B change aussi B → A</span>
          </div>
          <div style={{ overflowX: 'auto', borderRadius: 12, border: '1px solid rgba(0,119,182,.14)', background: '#fff' }}>
            <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 11.5, fontVariantNumeric: 'tabular-nums' }}>
              <thead>
                <tr style={{ background: C.navy, color: '#fff' }}>
                  <th scope="col" style={{ textAlign: 'left', padding: '8px 10px', fontWeight: 700, whiteSpace: 'nowrap' }}>Départ \ Arrivée</th>
                  {zones.map(z => <th key={z.id} scope="col" title={z.name} style={{ padding: '8px 4px', fontWeight: 700, minWidth: 44 }}>{z.id}</th>)}
                </tr>
              </thead>
              <tbody>
                {zones.map((zi, i) => (
                  <tr key={zi.id} style={{ borderTop: '1px solid #eef4f8' }}>
                    <th scope="row" style={{ textAlign: 'left', padding: '6px 10px', fontWeight: 700, whiteSpace: 'nowrap', color: C.text, background: '#f5fbfd' }}>{zi.id} · {zi.name}</th>
                    {zones.map((zj, j) => {
                      const v = draft.matrix[i][j]
                      const [bg, fg] = toneOf(v)
                      const changed = v !== saved.matrix[i][j]
                      return (
                        <td key={zj.id} style={{ padding: 0, background: bg, outline: changed ? '2px solid #f59e0b' : 'none', outlineOffset: -3 }}>
                          <input value={fmtNum(v)} disabled={!canEdit} aria-label={`${zi.name} → ${zj.name}`} inputMode="numeric"
                            onChange={e => setCell(i, j, e.target.value)}
                            style={{ width: '100%', minWidth: 44, boxSizing: 'border-box', border: 0, background: 'transparent', color: fg, textAlign: 'center', font: 'inherit', fontWeight: i === j ? 800 : 600, padding: '6px 3px' }} />
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', fontSize: 11, color: C.muted }}>
            <span>Paliers :</span>
            {TIERS.map(v => {
              const [bg, fg] = toneOf(v)
              return <span key={v} style={{ padding: '3px 8px', borderRadius: 6, fontWeight: 700, background: bg, color: fg, border: '1px solid rgba(0,119,182,.15)' }}>{fmtNum(v)}</span>
            })}
            {edited.length > 0 && <span style={{ marginLeft: 6 }}>Case cerclée : modifiée, pas encore enregistrée ({edited.slice(0, 2).join(' ; ')}{edited.length > 2 ? '…' : ''})</span>}
          </div>
        </div>

        <div style={{ flex: '1 1 260px', minWidth: 240, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h3 style={h3}>Paliers de distance</h3>
          <div style={{ borderRadius: 12, border: '1px solid rgba(0,119,182,.14)', background: '#fff', overflow: 'hidden' }}>
            <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 12.5 }}>
              <thead><tr style={{ background: '#f0f9fc', color: C.text }}><th scope="col" style={{ textAlign: 'left', padding: '8px 10px' }}>Prix</th><th scope="col" style={{ textAlign: 'left', padding: '8px 10px' }}>Distance entre zones</th></tr></thead>
              <tbody>
                {PALIERS.map(([p, d]) => (
                  <tr key={p} style={{ borderTop: '1px solid #eef4f8' }}><td style={{ padding: '7px 10px', fontWeight: 800 }}>{p}</td><td style={{ padding: '7px 10px' }}>{d}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p style={{ margin: 0, fontSize: 11.5, lineHeight: 1.5, color: C.muted }}>Repère pour remplir la grille (distances mesurées le 14/12 entre les centres des zones). Le prix réel vient de la grille.</p>
          <div style={{ borderRadius: 12, background: 'rgba(0,180,216,.08)', border: '1px solid rgba(0,180,216,.25)', padding: 12, fontSize: 12, lineHeight: 1.5 }}>
            <b style={{ color: C.navy }}>Ordre du calcul</b><br />1. Zone du départ et de l’arrivée<br />2. Une des deux hors zone → refus<br />3. Même zone ou &lt; {String(draft.nearKm).replace('.', ',')} km → {fmtNum(draft.nearPrice)} F<br />4. Sinon la grille<br />5. + heures de pointe si actives
          </div>
        </div>
      </div>
    </section>
  )
}
