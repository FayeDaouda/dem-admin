import { useState, useEffect, useCallback } from 'react'
import api from '../../lib/api'

// Passes payés par les chefs de flotte (maquette G du 15/12) : tarifs par
// coursier (Super), achats des chefs, passes d'une flotte (fiche chef).
// Serveur : chef-passes.service.js (GET/PUT /admin/passes/chef-plans,
// GET /admin/passes/chef-purchases, GET /admin/chefs-de-flotte/:id/passes).

const C = { ink: '#101828', text: '#3B4A63', muted: '#52627A', line: '#E1EAF1', field: '#CBD8E3', soft: '#F6F9FB' }
const card = { background: '#fff', border: `1px solid ${C.line}`, borderRadius: 18, padding: '22px 24px', boxSizing: 'border-box' }
const lbl = { fontSize: 11, fontWeight: 700, letterSpacing: '.6px', textTransform: 'uppercase', color: C.muted }
const btn = { padding: '9px 16px', borderRadius: 12, border: 'none', background: 'linear-gradient(135deg,#22D3EE,#00B4D8 55%,#0EA5C6)', color: C.ink, boxShadow: '0 8px 20px -8px rgba(0,180,216,.7)', font: '700 13px Montserrat,sans-serif', cursor: 'pointer' }
const ghost = { padding: '8px 14px', borderRadius: 12, border: `1px solid ${C.field}`, background: '#fff', color: C.ink, font: '700 13px Montserrat,sans-serif', cursor: 'pointer' }
const inp = { border: `1px solid ${C.field}`, borderRadius: 10, padding: '8px 10px', font: '600 15px Montserrat,sans-serif', color: C.ink, width: 120, boxSizing: 'border-box' }

const F = n => `${Math.round(Number(n) || 0).toLocaleString('fr-FR').replace(/\u202f/g, ' ')} F`
const errText = e => e?.response?.data?.message ?? 'Erreur, réessayez.'
const PLAN = { DAY: '1 jour', TEN_DAYS: '10 jours', MONTH: '1 mois' }
const METHOD = { WALLET: 'Portefeuille', WAVE: 'Wave', ORANGE_MONEY: 'Orange Money' }
const ICON = {
  DAY:      { bg: 'linear-gradient(135deg,#22D3EE,#0891B2)', glow: 'rgba(8,145,178,.7)', path: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></> },
  TEN_DAYS: { bg: 'linear-gradient(135deg,#FCD34D,#F59E0B)', glow: 'rgba(245,158,11,.7)', path: <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" /> },
  MONTH:    { bg: 'linear-gradient(135deg,#A78BFA,#7C3AED)', glow: 'rgba(124,58,237,.6)', path: <><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M4 10h16M9 3v4M15 3v4" /></> },
}
const NOTE = {
  DAY: 'Même prix que l’indépendant. Mis en avant chez le chef.',
  TEN_DAYS: 'Prix par coursier, payé d’avance par le chef.',
  MONTH: 'Chefs seulement. Rapport de la semaine chaque lundi.',
}
const when = d => new Date(d).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const day = d => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })

function PlanIcon({ code }) {
  const i = ICON[code] ?? ICON.DAY
  return (
    <span style={{ width: 40, height: 40, borderRadius: 13, background: i.bg, display: 'grid', placeItems: 'center', boxShadow: `0 10px 18px -8px ${i.glow}`, flex: 'none' }}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{i.path}</svg>
    </span>
  )
}

function Msg({ msg }) {
  if (!msg) return null
  return <div style={{ fontSize: 13, fontWeight: 600, padding: '10px 14px', borderRadius: 12, background: msg.ok ? '#ECFDF3' : '#FEF3F2', color: msg.ok ? '#027A48' : '#B42318' }}>{msg.text}</div>
}

// ── Tarifs des chefs ─────────────────────────────────────────────────────────
export function ChefPlansCard({ canEdit }) {
  const [plans, setPlans] = useState(null)
  const [editing, setEditing] = useState(null)
  const [price, setPrice] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)

  const load = useCallback(() => {
    api.get('/admin/passes/chef-plans').then(r => setPlans(r.data)).catch(() => setPlans([]))
  }, [])
  useEffect(() => { load() }, [load])

  async function save(code) {
    setBusy(true); setMsg(null)
    try {
      const r = await api.put('/admin/passes/chef-plans', { plans: [{ code, price: Number.parseInt(price || '0', 10) }] })
      setPlans(r.data); setEditing(null); setMsg({ ok: true, text: 'Tarif des chefs enregistré.' })
    } catch (e) { setMsg({ ok: false, text: errText(e) }) } finally { setBusy(false) }
  }

  if (!plans?.length) return null
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div>
        <div style={{ fontSize: 20, fontWeight: 900 }}>Passes des chefs de flotte</div>
        <div style={{ fontSize: 14, color: C.text, marginTop: 4 }}>Le chef paie d’avance le passe de chacun de ses coursiers. Ses coursiers ne paient rien et ne voient pas ces prix.</div>
      </div>
      <Msg msg={msg} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
        {plans.map(p => (
          <div key={p.code} style={{ ...card, display: 'flex', flexDirection: 'column', gap: 10, ...(p.code === 'DAY' ? { border: '2px solid #00B4D8' } : {}) }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <PlanIcon code={p.code} />
              <div style={{ fontSize: 17, fontWeight: 900 }}>{p.label}{p.code === 'MONTH' ? ' · 30 jours' : ''}</div>
              {p.code === 'DAY' && <span style={{ marginLeft: 'auto', fontSize: 11, fontWeight: 800, padding: '4px 10px', borderRadius: 999, background: '#E0F7FB', color: '#065A70' }}>Mis en avant</span>}
            </div>
            {editing === p.code ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <input style={inp} inputMode="numeric" value={price} onChange={e => setPrice(e.target.value.replace(/[^\d]/g, ''))} aria-label={`Prix ${p.label}`} autoFocus />
                <span style={{ fontSize: 13, color: C.muted, fontWeight: 600 }}>F par coursier</span>
                <button type="button" style={ghost} onClick={() => setEditing(null)} disabled={busy}>Annuler</button>
                <button type="button" style={btn} onClick={() => save(p.code)} disabled={busy}>{busy ? '…' : 'Enregistrer'}</button>
              </div>
            ) : (
              <div style={{ fontSize: 26, fontWeight: 900 }}>{F(p.price)} <span style={{ fontSize: 13, fontWeight: 600, color: C.muted }}>par coursier</span></div>
            )}
            <div style={{ fontSize: 13, color: C.text }}>{NOTE[p.code]}</div>
            {canEdit && editing !== p.code && (
              <button type="button" style={{ ...ghost, alignSelf: 'flex-start' }} onClick={() => { setEditing(p.code); setPrice(String(p.price)) }}>Modifier</button>
            )}
          </div>
        ))}
      </div>
      <div style={{ fontSize: 12, color: C.muted }}>Prix réglés par le Super. Un passe déjà payé garde son prix. Un passe acheté pendant un passe en cours commence à sa fin.</div>
    </div>
  )
}

// ── Achats des chefs ─────────────────────────────────────────────────────────
function PurchasesTable({ rows, showChef }) {
  if (!rows.length) return <div style={{ fontSize: 13, color: C.muted }}>Aucun achat pour le moment.</div>
  const th = { fontSize: 11, fontWeight: 700, letterSpacing: '.6px', textTransform: 'uppercase', color: C.muted, textAlign: 'left', padding: '10px 12px', borderBottom: `1px solid ${C.line}`, whiteSpace: 'nowrap' }
  const td = { fontSize: 14, padding: 12, borderBottom: '1px solid #EDF2F6', whiteSpace: 'nowrap' }
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: 'Montserrat, sans-serif' }}>
        <thead><tr><th style={th}>Date</th>{showChef && <th style={th}>Chef</th>}<th style={th}>Coursiers</th><th style={th}>Formule</th><th style={th}>Montant</th><th style={th}>Moyen</th><th style={th}>État</th></tr></thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.batchId}>
              <td style={td}>{when(r.createdAt)}</td>
              {showChef && <td style={{ ...td, fontWeight: 700 }}>{r.chefName}</td>}
              <td style={{ ...td, whiteSpace: 'normal' }}>{r.drivers.length > 3 ? `${r.drivers.length} coursiers` : r.drivers.join(', ')}</td>
              <td style={td}>{PLAN[r.plan] ?? r.plan}</td>
              <td style={{ ...td, fontWeight: 800 }}>{F(r.amount)}</td>
              <td style={td}>{METHOD[r.method] ?? r.method ?? '—'}</td>
              <td style={td}><span style={{ fontSize: 12, fontWeight: 800, padding: '4px 10px', borderRadius: 999, ...(r.status === 'PAID' ? { background: '#ECFDF3', color: '#067647' } : { background: '#FFFAEB', color: '#B54708' }) }}>{r.status === 'PAID' ? 'Payé' : 'En attente'}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function ChefPurchasesCard() {
  const [rows, setRows] = useState(null)
  const [chef, setChef] = useState('')
  useEffect(() => {
    api.get('/admin/passes/chef-purchases').then(r => setRows(r.data)).catch(() => setRows([]))
  }, [])
  if (!rows) return null
  const chefs = [...new Map(rows.map(r => [r.chefId, r.chefName])).entries()]
  const shown = chef ? rows.filter(r => r.chefId === chef) : rows
  const month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0)
  const monthTotal = rows.filter(r => r.status === 'PAID' && new Date(r.createdAt) >= month).reduce((s, r) => s + r.amount, 0)
  return (
    <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 18, fontWeight: 900, flex: 1 }}>Achats des chefs</div>
        <div style={{ borderRadius: 12, background: C.soft, padding: '8px 12px' }}><span style={lbl}>Ce mois-ci </span><strong>{F(monthTotal)}</strong></div>
        {chefs.length > 1 && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: C.text }}>Chef
            <select value={chef} onChange={e => setChef(e.target.value)} style={{ border: `1px solid ${C.field}`, borderRadius: 10, padding: '8px 10px', font: '600 13px Montserrat,sans-serif' }}>
              <option value="">Tous</option>
              {chefs.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
        )}
      </div>
      <PurchasesTable rows={shown} showChef />
    </div>
  )
}

// ── Fiche chef › Passes de la flotte ────────────────────────────────────────
const STATUS = {
  NONE:   { color: '#B42318', text: d => (d.endedAt ? `Sans passe depuis le ${day(d.endedAt)}` : 'Jamais activé') },
  ENDING: { color: '#B54708', text: d => `Finit le ${day(d.until)}` },
  ACTIVE: { color: '#067647', text: d => `Jusqu’au ${day(d.until)}` },
}

export function ChefFleetPasses({ chefId }) {
  const [data, setData] = useState(null)
  const [rows, setRows] = useState([])
  useEffect(() => {
    api.get(`/admin/chefs-de-flotte/${chefId}/passes`).then(r => setData(r.data)).catch(() => setData(false))
    api.get('/admin/passes/chef-purchases', { params: { chefId } }).then(r => setRows(r.data)).catch(() => setRows([]))
  }, [chefId])
  if (!data || data.demFleet || !data.drivers?.length) return null
  return (
    <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 12, marginTop: 16, fontFamily: 'Montserrat, sans-serif', color: C.ink }}>
      <div style={{ fontSize: 18, fontWeight: 900 }}>Passes de la flotte</div>
      <div style={{ fontSize: 13, color: C.text }}>
        {data.counts.active} en route · {data.counts.ending} finit bientôt · {data.counts.none} sans passe. La même liste que voit le chef. Pour offrir des jours à un coursier : sa fiche › Passe.
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
        {data.drivers.map(d => {
          const s = STATUS[d.status] ?? STATUS.NONE
          return (
            <div key={d.id} style={{ border: `1px solid ${C.line}`, borderRadius: 14, padding: 12 }}>
              <div style={{ fontWeight: 800 }}>{d.firstName}</div>
              <div style={{ fontSize: 12, fontWeight: 700, color: s.color, marginTop: 4 }}>{s.text(d)}</div>
            </div>
          )
        })}
      </div>
      <div style={{ ...lbl, marginTop: 4 }}>Passes payés par ce chef</div>
      <PurchasesTable rows={rows} showChef={false} />
    </div>
  )
}
