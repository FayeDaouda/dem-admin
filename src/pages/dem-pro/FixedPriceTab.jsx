import { useState, useEffect, useCallback } from 'react'
import api from '../../lib/api'
import { formatF } from '../../lib/format'

// ── Prix fixe des courses d'un compte DEM Pro (maquette SphXQ2NPkAonTUYdTZgjRk, A) ──
// GET/POST/PATCH /admin/dem-pro/:id/fixed-price (dem_pro.fixed-price.js côté
// serveur). Réglage par le SUPER seulement (`canEdit`) ; les autres rôles
// qui ouvrent la fiche voient l'état et l'historique.

const fmtShort = (d) => (d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '—')
const isoDay = (d) => {
  const x = new Date(d)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}
// Fin choisie au jour près : valable jusqu'à la fin de ce jour (heure de Dakar = UTC)
const endOfDay = (s) => new Date(`${s}T23:59:59Z`).toISOString()
const startOfDay = (s) => (s === isoDay(new Date()) ? null : new Date(`${s}T00:00:00Z`).toISOString())

const END_LABELS = {
  MAX: (r) => `Max atteint le ${fmtShort(r.endedAt)}`,
  DATE: () => 'Date de fin',
  STOPPED: (r) => `Arrêté le ${fmtShort(r.endedAt)}`,
}

export default function FixedPriceTab({ accountId, canEdit = false }) {
  const [state, setState] = useState(null) // { key, data?, error? }
  const [version, setVersion] = useState(0)
  const key = `${accountId}|${version}`
  const reload = useCallback(() => setVersion(v => v + 1), [])

  useEffect(() => {
    let cancelled = false
    api.get(`/admin/dem-pro/${accountId}/fixed-price`)
      .then(r => { if (!cancelled) setState({ key, data: r.data }) })
      .catch(e => { if (!cancelled) setState({ key, error: e.response?.data?.message ?? 'Erreur de chargement.' }) })
    return () => { cancelled = true }
  }, [accountId, key])

  if (state?.key !== key && !state?.data) return <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: 30 }}>Chargement…</div>
  if (state.error) return <div style={{ color: 'var(--danger)', textAlign: 'center', padding: 30 }}>{state.error}</div>

  const { current, history, last30, defaults } = state.data
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, fontFamily: 'Montserrat, sans-serif', color: '#101828' }}>
      {current
        ? <CurrentCard accountId={accountId} fp={current} canEdit={canEdit} onDone={reload} />
        : <FormCard accountId={accountId} canEdit={canEdit} last30={last30} defaultFee={defaults?.demFee ?? 100} onDone={reload} />}
      <HistoryCard rows={history} />
    </div>
  )
}

function TagIcon() {
  return (
    <span style={iconTile}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20.6 13.4l-7.2 7.2a2 2 0 01-2.8 0L3 13V3h10l7.6 7.6a2 2 0 010 2.8z" /><circle cx="7.5" cy="7.5" r="1.5" /></svg>
    </span>
  )
}

function FormCard({ accountId, canEdit, last30, defaultFee, onDone }) {
  const today = isoDay(new Date())
  const [price, setPrice] = useState(1000)
  const [demFee, setDemFee] = useState(defaultFee)
  const [startsAt, setStartsAt] = useState(today)
  const [endsAt, setEndsAt] = useState(isoDay(Date.now() + 30 * 86_400_000))
  const [maxOrders, setMaxOrders] = useState(200)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const p = Number(price) || 0
  const f = Number(demFee) || 0
  const n = Number(maxOrders) || 0
  const driver = Math.max(0, p - f)
  const saving = last30?.count && last30.avgTotal != null ? Math.max(0, (last30.avgTotal - p) * last30.count) : null

  const submit = async () => {
    setBusy(true); setError('')
    try {
      await api.post(`/admin/dem-pro/${accountId}/fixed-price`, {
        price: p, demFee: f, maxOrders: n, endsAt: endOfDay(endsAt), ...(startOfDay(startsAt) ? { startsAt: startOfDay(startsAt) } : {}),
      })
      onDone()
    } catch (e) {
      setError(e.response?.data?.message ?? 'Activation impossible.')
    } finally { setBusy(false) }
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.35fr) minmax(0, 1fr)', gap: 20, alignItems: 'start' }}>
      <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <TagIcon />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 19, fontWeight: 900 }}>Prix fixe des courses</div>
            <div style={{ fontSize: 13, color: '#3B4A63' }}>Chaque course de ce compte coûte le même prix, quelle que soit la distance.</div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 14 }}>
          <Field label="Prix d’une course" suffix="F"><input type="number" min="0" step="50" value={price} onChange={e => setPrice(e.target.value)} disabled={!canEdit} style={input} /></Field>
          <Field label="Part DEM" suffix="F"><input type="number" min="0" step="50" value={demFee} onChange={e => setDemFee(e.target.value)} disabled={!canEdit} style={input} /></Field>
          <Field label="Début"><input type="date" min={today} value={startsAt} onChange={e => setStartsAt(e.target.value)} disabled={!canEdit} style={input} /></Field>
          <Field label="Fin"><input type="date" min={startsAt || today} value={endsAt} onChange={e => setEndsAt(e.target.value)} disabled={!canEdit} style={input} /></Field>
          <Field label="Nombre max de courses" span><input type="number" min="1" step="1" value={maxOrders} onChange={e => setMaxOrders(e.target.value)} disabled={!canEdit} style={input} /></Field>
        </div>

        <div style={{ borderRadius: 14, background: '#F0FBFE', border: '1px solid #BDEBF6', padding: '14px 16px', display: 'flex', gap: 18, flexWrap: 'wrap' }}>
          <div><div style={lbl}>Le Pro paie</div><div style={{ fontSize: 20, fontWeight: 900, marginTop: 2 }}>{formatF(p)}</div></div>
          <div><div style={lbl}>Le coursier touche</div><div style={{ fontSize: 20, fontWeight: 900, marginTop: 2, color: '#067647' }}>{formatF(driver)}</div></div>
          <div><div style={lbl}>DEM garde</div><div style={{ fontSize: 20, fontWeight: 900, marginTop: 2 }}>{formatF(f)}</div></div>
        </div>

        <div style={{ fontSize: 13, color: '#3B4A63', lineHeight: 1.5 }}>
          Valable pour la course simple, la livraison groupée (chaque arrêt au prix fixe), la course programmée et les livraisons de l’API.
          Pas de majoration aux heures de pointe. Prend fin le {fmtShort(endsAt)} ou à la {n || '…'}<sup>e</sup> course, au premier des deux.
        </div>

        {error && <div style={{ fontSize: 13, fontWeight: 700, color: '#B42318' }}>{error}</div>}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          {canEdit
            ? <button type="button" style={{ ...btn, opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={submit}>{busy ? 'Activation…' : 'Activer le prix fixe'}</button>
            : null}
          <span style={{ fontSize: 12, color: '#52627A' }}>Réservé au Super · inscrit dans le journal</span>
        </div>
      </div>

      <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ fontSize: 16, fontWeight: 900 }}>Ce que ça change sur ses dernières courses</div>
        <div style={{ fontSize: 13, color: '#3B4A63' }}>Comparaison avec le tarif normal par zone, sur ses 30 derniers jours.</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <Row label="Prix moyen d’une course" value={last30?.avgTotal != null ? formatF(last30.avgTotal) : '—'} />
          <Row label="Avec le prix fixe" value={formatF(p)} color="#0E7490" />
          <Row label="Courses sur 30 jours" value={last30?.count ?? 0} />
          <div style={{ height: 1, background: '#EDF2F6', margin: '4px 0' }} />
          <Row label="Économie pour le Pro" value={saving != null ? `≈ ${formatF(saving)}` : '—'} color="#067647" />
          <Row label="Manque à gagner coursiers" value={saving != null ? `≈ ${formatF(saving)}` : '—'} color="#B54708" />
        </div>
        <div style={{ fontSize: 12, color: '#52627A' }}>Estimation seulement, pour aider à fixer le prix.</div>
      </div>
    </div>
  )
}

function CurrentCard({ accountId, fp, canEdit, onDone }) {
  const [editing, setEditing] = useState(false)
  const [endsAt, setEndsAt] = useState(isoDay(fp.endsAt))
  const [maxOrders, setMaxOrders] = useState(fp.maxOrders)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const now = Date.now()
  const upcoming = new Date(fp.startsAt).getTime() > now
  const daysLeft = Math.max(0, Math.ceil((new Date(fp.endsAt).getTime() - now) / 86_400_000))
  const pct = fp.maxOrders ? Math.min(100, (fp.used / fp.maxOrders) * 100) : 0

  const call = async (fn) => {
    setBusy(true); setError('')
    try { await fn(); onDone() } catch (e) { setError(e.response?.data?.message ?? 'Action impossible.') } finally { setBusy(false) }
  }
  const save = () => call(() => api.patch(`/admin/dem-pro/${accountId}/fixed-price/${fp.id}`, { endsAt: endOfDay(endsAt), maxOrders: Number(maxOrders) }))
  const stop = () => {
    if (!window.confirm('Arrêter le prix fixe maintenant ? Les prochaines courses reviendront au tarif normal.')) return
    call(() => api.post(`/admin/dem-pro/${accountId}/fixed-price/${fp.id}/stop`))
  }

  return (
    <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 18, border: '2px solid transparent', background: 'linear-gradient(#fff,#fff) padding-box, linear-gradient(135deg,#00B4D8,#A78BFA,#F5B942) border-box' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
        <TagIcon />
        <div style={{ flex: 1, minWidth: 240 }}>
          <div style={{ fontSize: 19, fontWeight: 900 }}>Prix fixe {upcoming ? 'à venir' : 'en cours'} · {formatF(fp.price)} la course</div>
          <div style={{ fontSize: 13, color: '#3B4A63' }}>Du {fmtShort(fp.startsAt)} au {fmtShort(fp.endsAt)} · coursier {formatF(fp.driverPrice)}, DEM {formatF(fp.demFee)}{fp.createdByName ? ` · activé par ${fp.createdByName} (Super)` : ''}</div>
        </div>
        <span style={{ fontSize: 12, fontWeight: 800, padding: '6px 12px', borderRadius: 999, background: upcoming ? '#EEF4FF' : '#ECFDF3', color: upcoming ? '#3538CD' : '#067647' }}>{upcoming ? `À partir du ${fmtShort(fp.startsAt)}` : 'En cours'}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 12 }}>
        <Tile label="Courses au prix fixe" value={`${fp.used} / ${fp.maxOrders}`} />
        <Tile label="Jours restants" value={daysLeft} />
        <Tile label="Économie du Pro" value={formatF(fp.savedTotal)} color="#067647" />
        <Tile label="Payé aux coursiers" value={formatF(fp.paidToDrivers ?? 0)} />
      </div>
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700, color: '#52627A', marginBottom: 6 }}>
          <span>{fp.used} course{fp.used > 1 ? 's' : ''} faite{fp.used > 1 ? 's' : ''}</span><span>{fp.remaining} restante{fp.remaining > 1 ? 's' : ''}</span>
        </div>
        <div style={{ height: 10, borderRadius: 999, background: '#E6F4F8', overflow: 'hidden' }}>
          <div style={{ width: `${pct}%`, height: '100%', borderRadius: 999, background: 'linear-gradient(90deg,#22D3EE,#00B4D8)' }} />
        </div>
      </div>
      {editing && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 14 }}>
          <Field label="Fin"><input type="date" min={isoDay(new Date())} value={endsAt} onChange={e => setEndsAt(e.target.value)} style={input} /></Field>
          <Field label="Nombre max de courses"><input type="number" min={fp.used + 1} value={maxOrders} onChange={e => setMaxOrders(e.target.value)} style={input} /></Field>
        </div>
      )}
      {error && <div style={{ fontSize: 13, fontWeight: 700, color: '#B42318' }}>{error}</div>}
      {canEdit && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {editing
            ? <>
              <button type="button" style={btn} disabled={busy} onClick={save}>Enregistrer</button>
              <button type="button" style={ghost} disabled={busy} onClick={() => setEditing(false)}>Annuler</button>
            </>
            : <button type="button" style={ghost} onClick={() => setEditing(true)}>Modifier la fin ou le nombre</button>}
          <button type="button" style={stopBtn} disabled={busy} onClick={stop}>Arrêter maintenant</button>
        </div>
      )}
    </div>
  )
}

function HistoryCard({ rows }) {
  return (
    <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ fontSize: 16, fontWeight: 900 }}>Prix fixes précédents</div>
      {!rows?.length
        ? <div style={{ fontSize: 13, color: '#52627A' }}>Aucun prix fixe pour ce compte jusqu’ici.</div>
        : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr>{['Période', 'Prix', 'Coursier', 'Courses', 'Fin', 'Par'].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.id}>
                    <td style={td}>{fmtShort(r.startsAt)} → {fmtShort(r.endsAt)}</td>
                    <td style={{ ...td, fontWeight: 800 }}>{formatF(r.price)}</td>
                    <td style={td}>{formatF(r.driverPrice)}</td>
                    <td style={td}>{r.used} / {r.maxOrders}</td>
                    <td style={td}><span style={{ fontSize: 12, fontWeight: 800, padding: '4px 10px', borderRadius: 999, ...(r.endReason === 'MAX' ? { background: '#EEF4FF', color: '#3538CD' } : r.endReason === 'STOPPED' ? { background: '#FFF5F4', color: '#B42318' } : { background: '#F2F4F7', color: '#344054' }) }}>{(END_LABELS[r.endReason] ?? END_LABELS.DATE)(r)}</span></td>
                    <td style={td}>{r.createdByName ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
    </div>
  )
}

function Field({ label, suffix, span, children }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, ...(span ? { gridColumn: 'span 2' } : {}) }}>
      <span style={lbl}>{label}{suffix ? ` (${suffix})` : ''}</span>
      {children}
    </label>
  )
}

function Row({ label, value, color }) {
  return <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}><span>{label}</span><b style={color ? { color } : undefined}>{value}</b></div>
}

function Tile({ label, value, color }) {
  return <div style={{ borderRadius: 14, background: '#F6F9FB', padding: 14 }}><div style={lbl}>{label}</div><div style={{ fontSize: 22, fontWeight: 900, marginTop: 4, ...(color ? { color } : {}) }}>{value}</div></div>
}

const card    = { background: '#fff', border: '1px solid #E1EAF1', borderRadius: 18, padding: '22px 24px', boxSizing: 'border-box' }
const lbl     = { fontSize: 11, fontWeight: 700, letterSpacing: 0.6, textTransform: 'uppercase', color: '#52627A' }
const input   = { border: '1px solid #CBD8E3', borderRadius: 12, padding: '11px 12px', font: '700 15px Montserrat, sans-serif', color: '#101828', background: '#fff', width: '100%', boxSizing: 'border-box' }
const btn     = { padding: '12px 20px', borderRadius: 12, border: 'none', background: 'linear-gradient(135deg,#22D3EE,#00B4D8 55%,#0EA5C6)', color: '#101828', boxShadow: '0 8px 20px -8px rgba(0,180,216,.7)', font: '800 14px Montserrat, sans-serif', cursor: 'pointer' }
const ghost   = { padding: '10px 16px', borderRadius: 12, border: '1px solid #CBD8E3', background: '#fff', color: '#101828', font: '700 13px Montserrat, sans-serif', cursor: 'pointer' }
const stopBtn = { padding: '10px 16px', borderRadius: 12, border: '1px solid #FDA29B', background: '#FFF5F4', color: '#B42318', font: '800 13px Montserrat, sans-serif', cursor: 'pointer' }
const iconTile = { width: 44, height: 44, flexShrink: 0, borderRadius: 14, background: 'linear-gradient(135deg,#22D3EE,#0891B2)', display: 'grid', placeItems: 'center', boxShadow: '0 10px 18px -8px rgba(8,145,178,.7)' }
const th = { fontSize: 11, fontWeight: 700, letterSpacing: 0.6, textTransform: 'uppercase', color: '#52627A', textAlign: 'left', padding: '10px 12px', borderBottom: '1px solid #E1EAF1', whiteSpace: 'nowrap' }
const td = { fontSize: 14, padding: 12, borderBottom: '1px solid #EDF2F6', whiteSpace: 'nowrap' }
