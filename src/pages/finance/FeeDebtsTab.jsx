import { useState, useEffect, useCallback } from 'react'
import { Receipt, Users, Lock, Unlock, X } from 'lucide-react'
import api from '../../lib/api'
import { glass, glassInput } from '../../lib/glassStyles'
import { formatF } from '../../lib/format'
import StatCard from '../../components/StatCard'
import InfoTip from '../../components/InfoTip'

// Finance › Paiements › Frais DEM des coursiers — frais de mise en relation
// repris sur le wallet pour les courses encaissées par le coursier : le solde
// retirable passe sous zéro, et à 5 000 F dus le coursier ne reçoit plus de
// courses. Trois actions (Super / Finance, motif obligatoire, journal) :
// argent reçu, dette effacée, déblocage temporaire. Serveur :
// orders/fee-debt-admin.service.js.
const GRACE_CHOICES = [24, 48, 72]
const TX_LABEL = { CREDIT_FEE_PAYMENT: 'Argent reçu', CREDIT_FEE_WAIVED: 'Dette effacée' }

const dateTimeFr = (d) => d ? new Date(d).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'

function errorText(err, fallback) {
  const status = err?.response?.status
  if (status === 404 && !err?.response?.data?.message) return 'Disponible après la mise en production du serveur.'
  if (status === 403) return 'Réservé aux rôles Super et Finance.'
  return err?.response?.data?.message || fallback
}

function StateBadge({ d }) {
  const [text, color, bg] = d.graceUntil
    ? [`Débloqué jusqu'au ${dateTimeFr(d.graceUntil)}`, '#0077b6', 'rgba(0,119,182,0.10)']
    : d.blocked ? ['Bloqué', '#c53030', 'rgba(229,62,62,0.10)'] : ['Peut rouler', '#2f855a', 'rgba(56,161,105,0.10)']
  return <span style={{ fontSize: 11, fontWeight: 700, color, background: bg, padding: '3px 8px', borderRadius: 999, whiteSpace: 'nowrap' }}>{text}</span>
}

export default function FeeDebtsTab() {
  const [data, setData]       = useState(null)
  const [error, setError]     = useState(null)
  const [loading, setLoading] = useState(true)
  const [opened, setOpened]   = useState(null) // ligne gardée même si le coursier sort de la liste
  const [onlyBlocked, setOnlyBlocked] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get('/admin/finance/driver-fee-debts')
      setData(res.data)
      setError(null)
    } catch (err) {
      setError(errorText(err, 'Impossible de charger les frais dus.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  if (loading && !data) return <div style={{ ...glass, padding: 20, color: 'var(--text-muted)', fontSize: 13 }}>Chargement…</div>
  if (error) return <div style={{ ...glass, padding: 20, fontSize: 13, color: error.startsWith('Disponible') ? 'var(--text-muted)' : '#e53e3e' }}>{error}</div>

  const all = data?.drivers ?? []
  const drivers = onlyBlocked ? all.filter(d => d.blocked) : all
  const graced = all.filter(d => d.graceUntil).length

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
        <StatCard icon={Receipt} label="Frais DEM dus" value={formatF(data?.totalOwed ?? 0)} sub="Frais de mise en relation non réglés" />
        <StatCard icon={Users} label="Coursiers concernés" value={all.length} />
        <StatCard icon={Lock} label="Bloqués" value={data?.blockedCount ?? 0} color={data?.blockedCount ? '#c53030' : 'var(--primary)'} sub={`À ${formatF(data?.blockAt ?? 5000)} dus : plus de courses`} />
        <StatCard icon={Unlock} label="Débloqués pour un temps" value={graced} sub="La dette reste due" />
      </div>

      <div style={{ ...glass, padding: '18px 20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
          <h2 style={{ fontSize: 14, fontWeight: 600, flex: 1 }}>Frais DEM des coursiers<InfoTip text="Sur une course encaissée par le coursier (espèces, Wave ou Orange Money sur son numéro), les frais DEM sont repris sur son wallet, qui peut passer sous zéro. Alerte à 3 000 F dus, plus de courses à 5 000 F tant que ce n'est pas réglé." size={13} /></h2>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-muted)', cursor: 'pointer' }}>
            <input type="checkbox" checked={onlyBlocked} onChange={e => setOnlyBlocked(e.target.checked)} /> Bloqués seulement
          </label>
        </div>
        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14 }}>
          Le coursier se débloque en rechargeant son portefeuille. Ici, vous pouvez aussi enregistrer un paiement reçu par DEM, effacer la dette, ou le débloquer pour un temps.
        </p>
        {drivers.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>{onlyBlocked ? 'Aucun coursier bloqué.' : 'Aucun frais dû.'}</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: 720, borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={thStyle}>Coursier</th><th style={thStyle}>Téléphone</th><th style={thStyle}>Chef de flotte</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>Frais dus</th><th style={thStyle}>État</th><th style={thStyle}></th>
                </tr>
              </thead>
              <tbody>
                {drivers.map(d => (
                  <tr key={d.driverId} style={d.blocked ? { background: 'rgba(229,62,62,0.05)' } : undefined}>
                    <td style={{ ...tdStyle, fontWeight: 600 }}>{d.name ?? '—'}</td>
                    <td style={tdStyle}>{d.phone ?? '—'}</td>
                    <td style={{ ...tdStyle, color: 'var(--text-muted)' }}>{d.fleetChef ?? '—'}</td>
                    <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700 }}>{formatF(d.owed)}</td>
                    <td style={tdStyle}><StateBadge d={d} /></td>
                    <td style={{ ...tdStyle, textAlign: 'right' }}><button onClick={() => setOpened(d)} style={btnOutline}>Gérer</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {opened && <DriverPanel driver={opened} onClose={() => setOpened(null)} onChanged={load} />}
    </div>
  )
}

function DriverPanel({ driver, onClose, onChanged }) {
  const driverId = driver?.driverId
  const [detail, setDetail] = useState(null)
  const [error, setError]   = useState(null)
  const [action, setAction] = useState(null)   // { kind: 'receive'|'waive'|'grace', amount, hours, note }
  const [busy, setBusy]     = useState(false)
  const [notice, setNotice] = useState(null)

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/admin/drivers/${driverId}/fee-debt`)
      setDetail(res.data)
      setError(null)
    } catch (err) {
      setError(errorText(err, 'Impossible de charger les frais du coursier.'))
    }
  }, [driverId])

  useEffect(() => { load() }, [load])

  function open(kind) {
    setNotice(null)
    setAction({ kind, amount: String(detail?.owed ?? ''), hours: 24, note: '' })
  }

  async function submit(endGrace = false) {
    const a = endGrace ? { kind: 'grace', hours: 0, note: action?.note ?? '' } : action
    if (!a.note.trim()) { setNotice({ error: 'Le motif est obligatoire.' }); return }
    let body = { note: a.note.trim() }
    if (a.kind !== 'grace') {
      const amount = Number(a.amount)
      if (!Number.isInteger(amount) || amount <= 0) { setNotice({ error: 'Le montant doit être un entier positif (FCFA).' }); return }
      if (amount > detail.owed) { setNotice({ error: `Ce coursier doit ${formatF(detail.owed)} au plus.` }); return }
      body.amount = amount
    } else body.hours = a.hours
    setBusy(true)
    try {
      const path = { receive: 'receive', waive: 'waive', grace: 'grace' }[a.kind]
      const res = await api.post(`/admin/drivers/${driverId}/fee-debt/${path}`, body)
      const left = res.data?.owed ?? 0
      setNotice({ ok: a.kind === 'receive' ? `${formatF(body.amount)} enregistrés. Reste dû : ${formatF(left)}.`
        : a.kind === 'waive' ? `${formatF(body.amount)} effacés. Reste dû : ${formatF(left)}.`
        : a.hours > 0 ? `Coursier débloqué jusqu'au ${dateTimeFr(res.data?.graceUntil)}. La dette reste due.`
        : 'Déblocage retiré.' })
      setAction(null)
      await load(); onChanged()
    } catch (err) {
      setNotice({ error: errorText(err, 'L\'opération n\'a pas pu être enregistrée.') })
    } finally { setBusy(false) }
  }

  const FORMS = {
    receive: { title: 'Argent reçu par DEM', help: 'Le coursier a payé ses frais hors application (espèces au bureau, Wave ou Orange Money sur un numéro DEM) : son wallet est crédité du montant.', placeholder: 'Ex. : 5 000 F remis au bureau de Mermoz', cta: 'Enregistrer le paiement' },
    waive:   { title: 'Effacer la dette', help: 'DEM renonce à ces frais : le wallet du coursier est crédité du montant, sans paiement.', placeholder: 'Ex. : geste commercial, erreur de frais…', cta: 'Effacer' },
    grace:   { title: 'Débloquer temporairement', help: 'Le coursier reçoit de nouveau des courses pendant la durée choisie, même au-delà du seuil. La dette reste due.', placeholder: 'Ex. : paie vendredi, accord avec le chef de flotte', cta: 'Débloquer' },
  }
  const form = action && FORMS[action.kind]

  return (
    <div role="dialog" aria-modal="true" aria-label="Frais DEM du coursier" onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.25)', display: 'flex', justifyContent: 'flex-end' }}>
      <div onClick={e => e.stopPropagation()}
        style={{ ...glass, background: '#ffffff', width: 520, maxWidth: '100vw', height: '100%', borderRadius: 0, overflowY: 'auto', padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 16, fontWeight: 700 }}>{driver?.name ?? 'Coursier'}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{driver?.phone ?? ''}</div>
          </div>
          <button onClick={onClose} aria-label="Fermer" style={{ ...btnOutline, padding: 6 }}><X size={16} /></button>
        </div>

        {error && <div style={{ fontSize: 13, color: '#e53e3e' }}>{error}</div>}
        {notice?.ok && <div style={{ fontSize: 12.5, color: '#38a169', background: 'rgba(56,161,105,0.08)', padding: '8px 12px', borderRadius: 'var(--radius-sm)' }}>{notice.ok}</div>}
        {notice?.error && <div style={{ fontSize: 12.5, color: '#e53e3e', background: 'rgba(229,62,62,0.08)', padding: '8px 12px', borderRadius: 'var(--radius-sm)' }}>{notice.error}</div>}
        {!detail && !error && <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>Chargement…</div>}

        {detail && (
          <>
            <div style={{ padding: '12px 14px', borderRadius: 'var(--radius-sm)', background: 'rgba(0,119,182,0.06)', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Frais DEM dus</div>
                  <div style={{ fontSize: 22, fontWeight: 800 }}>{formatF(detail.owed)}</div>
                </div>
                <StateBadge d={detail} />
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Retirable : {formatF(detail.withdrawable)} · Solde total : {formatF(detail.balance)} · Bloqué à {formatF(detail.blockAt)}</div>
            </div>

            {detail.owed > 0 && !action && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button onClick={() => open('receive')} style={btnPrimary}>Argent reçu</button>
                <button onClick={() => open('waive')} style={btnOutline}>Effacer la dette</button>
                <button onClick={() => open('grace')} style={btnOutline}>Débloquer temporairement</button>
              </div>
            )}
            {detail.graceUntil && !action && (
              <button onClick={() => { setNotice(null); setAction({ kind: 'end', note: '' }) }} style={{ ...btnOutline, alignSelf: 'flex-start', color: '#c53030', borderColor: 'rgba(229,62,62,0.3)' }}>Retirer le déblocage</button>
            )}

            {action?.kind === 'end' && (
              <div style={{ border: '1px solid rgba(229,62,62,0.25)', borderRadius: 'var(--radius-sm)', padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontSize: 13, fontWeight: 700 }}>Retirer le déblocage</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Si la dette dépasse le seuil, le coursier ne reçoit plus de courses dès maintenant.</div>
                <label style={labelStyle}>Motif (obligatoire)
                  <input type="text" maxLength={300} value={action.note} onChange={e => setAction(a => ({ ...a, note: e.target.value }))} style={glassInput} />
                </label>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button onClick={() => setAction(null)} style={btnOutline} disabled={busy}>Annuler</button>
                  <button onClick={() => submit(true)} style={{ ...btnPrimary, background: '#e53e3e' }} disabled={busy}>{busy ? 'Enregistrement…' : 'Retirer'}</button>
                </div>
              </div>
            )}

            {form && (
              <div style={{ border: '1px solid rgba(0,119,182,0.18)', borderRadius: 'var(--radius-sm)', padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontSize: 13, fontWeight: 700 }}>{form.title}</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{form.help}</div>
                {action.kind === 'grace' ? (
                  <div style={{ display: 'flex', gap: 8 }}>
                    {GRACE_CHOICES.map(h => (
                      <button key={h} onClick={() => setAction(a => ({ ...a, hours: h }))}
                        style={{ ...btnOutline, flex: 1, justifyContent: 'center', fontWeight: 700, ...(action.hours === h ? { background: 'var(--primary)', color: '#fff', borderColor: 'var(--primary)' } : {}) }}>{h} h</button>
                    ))}
                  </div>
                ) : (
                  <label style={labelStyle}>Montant (FCFA, {formatF(detail.owed)} au plus)
                    <input type="number" min="1" max={detail.owed} step="1" value={action.amount} onChange={e => setAction(a => ({ ...a, amount: e.target.value }))} style={glassInput} />
                  </label>
                )}
                <label style={labelStyle}>Motif (obligatoire)
                  <input type="text" maxLength={300} value={action.note} placeholder={form.placeholder} onChange={e => setAction(a => ({ ...a, note: e.target.value }))} style={glassInput} />
                </label>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Le coursier est prévenu par notification ; l'opération est inscrite au journal.</div>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button onClick={() => setAction(null)} style={btnOutline} disabled={busy}>Annuler</button>
                  <button onClick={() => submit()} style={btnPrimary} disabled={busy}>{busy ? 'Enregistrement…' : form.cta}</button>
                </div>
              </div>
            )}

            <div>
              <h3 style={h3Style}>Opérations de l'admin</h3>
              {detail.history.length === 0 ? <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Aucune pour l'instant.</div> : (
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead><tr><th style={thStyle}>Date</th><th style={thStyle}>Opération</th><th style={{ ...thStyle, textAlign: 'right' }}>Montant</th><th style={thStyle}>Détail</th></tr></thead>
                  <tbody>
                    {detail.history.map(t => (
                      <tr key={t.id}>
                        <td style={tdStyle}>{dateTimeFr(t.createdAt)}</td>
                        <td style={tdStyle}>{TX_LABEL[t.type] ?? t.type}</td>
                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700 }}>{formatF(t.amount)}</td>
                        <td style={{ ...tdStyle, color: 'var(--text-muted)' }}>{t.description.replace(/^Frais DEM (effacés par DEM|réglés à DEM) — /, '')}</td>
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
const btnOutline = { display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(0,119,182,0.25)', background: 'rgba(255,255,255,0.5)', color: 'var(--text)', fontSize: 12.5, cursor: 'pointer' }
const btnPrimary = { padding: '8px 14px', borderRadius: 'var(--radius-sm)', border: 'none', background: 'var(--primary)', color: '#fff', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }
