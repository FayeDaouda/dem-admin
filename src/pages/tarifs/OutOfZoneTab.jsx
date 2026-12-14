import { useCallback, useEffect, useState } from 'react'
import api from '../../lib/api'
import Fold from '../../components/Fold'
import { C, card, h2, input, btnPrimary, btnSecondary, btnSoft, useDakarVille, same, errMsg } from './shared'

// ── Hors zone (maquette lot 40, écran 8) ─────────────────────────────────────
// Message affiché au client, demandes hors zone par commune (refus comptés
// partout : app, DEM Pro, lien, API), et qui prévenir avant de mettre Dakar
// ville en service.

export default function OutOfZoneTab({ canEdit }) {
  const dv = useDakarVille()
  const [report, setReport] = useState(null)
  const [error, setError] = useState('')
  const [warnBusy, setWarnBusy] = useState(false)
  const [warnMsg, setWarnMsg] = useState('')

  const load = useCallback(() => {
    api.get('/admin/pricing/out-of-zone', { params: { days: 30 } })
      .then(r => { setReport(r.data); setError('') })
      .catch(e => setError(errMsg(e, 'Chargement impossible.')))
  }, [])
  useEffect(() => { load() }, [load])

  if (dv.loading) return <p style={{ color: C.muted }}>Chargement…</p>
  if (!dv.draft) return <p style={{ color: C.danger }}>{dv.error}</p>

  const m = dv.draft.message
  const dirty = !same(dv.saved.message, m)
  const setMsg = patch => dv.setDraft(d => ({ ...d, message: { ...d.message, ...patch } }))
  const field = (label, key, max, area) => (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700 }}>{label}
      {area
        ? <textarea rows={2} value={m[key]} maxLength={max} disabled={!canEdit} onChange={e => setMsg({ [key]: e.target.value })} style={{ ...input, fontSize: 14, fontWeight: 500, padding: '11px 12px', resize: 'vertical' }} />
        : <input value={m[key]} maxLength={max} disabled={!canEdit} onChange={e => setMsg({ [key]: e.target.value })} style={{ ...input, fontSize: 14, fontWeight: key === 'title' ? 700 : 500, padding: '11px 12px' }} />}
    </label>
  )

  async function warnPros() {
    if (!window.confirm(`Envoyer une notification et un SMS aux ${report.toWarn.pros.length} boutiques DEM Pro dont l’adresse de retrait est hors zone ?`)) return
    setWarnBusy(true); setWarnMsg('')
    try { setWarnMsg((await api.post('/admin/pricing/out-of-zone/warn-pros')).data.message) } catch (e) { setWarnMsg(errMsg(e)) } finally { setWarnBusy(false) }
  }

  const max = Math.max(1, ...(report?.places ?? []).map(p => p.count))
  const kpi = { flex: '1 1 140px', borderRadius: 12, padding: 12 }
  const w = report?.toWarn

  return (
    <div>
      <Fold id="horszone-message" title="Message et demandes hors zone">
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start', marginBottom: 18 }}>
        <section aria-labelledby="t-msg" style={{ ...card, flex: '1 1 460px', minWidth: 0, marginBottom: 0, gap: 12 }}>
          <h2 id="t-msg" style={h2}>Message affiché au client</h2>
          {field('Titre', 'title', 60)}
          {field('Message', 'text', 160, true)}
          {field('Aide', 'help', 160)}
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13.5, fontWeight: 600, padding: '6px 0' }}>
            <button type="button" role="switch" aria-checked={m.notifyMe} disabled={!canEdit} onClick={() => setMsg({ notifyMe: !m.notifyMe })}
              style={{ width: 44, height: 26, borderRadius: 999, border: 0, padding: 0, position: 'relative', flex: 'none', cursor: canEdit ? 'pointer' : 'default', background: m.notifyMe ? `linear-gradient(135deg, ${C.cyan}, ${C.blue})` : '#cbd5e1' }}>
              <span style={{ position: 'absolute', top: 3, left: m.notifyMe ? 21 : 3, width: 20, height: 20, borderRadius: 999, background: '#fff', transition: 'left .15s' }} />
            </button>
            Proposer « Me prévenir quand DEM arrive chez moi »
          </label>
          <span style={{ fontSize: 12, lineHeight: 1.5, color: C.muted }}>Le même refus vaut partout : app client, DEM Pro, lien de commande, boutique, API partenaires et Mission. Les anciennes versions de l’app reçoivent aussi ce message.</span>
          {dv.error && <span role="alert" style={{ fontSize: 12.5, color: C.danger }}>{dv.error}</span>}
          {dv.notice && <span role="status" style={{ fontSize: 12.5, color: C.green }}>{dv.notice}</span>}
          {canEdit && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button onClick={dv.cancel} disabled={!dirty} style={{ ...btnSecondary, fontSize: 13, minHeight: 42 }}>Annuler</button>
              <button onClick={() => dv.save()} disabled={!dirty || dv.saving} style={{ ...btnPrimary, fontSize: 13, fontWeight: 800, minHeight: 42, opacity: dirty ? 1 : 0.55 }}>{dv.saving ? 'Enregistrement…' : 'Enregistrer'}</button>
            </div>
          )}
        </section>

        <section aria-labelledby="t-dem" style={{ ...card, flex: '1 1 520px', minWidth: 0, marginBottom: 0, gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2 id="t-dem" style={h2}>Demandes hors zone · 30 jours</h2>
          </div>
          {error && <span role="alert" style={{ fontSize: 12.5, color: C.danger }}>{error}</span>}
          {!report && !error && <span style={{ fontSize: 13, color: C.muted }}>Chargement…</span>}
          {report && (
            <>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ ...kpi, background: `linear-gradient(135deg, ${C.navy}, ${C.blue})`, color: '#fff' }}><div style={{ fontSize: 12, color: C.light, fontWeight: 700 }}>Courses refusées</div><div style={{ fontSize: 26, fontWeight: 800 }}>{report.refused}</div></div>
                <div style={{ ...kpi, background: '#f1f7fb' }}><div style={{ fontSize: 12, color: C.muted, fontWeight: 700 }}>Clients différents</div><div style={{ fontSize: 26, fontWeight: 800, color: C.navy }}>{report.clients}</div></div>
                <div style={{ ...kpi, background: '#f1f7fb' }}><div style={{ fontSize: 12, color: C.muted, fontWeight: 700 }}>« Me prévenir »</div><div style={{ fontSize: 26, fontWeight: 800, color: C.navy }}>{report.notifyMe}</div></div>
              </div>
              {report.places.length === 0 && <span style={{ fontSize: 13, color: C.muted }}>Aucune demande hors zone sur la période. Les refus sont comptés dès que Dakar ville est en service.</span>}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {report.places.map(p => (
                  <div key={p.place} style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 13 }}>
                    <span style={{ flex: '0 0 120px', fontWeight: 600 }}>{p.place}</span>
                    <div style={{ flex: 1, height: 12, borderRadius: 999, background: '#e6f1f7', overflow: 'hidden' }}><div style={{ height: '100%', width: `${Math.round((p.count / max) * 100)}%`, borderRadius: 999, background: `linear-gradient(90deg, ${C.cyan}, ${C.blue})` }} /></div>
                    <span style={{ flex: '0 0 44px', textAlign: 'right', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{p.count}</span>
                  </div>
                ))}
              </div>
              <span style={{ fontSize: 12, color: C.muted }}>Compte le départ ou l’arrivée hors zone. Utile pour choisir où ouvrir après Dakar (le document de tarification prévoit Pikine et Guédiawaye d’abord).</span>
            </>
          )}
        </section>
      </div>
      </Fold>

      {w && (
        <Fold id="horszone-prevenir" title="À prévenir avant la mise en service">
        <section aria-labelledby="t-pro" style={{ background: '#fff8eb', border: '1px solid rgba(245,158,11,.4)', borderRadius: 16, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2 id="t-pro" style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#7c4a03' }}>À prévenir avant la mise en service</h2>
            {canEdit && w.pros.length > 0 && (
              <button onClick={warnPros} disabled={warnBusy} style={{ font: 'inherit', fontSize: 13, fontWeight: 800, color: '#fff', background: 'linear-gradient(135deg, #f59e0b, #d97706)', border: 0, borderRadius: 10, padding: '10px 16px', minHeight: 42, cursor: 'pointer' }}>
                {warnBusy ? 'Envoi…' : 'Prévenir par notification et SMS'}
              </button>
            )}
          </div>
          {warnMsg && <span role="status" style={{ fontSize: 12.5, color: '#7c4a03' }}>{warnMsg}</span>}
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 260px', background: '#fff', borderRadius: 12, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <b style={{ fontSize: 20, color: C.navy }}>{w.pros.length} boutique{w.pros.length > 1 ? 's' : ''} DEM Pro</b>
              <span style={{ fontSize: 12.5, color: C.muted }}>ont leur adresse de retrait hors zone : elles ne pourront plus commander depuis cette adresse.</span>
              {w.pros.length > 0 && (
                <details style={{ fontSize: 12.5 }}>
                  <summary style={{ cursor: 'pointer', color: C.blue, fontWeight: 700 }}>Voir la liste</summary>
                  <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{w.pros.map(p => <li key={p.userId}>{p.name}{p.place ? ` · ${p.place}` : ''}</li>)}</ul>
                </details>
              )}
            </div>
            <div style={{ flex: '1 1 260px', background: '#fff', borderRadius: 12, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <b style={{ fontSize: 20, color: C.navy }}>{w.favorites} adresse{w.favorites > 1 ? 's' : ''} favorite{w.favorites > 1 ? 's' : ''}</b>
              <span style={{ fontSize: 12.5, color: C.muted }}>de clients sont hors zone : elles s’afficheront grisées.</span>
            </div>
            <div style={{ flex: '1 1 260px', background: '#fff', borderRadius: 12, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <b style={{ fontSize: 20, color: C.navy }}>{w.scheduled} course{w.scheduled > 1 ? 's' : ''} ou tournée{w.scheduled > 1 ? 's' : ''} programmée{w.scheduled > 1 ? 's' : ''}</b>
              <span style={{ fontSize: 12.5, color: C.muted }}>ont un point hors zone : à revoir avec le client ou le Pro.</span>
            </div>
          </div>
          <button onClick={load} style={{ ...btnSoft, alignSelf: 'flex-start' }}>Recompter</button>
        </section>
        </Fold>
      )}
    </div>
  )
}
