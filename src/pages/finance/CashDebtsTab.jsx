import { useState, useEffect, useCallback } from 'react'
import { Banknote, Users, Gauge, AlertTriangle, Lock, X } from 'lucide-react'
import api from '../../lib/api'
import { glass, glassInput } from '../../lib/glassStyles'
import { formatF } from '../../lib/format'
import StatCard from '../../components/StatCard'
import InfoTip from '../../components/InfoTip'

// Finance › Paiements › Espèces à reverser — lien de commande DEM Pro payé en
// espèces à l'arrivée : le coursier garde l'argent des articles, la boutique
// le voit « en attente de reversement » (bloqué) jusqu'à ce que le coursier
// le reverse à DEM (en ligne, ou en main propre confirmé ici). Serveur :
// orders/driver-cash-debt.service.js (#90), routes Super / Finance.
const NEAR_CAP = 0.8

const DEBT_STATUS = { OPEN: 'À reverser', PAID: 'Reversée', CANCELLED: 'Annulée' }
const CANCEL_MODE = { RELEASE: 'Libérée (DEM absorbe)', TAKE_BACK: 'Reprise à la boutique' }
const REMIT_METHOD = { ONLINE: 'En ligne', MANUAL: 'En main propre' }
const REMIT_STATUS = { PENDING: 'En attente', PAID: 'Reçu', FAILED: 'Échec', CANCELLED: 'Annulé' }
const PM_LABELS = { WAVE: 'Wave', ORANGE_MONEY: 'Orange Money' }

const dateFr = (d) => d ? new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'
const dateTimeFr = (d) => d ? new Date(d).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'

const GRACE_CHOICES = [24, 48, 72]

// Retard de plus de 2 h : plus de courses, sauf déblocage temporaire par DEM
function StateBadge({ d }) {
  if (!d.blocked && !d.graceUntil) return null
  const [text, color, bg] = d.graceUntil
    ? [`Débloqué jusqu'au ${dateTimeFr(d.graceUntil)}`, '#0077b6', 'rgba(0,119,182,0.10)']
    : ['Bloqué', '#c53030', 'rgba(229,62,62,0.10)']
  return <span style={{ fontSize: 11, fontWeight: 700, color, background: bg, padding: '3px 8px', borderRadius: 999, whiteSpace: 'nowrap' }}>{text}</span>
}

function errorText(err, fallback) {
  const status = err?.response?.status
  if (status === 404 && !err?.response?.data?.message) return 'Disponible après la mise en production du serveur #90.'
  if (status === 403) return 'Réservé aux rôles Super et Finance.'
  return err?.response?.data?.message || fallback
}

export default function CashDebtsTab() {
  const [data, setData]       = useState(null)   // { cap, drivers }
  const [error, setError]     = useState(null)
  const [loading, setLoading] = useState(true)
  const [openId, setOpenId]   = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get('/admin/finance/driver-cash-debts')
      setData(res.data)
      setError(null)
    } catch (err) {
      setError(errorText(err, 'Impossible de charger les sommes à reverser.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  if (loading && !data) return <div style={{ ...glass, padding: 20, color: 'var(--text-muted)', fontSize: 13 }}>Chargement…</div>
  if (error) return <div style={{ ...glass, padding: 20, fontSize: 13, color: error.startsWith('Disponible') ? 'var(--text-muted)' : '#e53e3e' }}>{error}</div>

  const cap = data?.cap ?? 0
  const drivers = data?.drivers ?? []
  const total = drivers.reduce((s, d) => s + d.totalDue, 0)
  const nearCap = drivers.filter(d => cap > 0 && d.totalDue >= cap * NEAR_CAP)
  const blocked = drivers.filter(d => d.blocked)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
        <StatCard icon={Banknote} label="Total à reverser" value={formatF(total)} sub="Argent des articles encaissé en espèces par les coursiers" />
        <StatCard icon={Users} label="Coursiers concernés" value={drivers.length} />
        <StatCard icon={Gauge} label="Plafond par coursier" value={formatF(cap)} sub="Réglage driver_cash_link_cap (aussi plafond par commande)" />
        <StatCard icon={AlertTriangle} label="Proches du plafond" value={nearCap.length} color={nearCap.length ? '#dd6b20' : 'var(--primary)'} sub={`À ${Math.round(NEAR_CAP * 100)} % ou plus : bientôt bloqués pour les espèces`} />
        <StatCard icon={Lock} label="Bloqués" value={blocked.length} color={blocked.length ? '#c53030' : 'var(--primary)'} sub="Argent non rendu 2 h après la livraison : plus de courses" />
      </div>

      <div style={{ ...glass, padding: '18px 20px' }}>
        <h2 style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Espèces à reverser par les coursiers<InfoTip text="Commandes du lien boutique payées en espèces à l'arrivée : la boutique voit l'argent des articles « en attente de reversement » (bloqué) jusqu'au reversement du coursier à DEM, en ligne (Wave / Orange Money) ou en main propre confirmé ici." size={13} /></h2>
        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14 }}>
          Au-delà du plafond, le coursier ne peut plus encaisser d'espèces sur ces commandes tant qu'il n'a pas reversé. Un reversement libère l'argent des boutiques, du plus ancien au plus récent.
        </p>
        {drivers.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Aucune somme à reverser.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: 720, borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={thStyle}>Coursier</th><th style={thStyle}>Téléphone</th><th style={{ ...thStyle, textAlign: 'right' }}>Montant dû</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>Courses</th><th style={thStyle}>Plus ancienne</th><th style={thStyle}>Part du plafond</th><th style={thStyle}>État</th><th style={thStyle}></th>
                </tr>
              </thead>
              <tbody>
                {drivers.map(d => {
                  const ratio = cap > 0 ? d.totalDue / cap : 0
                  const warn = ratio >= NEAR_CAP
                  return (
                    <tr key={d.driverId} style={warn ? { background: 'rgba(221,107,32,0.06)' } : undefined}>
                      <td style={{ ...tdStyle, fontWeight: 600 }}>{d.name ?? '—'}</td>
                      <td style={tdStyle}>{d.phone ?? '—'}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700 }}>{formatF(d.totalDue)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right' }}>{d.debts}</td>
                      <td style={tdStyle}>{dateFr(d.oldestAt)}</td>
                      <td style={tdStyle}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div style={{ flex: 1, minWidth: 60, height: 6, borderRadius: 3, background: 'rgba(0,0,0,0.06)', overflow: 'hidden' }}>
                            <div style={{ width: `${Math.min(100, Math.round(ratio * 100))}%`, height: '100%', background: warn ? '#dd6b20' : 'var(--primary)' }} />
                          </div>
                          <span style={{ fontSize: 11, fontWeight: 700, color: warn ? '#dd6b20' : 'var(--text-muted)' }}>{Math.round(ratio * 100)} %</span>
                        </div>
                      </td>
                      <td style={tdStyle}><StateBadge d={d} /></td>
                      <td style={{ ...tdStyle, textAlign: 'right' }}><button onClick={() => setOpenId(d.driverId)} style={btnOutline}>Détail</button></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {openId && <DriverPanel driverId={openId} onClose={() => setOpenId(null)} onChanged={load} />}
    </div>
  )
}

function DriverPanel({ driverId, onClose, onChanged }) {
  const [detail, setDetail]   = useState(null)
  const [error, setError]     = useState(null)
  const [receive, setReceive] = useState(null)   // { amount, note } | null
  const [cancel, setCancel]   = useState(null)   // { debt, mode, note } | null
  const [grace, setGrace]     = useState(null)   // { hours, note } | null — hours 0 = retirer
  const [busy, setBusy]       = useState(false)
  const [notice, setNotice]   = useState(null)

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/admin/finance/driver-cash-debts/${driverId}`)
      setDetail(res.data)
      setError(null)
    } catch (err) {
      setError(errorText(err, 'Impossible de charger le détail du coursier.'))
    }
  }, [driverId])

  useEffect(() => { load() }, [load])

  async function submitReceive() {
    const amount = Number(receive.amount)
    if (!Number.isInteger(amount) || amount <= 0) { setNotice({ error: 'Le montant doit être un entier positif (FCFA).' }); return }
    if (!receive.note.trim()) { setNotice({ error: 'Le motif est obligatoire.' }); return }
    setBusy(true)
    try {
      const res = await api.post(`/admin/finance/driver-cash-debts/${driverId}/receive`, { amount, note: receive.note.trim() })
      setNotice({ ok: `${formatF(amount)} reçus. Reste dû : ${formatF(res.data?.owed ?? 0)}. L'argent des boutiques concernées est libéré.` })
      setReceive(null)
      await load(); onChanged()
    } catch (err) {
      setNotice({ error: errorText(err, 'Le reversement n\'a pas pu être enregistré.') })
    } finally { setBusy(false) }
  }

  async function submitGrace() {
    if (!grace.note.trim()) { setNotice({ error: 'Le motif est obligatoire.' }); return }
    setBusy(true)
    try {
      const res = await api.post(`/admin/finance/driver-cash-debts/${driverId}/grace`, { hours: grace.hours, note: grace.note.trim() })
      setNotice({ ok: grace.hours > 0
        ? `Coursier débloqué jusqu'au ${dateTimeFr(res.data?.graceUntil)}. Il doit toujours ${formatF(res.data?.totalDue ?? 0)} aux boutiques.`
        : 'Déblocage retiré.' })
      setGrace(null)
      await load(); onChanged()
    } catch (err) {
      setNotice({ error: errorText(err, 'Le déblocage n\'a pas pu être enregistré.') })
    } finally { setBusy(false) }
  }

  async function submitCancel() {
    if (!cancel.mode) { setNotice({ error: 'Choisissez ce qu\'il advient de l\'argent de la boutique.' }); return }
    if (!cancel.note.trim()) { setNotice({ error: 'Le motif est obligatoire.' }); return }
    setBusy(true)
    try {
      await api.post(`/admin/finance/driver-cash-debts/debts/${cancel.debt.id}/cancel`, { mode: cancel.mode, note: cancel.note.trim() })
      setNotice({ ok: cancel.mode === 'RELEASE'
        ? `Dette annulée : ${formatF(cancel.debt.remaining)} libérés pour la boutique, à la charge de DEM.`
        : `Dette annulée : ${formatF(cancel.debt.remaining)} repris sur le solde bloqué de la boutique, qui est prévenue.` })
      setCancel(null)
      await load(); onChanged()
    } catch (err) {
      setNotice({ error: errorText(err, 'La dette n\'a pas pu être annulée.') })
    } finally { setBusy(false) }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Détail des sommes à reverser" onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.25)', display: 'flex', justifyContent: 'flex-end' }}>
      <div onClick={e => e.stopPropagation()}
        style={{ ...glass, background: '#ffffff', width: 560, maxWidth: '100vw', height: '100%', borderRadius: 0, overflowY: 'auto', padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 16, fontWeight: 700 }}>{detail?.driver?.name ?? 'Coursier'}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{detail?.driver?.phone ?? ''}</div>
          </div>
          <button onClick={onClose} aria-label="Fermer" style={{ ...btnOutline, padding: 6 }}><X size={16} /></button>
        </div>

        {error && <div style={{ fontSize: 13, color: '#e53e3e' }}>{error}</div>}
        {notice?.ok && <div style={{ fontSize: 12.5, color: '#38a169', background: 'rgba(56,161,105,0.08)', padding: '8px 12px', borderRadius: 'var(--radius-sm)' }}>{notice.ok}</div>}
        {notice?.error && <div style={{ fontSize: 12.5, color: '#e53e3e', background: 'rgba(229,62,62,0.08)', padding: '8px 12px', borderRadius: 'var(--radius-sm)' }}>{notice.error}</div>}

        {!detail && !error && <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>Chargement…</div>}

        {detail && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 'var(--radius-sm)', background: 'rgba(0,119,182,0.06)' }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Reste dû</div>
                <div style={{ fontSize: 22, fontWeight: 800 }}>{formatF(detail.totalDue)}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Plafond : {formatF(detail.cap)}</div>
                <div style={{ marginTop: 6 }}><StateBadge d={detail} /></div>
              </div>
              {detail.totalDue > 0 && !receive && (
                <button onClick={() => { setNotice(null); setReceive({ amount: String(detail.totalDue), note: '' }) }} style={btnPrimary}>Marquer reçu</button>
              )}
            </div>

            {detail.totalDue > 0 && !grace && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button onClick={() => { setNotice(null); setGrace({ hours: 24, note: '' }) }} style={btnOutline}>Débloquer temporairement</button>
                {detail.graceUntil && (
                  <button onClick={() => { setNotice(null); setGrace({ hours: 0, note: '' }) }} style={{ ...btnOutline, color: '#c53030', borderColor: 'rgba(229,62,62,0.3)' }}>Retirer le déblocage</button>
                )}
              </div>
            )}

            {grace && (
              <div style={{ border: `1px solid ${grace.hours ? 'rgba(0,119,182,0.18)' : 'rgba(229,62,62,0.25)'}`, borderRadius: 'var(--radius-sm)', padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontSize: 13, fontWeight: 700 }}>{grace.hours ? 'Débloquer temporairement' : 'Retirer le déblocage'}</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  {grace.hours
                    ? 'Le coursier reçoit de nouveau des courses pendant la durée choisie, même en retard. Il doit toujours l\'argent aux boutiques, qui restent en attente.'
                    : 'S\'il est en retard, le coursier ne reçoit plus de courses dès maintenant.'}
                </div>
                {grace.hours > 0 && (
                  <div style={{ display: 'flex', gap: 8 }}>
                    {GRACE_CHOICES.map(h => (
                      <button key={h} onClick={() => setGrace(g => ({ ...g, hours: h }))}
                        style={{ ...btnOutline, flex: 1, justifyContent: 'center', fontWeight: 700, ...(grace.hours === h ? { background: 'var(--primary)', color: '#fff', borderColor: 'var(--primary)' } : {}) }}>{h} h</button>
                    ))}
                  </div>
                )}
                <label style={labelStyle}>Motif (obligatoire)
                  <input type="text" maxLength={300} value={grace.note} placeholder={grace.hours ? 'Ex. : rend l\'argent demain, accord avec la boutique' : ''} onChange={e => setGrace(g => ({ ...g, note: e.target.value }))} style={glassInput} />
                </label>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Le coursier est prévenu par notification ; l'opération est inscrite au journal.</div>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button onClick={() => setGrace(null)} style={btnOutline} disabled={busy}>Annuler</button>
                  <button onClick={submitGrace} style={grace.hours ? btnPrimary : { ...btnPrimary, background: '#e53e3e' }} disabled={busy}>{busy ? 'Enregistrement…' : grace.hours ? 'Débloquer' : 'Retirer'}</button>
                </div>
              </div>
            )}

            {receive && (
              <div style={{ border: '1px solid rgba(0,119,182,0.18)', borderRadius: 'var(--radius-sm)', padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontSize: 13, fontWeight: 700 }}>Reversement reçu en main propre ou par dépôt</div>
                <label style={labelStyle}>Montant reçu (FCFA)
                  <input type="number" min="1" step="1" value={receive.amount} onChange={e => setReceive(r => ({ ...r, amount: e.target.value }))} style={glassInput} />
                </label>
                <label style={labelStyle}>Motif (obligatoire)
                  <input type="text" maxLength={300} value={receive.note} placeholder="Ex. : remis au bureau de Mermoz par le coursier" onChange={e => setReceive(r => ({ ...r, note: e.target.value }))} style={glassInput} />
                </label>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Le montant est réparti sur les courses du plus ancien au plus récent ; l'argent des boutiques concernées devient retirable.</div>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button onClick={() => setReceive(null)} style={btnOutline} disabled={busy}>Annuler</button>
                  <button onClick={submitReceive} style={btnPrimary} disabled={busy}>{busy ? 'Enregistrement…' : 'Confirmer la réception'}</button>
                </div>
              </div>
            )}

            <div>
              <h3 style={h3Style}>Sommes par course</h3>
              {detail.debts.length === 0 ? <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Aucune course.</div> : (
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead><tr><th style={thStyle}>Course</th><th style={thStyle}>Boutique</th><th style={thStyle}>Date</th><th style={{ ...thStyle, textAlign: 'right' }}>Montant</th><th style={{ ...thStyle, textAlign: 'right' }}>Reste</th><th style={thStyle}></th></tr></thead>
                  <tbody>
                    {detail.debts.map(debt => (
                      <tr key={debt.id}>
                        <td style={{ ...tdStyle, fontFamily: 'monospace', fontSize: 11.5 }}>{debt.orderId ? debt.orderId.slice(0, 8).toUpperCase() : '—'}</td>
                        <td style={tdStyle}>{debt.merchantName ?? '—'}</td>
                        <td style={tdStyle}>{dateFr(debt.createdAt)}</td>
                        <td style={{ ...tdStyle, textAlign: 'right' }}>{formatF(debt.amount)}</td>
                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700 }}>
                          {debt.status === 'OPEN' ? formatF(debt.remaining) : <span style={{ fontWeight: 600, color: 'var(--text-muted)' }}>{debt.status === 'CANCELLED' ? CANCEL_MODE[debt.cancelMode] ?? DEBT_STATUS.CANCELLED : DEBT_STATUS[debt.status] ?? debt.status}</span>}
                        </td>
                        <td style={{ ...tdStyle, textAlign: 'right' }}>
                          {debt.status === 'OPEN' && (
                            <button onClick={() => { setNotice(null); setCancel({ debt, mode: null, note: '' }) }} style={{ ...btnOutline, color: '#e53e3e', borderColor: 'rgba(229,62,62,0.3)' }}>Annuler la dette</button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {cancel && (
              <div style={{ border: '1px solid rgba(229,62,62,0.25)', borderRadius: 'var(--radius-sm)', padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontSize: 13, fontWeight: 700 }}>Annuler la dette de {formatF(cancel.debt.remaining)} ({cancel.debt.merchantName ?? 'boutique'})</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Le coursier ne devra plus cette somme. Que devient l'argent bloqué de la boutique ?</div>
                {[
                  ['RELEASE', 'Libérer quand même (DEM absorbe)', 'La boutique peut retirer la somme ; DEM en supporte la perte.'],
                  ['TAKE_BACK', 'Reprendre à la boutique', 'La somme est retirée du solde bloqué de la boutique, qui est prévenue.'],
                ].map(([mode, label, help]) => (
                  <label key={mode} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: `1px solid ${cancel.mode === mode ? 'var(--primary)' : 'rgba(0,0,0,0.08)'}`, cursor: 'pointer' }}>
                    <input type="radio" name="cancel-mode" checked={cancel.mode === mode} onChange={() => setCancel(c => ({ ...c, mode }))} style={{ marginTop: 3 }} />
                    <span><span style={{ display: 'block', fontSize: 13, fontWeight: 600 }}>{label}</span><span style={{ display: 'block', fontSize: 11.5, color: 'var(--text-muted)' }}>{help}</span></span>
                  </label>
                ))}
                <label style={labelStyle}>Motif (obligatoire)
                  <input type="text" maxLength={300} value={cancel.note} placeholder="Ex. : coursier injoignable, litige avec la boutique…" onChange={e => setCancel(c => ({ ...c, note: e.target.value }))} style={glassInput} />
                </label>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button onClick={() => setCancel(null)} style={btnOutline} disabled={busy}>Ne pas annuler</button>
                  <button onClick={submitCancel} style={{ ...btnPrimary, background: '#e53e3e' }} disabled={busy}>{busy ? 'Annulation…' : 'Annuler la dette'}</button>
                </div>
              </div>
            )}

            <div>
              <h3 style={h3Style}>Reversements</h3>
              {detail.remittances.length === 0 ? <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Aucun reversement pour l'instant.</div> : (
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead><tr><th style={thStyle}>Date</th><th style={thStyle}>Mode</th><th style={{ ...thStyle, textAlign: 'right' }}>Montant</th><th style={thStyle}>État</th><th style={thStyle}>Motif</th></tr></thead>
                  <tbody>
                    {detail.remittances.map(r => (
                      <tr key={r.id}>
                        <td style={tdStyle}>{dateTimeFr(r.paidAt ?? r.createdAt)}</td>
                        <td style={tdStyle}>{REMIT_METHOD[r.method] ?? r.method}{r.operatorName ? ` · ${PM_LABELS[r.operatorName] ?? r.operatorName}` : ''}</td>
                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700 }}>{formatF(r.appliedAmount ?? r.amount)}</td>
                        <td style={tdStyle}>{REMIT_STATUS[r.status] ?? r.status}</td>
                        <td style={{ ...tdStyle, color: 'var(--text-muted)' }}>{r.note ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

const thStyle  = { textAlign: 'left', padding: '8px 10px', color: 'var(--text-muted)', fontSize: 11, fontWeight: 600, borderBottom: '1px solid rgba(0,119,182,0.12)' }
const tdStyle  = { padding: '8px 10px', fontSize: 12.5, borderBottom: '1px solid rgba(0,0,0,0.04)' }
const h3Style  = { fontSize: 13, fontWeight: 700, marginBottom: 8 }
const labelStyle = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5, fontWeight: 600, color: 'var(--text-muted)' }
const btnOutline = { display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(0,119,182,0.25)', background: 'rgba(255,255,255,0.5)', color: 'var(--text)', fontSize: 12, cursor: 'pointer' }
const btnPrimary = { padding: '8px 14px', borderRadius: 'var(--radius-sm)', border: 'none', background: 'var(--primary)', color: '#fff', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }
