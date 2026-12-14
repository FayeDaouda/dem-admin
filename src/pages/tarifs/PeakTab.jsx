import Fold from '../../components/Fold'
import { C, card, h2, h3, input, btnPrimary, btnSecondary, fmtF, peakAdd, useDakarVille, same } from './shared'

// ── Heures de pointe (maquette lot 40, écran 3) ─────────────────────────────
// Supplément de la tarification Dakar ville : créneaux (heure de Dakar),
// montant fixe ou pourcentage, au coursier. L'ancien coefficient
// multiplicateur (anciennes tarifications) est replié en dessous.

const SLOT_NAMES = ['Matin', 'Soir', 'Créneau 3', 'Créneau 4', 'Créneau 5', 'Créneau 6']

export default function PeakTab({ canEdit, legacy }) {
  const dv = useDakarVille()
  const { draft, saved, setDraft } = dv
  if (dv.loading) return <p style={{ color: C.muted }}>Chargement…</p>
  if (!draft) return <p style={{ color: C.danger }}>{dv.error}</p>

  const p = draft.peak
  const dirty = !same(saved.peak, p)
  const setPeak = patch => setDraft(d => ({ ...d, peak: { ...d.peak, ...patch } }))
  const setSlot = (i, patch) => setPeak({ slots: p.slots.map((s, k) => (k === i ? { ...s, ...patch } : s)) })
  const fee = dv.data?.connectionFee ?? 100
  const grid = draft.matrix[0][3]
  const add = peakAdd({ ...p, enabled: true }, grid)
  const timeInput = { ...input, width: 90, fontSize: 14, textAlign: 'center', padding: 8 }

  return (
    <div>
      <Fold id="pointe-supplement" title="Supplément heures de pointe">
      <section aria-labelledby="t-pointe" style={{ ...card, gap: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <h2 id="t-pointe" style={h2}>Supplément heures de pointe</h2>
            <span style={{ fontSize: 12.5, color: C.muted }}>Les embouteillages ne sont pas dans la grille. Le supplément est compris dans le prix affiché avant la commande.</span>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, fontWeight: 700, cursor: canEdit ? 'pointer' : 'default' }}>
            <span>Actif</span>
            <button type="button" role="switch" aria-checked={p.enabled} aria-label="Activer le supplément" disabled={!canEdit} onClick={() => setPeak({ enabled: !p.enabled })}
              style={{ width: 46, height: 26, borderRadius: 999, border: 0, padding: 0, position: 'relative', cursor: canEdit ? 'pointer' : 'default', background: p.enabled ? `linear-gradient(135deg, ${C.cyan}, ${C.blue})` : '#cbd5e1' }}>
              <span style={{ position: 'absolute', top: 3, left: p.enabled ? 23 : 3, width: 20, height: 20, borderRadius: 999, background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,.25)', transition: 'left .15s' }} />
            </button>
          </label>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}>
          <div style={{ flex: '3 1 460px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h3 style={h3}>Créneaux</h3>
            {p.slots.map((s, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', background: '#fff', border: '1px solid rgba(0,119,182,.16)', borderRadius: 12, padding: '10px 12px' }}>
                <span style={{ fontSize: 13.5, fontWeight: 800, width: 80 }}>{SLOT_NAMES[i]}</span>
                <input type="time" value={s.start} disabled={!canEdit} aria-label={`Début : ${SLOT_NAMES[i]}`} onChange={e => setSlot(i, { start: e.target.value })} style={timeInput} />
                <span style={{ color: C.muted }}>à</span>
                <input type="time" value={s.end} disabled={!canEdit} aria-label={`Fin : ${SLOT_NAMES[i]}`} onChange={e => setSlot(i, { end: e.target.value })} style={timeInput} />
                <span style={{ fontSize: 12, color: C.muted, flex: 1 }}>Tous les jours</span>
                {canEdit && <button onClick={() => setPeak({ slots: p.slots.filter((_, k) => k !== i) })} aria-label={`Retirer : ${SLOT_NAMES[i]}`} style={{ font: 'inherit', fontSize: 12.5, fontWeight: 700, color: C.danger, background: 'none', border: 0, minHeight: 36, cursor: 'pointer' }}>Retirer</button>}
              </div>
            ))}
            {canEdit && p.slots.length < 6 && (
              <button onClick={() => setPeak({ slots: [...p.slots, { start: '12:00', end: '14:00' }] })}
                style={{ alignSelf: 'flex-start', font: 'inherit', fontSize: 12.5, fontWeight: 700, color: C.blue, background: 'rgba(0,180,216,.10)', border: '1px dashed rgba(0,119,182,.45)', borderRadius: 10, padding: '9px 14px', minHeight: 40, cursor: 'pointer' }}>+ Ajouter un créneau</button>
            )}
            <h3 style={{ ...h3, marginTop: 8 }}>Supplément</h3>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
              <div role="radiogroup" aria-label="Type de supplément" style={{ display: 'flex', background: '#eef8fb', border: '1px solid rgba(0,180,216,.3)', borderRadius: 12, padding: 4, gap: 4 }}>
                {[['FIXED', 'Montant fixe'], ['PERCENT', 'Pourcentage']].map(([k, label]) => (
                  <button key={k} role="radio" aria-checked={p.type === k} disabled={!canEdit} onClick={() => setPeak({ type: k })}
                    style={{ font: 'inherit', fontSize: 13, fontWeight: p.type === k ? 800 : 700, color: p.type === k ? '#fff' : C.blue, background: p.type === k ? `linear-gradient(135deg, ${C.cyan}, ${C.blue})` : 'none', border: 0, borderRadius: 9, padding: '8px 16px', minHeight: 38, cursor: canEdit ? 'pointer' : 'default' }}>{label}</button>
                ))}
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700 }}>+
                {p.type === 'FIXED'
                  ? <input type="number" min="0" step="50" value={p.amount} disabled={!canEdit} aria-label="Montant du supplément en francs" onChange={e => setPeak({ amount: Number(e.target.value) || 0 })} style={{ ...input, width: 90, fontWeight: 800 }} />
                  : <input type="number" min="0" max="100" value={p.percent} disabled={!canEdit} aria-label="Supplément en pourcentage" onChange={e => setPeak({ percent: Number(e.target.value) || 0 })} style={{ ...input, width: 90, fontWeight: 800 }} />}
                <span style={{ color: C.muted }}>{p.type === 'FIXED' ? 'F ajoutés au prix de la grille' : '% du prix, arrondi à 50 F'}</span>
              </label>
            </div>
            <p style={{ margin: 0, fontSize: 12, lineHeight: 1.5, color: C.muted }}>Le supplément va au coursier, comme le reste du prix hors mise en relation.</p>
          </div>

          <div style={{ flex: '2 1 300px', minWidth: 260, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ borderRadius: 14, padding: 16, background: `linear-gradient(135deg, ${C.navy}, ${C.blue})`, color: '#fff', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.08em', color: C.light }}>APERÇU</span>
              <span style={{ fontSize: 13.5, fontWeight: 700 }}>Mermoz → Plateau en heure de pointe</span>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: C.lighter }}><span>Grille (Z1 → Z4)</span><span style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtF(grid)}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: C.lighter }}><span>Heure de pointe</span><span style={{ fontVariantNumeric: 'tabular-nums' }}>+ {fmtF(add)}</span></div>
              <div style={{ height: 1, background: 'rgba(255,255,255,.25)' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}><span style={{ fontSize: 13, fontWeight: 700 }}>Le client paie</span><span style={{ fontSize: 26, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{fmtF(grid + add)}</span></div>
              <span style={{ fontSize: 12, color: C.light }}>DEM {fmtF(fee)} · coursier {fmtF(grid + add - fee)}</span>
            </div>
            <div style={{ borderRadius: 12, background: '#fffaf0', border: '1px solid #f5d9a8', padding: 12, fontSize: 12, lineHeight: 1.5, color: '#7a4a06' }}>
              Avec les anciennes tarifications, le supplément est un coefficient qui multiplie le prix (réglé plus bas). Avec Dakar ville, c’est ce montant fixe ou ce pourcentage.
            </div>
          </div>
        </div>
        {dv.error && <span role="alert" style={{ fontSize: 12.5, color: C.danger }}>{dv.error}</span>}
        {dv.notice && <span role="status" style={{ fontSize: 12.5, color: C.green }}>{dv.notice}</span>}
        {canEdit && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
            <button onClick={dv.cancel} disabled={!dirty} style={{ ...btnSecondary, fontSize: 13, color: C.muted, padding: '10px 16px', minHeight: 42 }}>Annuler</button>
            <button onClick={() => dv.save()} disabled={!dirty || dv.saving} style={{ ...btnPrimary, fontSize: 13, fontWeight: 800, padding: '10px 18px', minHeight: 42, opacity: dirty ? 1 : 0.55 }}>{dv.saving ? 'Enregistrement…' : 'Enregistrer'}</button>
          </div>
        )}
      </section>
      </Fold>

      <details style={{ background: 'rgba(255,255,255,.55)', border: '1px solid rgba(0,119,182,.14)', borderRadius: 14, padding: '14px 18px' }}>
        <summary style={{ cursor: 'pointer', fontSize: 14, fontWeight: 800, color: C.text }}>Ancien coefficient de pointe · <span style={{ color: '#64748b', fontWeight: 700 }}>utilisé seulement par les anciennes tarifications</span></summary>
        <div style={{ marginTop: 14 }}>{legacy}</div>
      </details>
    </div>
  )
}
