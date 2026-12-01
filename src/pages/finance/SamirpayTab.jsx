import { useState, useEffect, useCallback } from 'react'
import api from '../../lib/api'
import { glass, glassInput } from '../../lib/glassStyles'
import DateRangeFilter from '../../components/DateRangeFilter'
import { exportCsv } from '../../lib/exportCsv'
import { useAutoRefresh } from '../../lib/useAutoRefresh'
import { formatF, hoursSince } from '../../lib/format'
import { useAuth } from '../../contexts/AuthContext'
import CashoutReviewModal from './components/CashoutReviewModal'
import CashoutIssuesSection from './components/CashoutIssuesSection'
import InfoTip from '../../components/InfoTip'

// Au-delà, le retrait est signalé en rouge (même seuil que l'alerte
// financière CASHOUT_REVIEW_OVERDUE côté serveur).
const REVIEW_ALERT_HOURS = 12

function isoDaysAgo(days) {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return d.toISOString().slice(0, 10)
}

const PM_LABELS = { WAVE: 'Wave', ORANGE_MONEY: 'Orange Money' }

function StatusPill({ ok, label }) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 6, padding: '3px 10px',
      borderRadius: 999, fontSize: 11, fontWeight: 700,
      background: ok ? 'rgba(56,161,105,0.12)' : 'rgba(229,62,62,0.12)',
      color: ok ? '#38a169' : '#e53e3e',
    }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: ok ? '#38a169' : '#e53e3e' }} />
      {label}
    </span>
  )
}

// Lien de commande prépayé — état de la commande, motifs et états des
// remboursements automatiques
const LINK_ORDER_STATUS = {
  PENDING: 'À confirmer par la boutique', CONFIRMED: 'Confirmée', REJECTED: 'Refusée', EXPIRED: 'Expirée',
  SCHEDULED: 'Programmée', ACCEPTED: 'Coursier en route', PICKED_UP: 'En livraison', IN_TRANSIT: 'En livraison',
  DELIVERED: 'Livrée', CANCELLED: 'Annulée',
}
const LINK_REFUND_REASONS = {
  ADMIN: 'Litige (admin)',
  REJECTED: 'Refusée par la boutique', NO_RESPONSE: 'Boutique sans réponse',
  CANCELLED: 'Course annulée', EXPIRED: 'Payée après expiration', DUPLICATE: 'Paiement en double',
}
const LINK_REFUND_STATUS = {
  PROCESSING: 'Envoi en cours', SENT: 'Remboursé', DONE_MANUALLY: 'Remboursé (vérifié)',
  FAILED: 'Échec — à renvoyer', REVIEW: 'À vérifier (réseau)',
}

export default function SamirpayTab() {
  const { user } = useAuth()
  // Confirmations manuelles (orphelins, remboursements) : SUPER uniquement côté API
  const isSuper = !user?.adminRole || user.adminRole === 'SUPER'
  const [config, setConfig]     = useState(null)   // { active }
  const [toggling, setToggling] = useState(false)
  const [health, setHealth]     = useState(null)
  const [manualReview, setManualReview] = useState(null)
  const [orphans, setOrphans]           = useState(null)
  const [collections, setCollections]   = useState(null)
  const [orangeMerchant, setOrangeMerchant] = useState(null)
  const [refunds, setRefunds]           = useState(null)
  const [duplicates, setDuplicates]     = useState(null)
  const [linkRefunds, setLinkRefunds]   = useState(null)
  const [linkOrders, setLinkOrders]     = useState(null)
  const [loading, setLoading]           = useState(true)
  const [range, setRange] = useState({ from: isoDaysAgo(0), to: isoDaysAgo(0) })
  const [exporting, setExporting] = useState(false)
  const [confirmingId, setConfirmingId] = useState(null)
  const [reviewAction, setReviewAction] = useState(null) // { tx, mode: 'confirm' | 'refund' }
  const [reviewNotice, setReviewNotice] = useState(null)

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const [cfgRes, reviewRes, orphansRes, collectionsRes, refundsRes] = await Promise.all([
        api.get('/admin/samirpay/config'),
        api.get('/admin/samirpay/manual-review'),
        api.get('/admin/samirpay/orphans'),
        api.get('/admin/samirpay/collections-by-operator'),
        api.get('/admin/samirpay/refunds'),
      ])
      setConfig(cfgRes.data)
      setManualReview(reviewRes.data.cashouts ?? [])
      setOrphans(orphansRes.data)
      setCollections(collectionsRes.data?.byOperator ?? null)
      setOrangeMerchant(collectionsRes.data?.orangeMerchant ?? null)
      setRefunds(refundsRes.data?.refunds ?? [])
      setDuplicates(refundsRes.data?.duplicates ?? [])
      setLinkRefunds(refundsRes.data?.linkRefunds ?? [])
      api.get('/admin/samirpay/link-orders')
        .then(r => setLinkOrders(r.data?.orders ?? []))
        .catch(() => setLinkOrders([]))
      // Le solde SamirPay n'est interrogeable que si le paiement en ligne
      // est actif (sinon 503, voir samirpay.service.js:_assertActive) — pas
      // une erreur à afficher, juste une donnée indisponible pour l'instant.
      if (cfgRes.data?.active) {
        try {
          const healthRes = await api.get('/admin/samirpay/balance-health')
          setHealth(healthRes.data)
        } catch { setHealth(null) }
      } else {
        setHealth(null)
      }
    } catch (e) { console.error(e) }
    finally { if (!silent) setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])
  useAutoRefresh(() => load(true))

  async function toggleActive() {
    if (!config) return
    setToggling(true)
    try {
      const res = await api.put('/admin/samirpay/config', { active: !config.active })
      setConfig({ active: res.data.active })
      load()
    } catch (e) {
      alert(e.response?.data?.message ?? 'Erreur lors du changement.')
    } finally { setToggling(false) }
  }

  async function handleExportDailyReport() {
    setExporting(true)
    try {
      const res = await api.get('/admin/samirpay/daily-report', {
        params: { from: `${range.from}T00:00:00.000Z`, to: `${range.to}T23:59:59.999Z` },
      })
      const { walletTransactions = [], orderPayments = [] } = res.data
      exportCsv({
        filename: `samirpay-wallet-${range.from}_${range.to}.csv`,
        columns: [
          { header: 'Type', key: 'type' }, { header: 'Montant', key: 'amount' },
          { header: 'Statut', key: 'samirpayStatus' }, { header: 'Utilisateur', key: 'userName' },
          { header: 'Téléphone', key: 'userPhone' }, { header: 'Date', key: 'createdAt' },
        ],
        rows: walletTransactions.map(t => ({ ...t, userName: t.user?.name, userPhone: t.user?.phone })),
      })
      exportCsv({
        filename: `samirpay-commandes-${range.from}_${range.to}.csv`,
        columns: [
          { header: 'ID commande', key: 'id' },
          { header: 'Payé par le client', key: 'amount' },
          { header: 'Part coursier', key: 'price' }, { header: 'Commission DEM', key: 'demFee' },
          { header: 'Remise promo', key: 'discountAmount' },
          { header: 'Opérateur', key: 'operatorLabel' },
          { header: 'Transaction SamirPay', key: 'samirpayTransactionId' },
          { header: 'Date du paiement', key: 'paidAt' }, { header: 'Statut commande', key: 'status' },
          { header: 'Livrée le', key: 'deliveredAt' }, { header: 'Annulée le', key: 'cancelledAt' },
          { header: 'Remboursée le', key: 'refundedAt' },
        ],
        rows: orderPayments.map(o => ({ ...o, operatorLabel: PM_LABELS[o.operatorName] ?? o.operatorName })),
      })
    } catch (e) {
      alert(e.response?.data?.message ?? 'Erreur lors de l\'export.')
    } finally { setExporting(false) }
  }

  async function confirmOrphan(kind, id) {
    const note = window.prompt(
      'Confirme UNIQUEMENT après vérification auprès de SamirPay (support ou dashboard) que ce paiement a bien été encaissé.\n\nNote (référence SamirPay, qui a vérifié, etc.) :'
    )
    if (note === null) return // annulé
    setConfirmingId(id)
    try {
      const path = kind === 'order'
        ? `/admin/samirpay/orphans/order/${id}/confirm`
        : `/admin/samirpay/orphans/topup/${id}/confirm`
      await api.post(path, { note })
      await load()
    } catch (e) {
      alert(e.response?.data?.message ?? 'Erreur lors de la confirmation.')
    } finally { setConfirmingId(null) }
  }

  async function confirmDuplicateRefund(id) {
    const note = window.prompt(
      'Confirme UNIQUEMENT une fois le client effectivement remboursé de ce double paiement.\n\nNote (moyen de remboursement, référence, qui l\'a fait) :'
    )
    if (note === null) return // annulé
    setConfirmingId(id)
    try {
      await api.post(`/admin/samirpay/duplicate-payments/${id}/refunded`, { note })
      await load()
    } catch (e) {
      alert(e.response?.data?.message ?? 'Erreur lors de l\'enregistrement du remboursement.')
    } finally { setConfirmingId(null) }
  }

  // Lien de commande prépayé : remboursement automatique à vérifier (réseau
  // coupé pendant l'envoi) ou en échec (SamirPay a répondu une erreur).
  async function linkRefundDone(id) {
    const note = window.prompt(
      'Confirme UNIQUEMENT après avoir vérifié sur le relevé SamirPay que le client a bien été remboursé (ou après l\'avoir remboursé toi-même).\n\nNote (référence, moyen, qui l\'a fait) :'
    )
    if (note === null) return
    setConfirmingId(id)
    try {
      await api.post(`/admin/samirpay/link-refunds/${id}/done`, { note })
      await load()
    } catch (e) {
      alert(e.response?.data?.message ?? 'Erreur lors de l\'enregistrement.')
    } finally { setConfirmingId(null) }
  }

  async function linkRefundRetry(id) {
    if (!window.confirm('Renvoyer le remboursement au client ? (seulement après un échec certain : SamirPay a répondu une erreur)')) return
    setConfirmingId(id)
    try {
      const res = await api.post(`/admin/samirpay/link-refunds/${id}/retry`)
      alert(res.data?.message ?? 'Fait.')
      await load()
    } catch (e) {
      alert(e.response?.data?.message ?? 'Erreur lors du renvoi.')
    } finally { setConfirmingId(null) }
  }

  // Litige sur une commande payée par lien : remboursement du client, la
  // vente est reprise au wallet de la boutique.
  async function refundLinkOrder(o) {
    const note = window.prompt(
      `Rembourser ${formatF(o.amountDue)} à ${o.customerName ?? 'ce client'} (${o.customerPhone}) ?\n` +
      `Les articles (${formatF(o.productAmount)}) seront repris du wallet de ${o.merchant?.proBusinessName ?? 'la boutique'}.\n\nMotif du litige :`
    )
    if (note === null) return
    setConfirmingId(o.id)
    try {
      const res = await api.post(`/admin/samirpay/link-orders/${o.id}/refund`, { note })
      alert(res.data?.message ?? 'Fait.')
      await load()
    } catch (e) {
      alert(e.response?.data?.message ?? 'Erreur lors du remboursement.')
    } finally { setConfirmingId(null) }
  }

  async function confirmRefund(orderId) {
    const note = window.prompt(
      'Confirme UNIQUEMENT une fois le client effectivement remboursé (SamirPay, Wave, Orange Money, espèces…).\n\nNote (moyen de remboursement, référence, qui l\'a fait) :'
    )
    if (note === null) return // annulé
    setConfirmingId(orderId)
    try {
      await api.post(`/admin/samirpay/refunds/${orderId}/confirm`, { note })
      await load()
    } catch (e) {
      alert(e.response?.data?.message ?? 'Erreur lors de l\'enregistrement du remboursement.')
    } finally { setConfirmingId(null) }
  }

  if (loading && !config) return <div style={{ color: 'var(--text-muted)', padding: 20 }}>Chargement…</div>

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Activation globale */}
      <div style={{ ...glass, padding: '18px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>Paiement en ligne SamirPay</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {config?.active
              ? 'Actif — recharge, retrait et paiement de commande en ligne disponibles.'
              : 'Désactivé — aucun impact sur le cash, ces flux sont simplement indisponibles.'}
          </div>
        </div>
        <button
          onClick={toggleActive}
          disabled={toggling}
          style={{
            width: 52, height: 28, borderRadius: 14, border: 'none', cursor: toggling ? 'wait' : 'pointer',
            background: config?.active ? '#38a169' : 'rgba(0,0,0,.15)', position: 'relative', flexShrink: 0,
            opacity: toggling ? 0.6 : 1, transition: 'background .2s',
          }}
        >
          <span style={{
            position: 'absolute', top: 3, left: config?.active ? 27 : 3,
            width: 22, height: 22, borderRadius: '50%', background: '#fff',
            transition: 'left .2s', boxShadow: '0 1px 3px rgba(0,0,0,.2)',
          }} />
        </button>
      </div>

      {/* Santé du solde partenaire */}
      {config?.active && (
        <div style={{ ...glass, padding: '18px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <h2 style={{ fontSize: 14, fontWeight: 600 }}>Santé du solde partenaire<InfoTip k="Santé du solde partenaire" size={13} /></h2>
            {health && <StatusPill ok={health.healthy} label={health.healthy ? 'Sain' : 'Écart détecté'} />}
          </div>
          {!health ? (
            <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Indisponible pour le moment.</div>
          ) : (
            <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '.5px' }}>SOLDE SAMIRPAY</div>
                <div style={{ fontSize: 20, fontWeight: 800 }}>{formatF(health.samirpaySolde)}</div>
                {health.lowBalance && <div style={{ fontSize: 11, color: '#e53e3e', fontWeight: 600 }}>⚠ Solde bas</div>}
              </div>
              <div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '.5px' }}>RETIRABLE DÛ (COURSIERS + COMMERÇANTS)</div>
                <div style={{ fontSize: 20, fontWeight: 800 }}>{formatF(health.expectedWithdrawable)}</div>
                {health.expectedWithdrawableByRole && (
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    Coursiers : {formatF(health.expectedWithdrawableByRole.drivers)} · Commerçants DEM Pro : {formatF(health.expectedWithdrawableByRole.merchants)}
                  </div>
                )}
              </div>
              <div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '.5px' }}>REMBOURSEMENTS DUS AUX CLIENTS</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: health.refundsDue > 0 ? '#e53e3e' : undefined }}>{formatF(health.refundsDue)}</div>
                {health.duplicatesDue > 0 && (
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>dont doubles paiements : {formatF(health.duplicatesDue)}</div>
                )}
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Total à couvrir : {formatF(health.obligations)}</div>
              </div>
              {health.shortfall > 0 && (
                <div>
                  <div style={{ fontSize: 10, color: '#e53e3e', fontWeight: 700, letterSpacing: '.5px' }}>ÉCART</div>
                  <div style={{ fontSize: 20, fontWeight: 800, color: '#e53e3e' }}>{formatF(health.shortfall)}</div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Collecté par opérateur */}
      <div style={{ ...glass, padding: '18px 20px' }}>
        <h2 style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Collecté par opérateur<InfoTip k="Collecté par opérateur" size={13} /></h2>
        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14 }}>
          Argent réellement reçu via SamirPay depuis le début : recharges wallet (y compris achats directs de pass et d'abonnements DEM Pro)
          + commandes payées en ligne (livrées, en cours ou annulées), au montant payé par le client, hors commandes déjà remboursées.
          L'opérateur est celui réellement utilisé pour le paiement.
        </p>
        {!collections ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Chargement…</div>
        ) : (
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            {['WAVE', 'ORANGE_MONEY'].map(op => (
              <div key={op} style={{ flex: '1 1 220px', padding: '12px 14px', borderRadius: 'var(--radius-sm)', background: 'rgba(0,119,182,0.06)' }}>
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8 }}>{PM_LABELS[op]}</div>
                <div style={{ fontSize: 22, fontWeight: 800 }}>{formatF(collections[op].total)}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                  Recharges, pass et abonnements : {formatF(collections[op].topups)} · Commandes : {formatF(collections[op].orders)}
                </div>
                {collections[op].toRefund > 0 && (
                  <div style={{ fontSize: 11, color: '#e53e3e', marginTop: 2 }}>
                    dont {formatF(collections[op].toRefund)} à rembourser (commandes annulées{collections[op].duplicates > 0 ? `, dont ${formatF(collections[op].duplicates)} de doubles paiements` : ''})
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        {/* Hors SamirPay : paiements Orange Money direct et mini-app Max it,
            encaissés sur le compte marchand Orange (remboursés via SamirPay) */}
        {orangeMerchant && orangeMerchant.count > 0 && (
          <div style={{ marginTop: 16, padding: '12px 14px', borderRadius: 'var(--radius-sm)', background: 'rgba(255,121,0,0.07)' }}>
            <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8 }}>Compte marchand Orange (hors SamirPay)</div>
            <div style={{ fontSize: 22, fontWeight: 800 }}>{formatF(orangeMerchant.orders)}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
              {orangeMerchant.count} paiement{orangeMerchant.count > 1 ? 's' : ''} Orange Money direct et mini-app Max it, encaissé{orangeMerchant.count > 1 ? 's' : ''} sur le compte marchand Orange, pas chez SamirPay.
            </div>
            {orangeMerchant.toRefund > 0 && (
              <div style={{ fontSize: 11, color: '#e53e3e', marginTop: 2 }}>
                dont {formatF(orangeMerchant.toRefund)} de commandes annulées, remboursées automatiquement sur Orange Money depuis le solde SamirPay
              </div>
            )}
          </div>
        )}
      </div>

      {/* Paiements en ligne sur commandes annulées — à rembourser */}
      <div style={{ ...glass, padding: '18px 20px' }}>
        <h2 style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>
          Paiements à rembourser {(refunds?.length > 0 || duplicates?.length > 0) && (
            <span style={{ color: '#e53e3e' }}>
              ({(refunds?.length ?? 0) + (duplicates?.length ?? 0)} · {formatF((refunds ?? []).reduce((s, r) => s + r.amountDue, 0) + (duplicates ?? []).reduce((s, d) => s + d.amount, 0))})
            </span>
          )}
        <InfoTip k="Paiements à rembourser" size={13} /></h2>
        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14 }}>
          Commandes payées en ligne puis annulées, et doubles paiements : l'argent est chez SamirPay mais appartient au client. Aucun remboursement n'est automatique —
          rembourser le client hors application, puis le déclarer ici (tracé dans l'audit).
        </p>
        {duplicates?.length > 0 && (
          <div style={{ overflowX: 'auto', marginBottom: 14 }}>
            <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Doubles paiements</div>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
              Payés en ligne alors que la commande était déjà payée (au coursier, ou par un autre paiement en ligne) : montant réellement encaissé par SamirPay.
            </p>
            <table style={{ width: '100%', minWidth: 640, borderCollapse: 'collapse' }}>
              <thead><tr>
                <th style={thStyle}>Client</th><th style={thStyle}>Montant à rembourser</th><th style={thStyle}>Opérateur</th>
                <th style={thStyle}>Transaction SamirPay</th><th style={thStyle}>Reçu le</th><th style={thStyle}>Déjà payée</th><th style={thStyle}></th>
              </tr></thead>
              <tbody>
                {duplicates.map(d => (
                  <tr key={d.id}>
                    <td style={tdStyle}>{d.order?.clientName ?? '—'} ({d.order?.clientPhone ?? '—'})</td>
                    <td style={{ ...tdStyle, fontWeight: 700 }}>{formatF(d.amount)}</td>
                    <td style={tdStyle}>{PM_LABELS[d.operatorName] ?? d.operatorName ?? '—'}</td>
                    <td style={tdStyle}><code style={{ fontSize: 11 }}>{d.transactionId}</code></td>
                    <td style={tdStyle}>{new Date(d.receivedAt).toLocaleString('fr-FR')}</td>
                    <td style={tdStyle}>{d.reason === 'ALREADY_PAID_ONLINE' ? 'En ligne (autre paiement)' : 'Au coursier'}</td>
                    <td style={tdStyle}>
                      {isSuper && (
                        <button onClick={() => confirmDuplicateRefund(d.id)} disabled={confirmingId === d.id} style={btnConfirm}>
                          {confirmingId === d.id ? '…' : 'Marquer remboursé'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!refunds || refunds.length === 0 ? (
          (!duplicates || duplicates.length === 0) && <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Aucun remboursement dû. ✓</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: 640, borderCollapse: 'collapse' }}>
              <thead><tr>
                <th style={thStyle}>Client</th><th style={thStyle}>Montant à rembourser</th><th style={thStyle}>Opérateur</th>
                <th style={thStyle}>Payée le</th><th style={thStyle}>Annulée le</th><th style={thStyle}></th>
              </tr></thead>
              <tbody>
                {refunds.map(r => (
                  <tr key={r.id}>
                    <td style={tdStyle}>{r.clientName ?? '—'} ({r.clientPhone ?? '—'})</td>
                    <td style={{ ...tdStyle, fontWeight: 700 }}>{formatF(r.amountDue)}</td>
                    <td style={tdStyle}>{PM_LABELS[r.operatorName] ?? r.operatorName ?? '—'}</td>
                    <td style={tdStyle}>{new Date(r.paidOnlineAt).toLocaleString('fr-FR')}</td>
                    <td style={tdStyle}>{r.cancelledAt ? new Date(r.cancelledAt).toLocaleString('fr-FR') : '—'}</td>
                    <td style={tdStyle}>
                      {isSuper && (
                        <button onClick={() => confirmRefund(r.id)} disabled={confirmingId === r.id} style={btnConfirm}>
                          {confirmingId === r.id ? '…' : 'Marquer remboursé'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Lien de commande DEM Pro — commandes payées (argent bloqué jusqu'à la livraison) */}
      <div style={{ ...glass, padding: '18px 20px' }}>
        <h2 style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Lien de commande DEM Pro — commandes payées (30 jours)<InfoTip k="Lien de commande DEM Pro — commandes payées (30 jours)" size={13} /></h2>
        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14 }}>
          Les articles sont versés au wallet de la boutique dès le paiement mais restent bloqués jusqu'à la livraison.
          En cas de litige, « Rembourser » renvoie l'argent au client et reprend la vente sur le wallet de la boutique.
        </p>
        {!linkOrders || linkOrders.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Aucune commande payée sur un lien.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: 760, borderCollapse: 'collapse' }}>
              <thead><tr>
                <th style={thStyle}>Payée le</th><th style={thStyle}>Client</th><th style={thStyle}>Boutique</th>
                <th style={thStyle}>Payé</th><th style={thStyle}>Commande</th><th style={thStyle}>Argent boutique</th><th style={thStyle}></th>
              </tr></thead>
              <tbody>
                {linkOrders.map(o => {
                  const refunded = o.sellerDebitedAt || o.paymentAttempts?.some(a => a.refundStatus)
                  return (
                    <tr key={o.id}>
                      <td style={tdStyle}>{new Date(o.paidAt).toLocaleString('fr-FR')}</td>
                      <td style={tdStyle}>{o.customerName ?? '—'} ({o.customerPhone ?? '—'})</td>
                      <td style={tdStyle}>{o.merchant?.proBusinessName ?? '—'}</td>
                      <td style={{ ...tdStyle, fontWeight: 700 }}>
                        {formatF(o.amountDue)}
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 400 }}>
                          {o.deliveryPayment === 'WITH_ORDER' ? 'articles + livraison' : 'articles (livraison au coursier)'}
                        </div>
                      </td>
                      <td style={tdStyle}>{LINK_ORDER_STATUS[o.orderStatus ?? o.status] ?? o.orderStatus ?? o.status}</td>
                      <td style={tdStyle}>{refunded ? 'Remboursée au client' : o.sellerReleasedAt ? 'Retirable (livrée)' : 'Bloquée'}</td>
                      <td style={tdStyle}>
                        {isSuper && !refunded && (
                          <button onClick={() => refundLinkOrder(o)} disabled={confirmingId === o.id} style={btnConfirm}>
                            {confirmingId === o.id ? '…' : 'Rembourser'}
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Lien de commande DEM Pro prépayé — remboursements automatiques */}
      <div style={{ ...glass, padding: '18px 20px' }}>
        <h2 style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>
          Lien de commande DEM Pro — remboursements automatiques {linkRefunds?.some(r => ['REVIEW', 'FAILED'].includes(r.refundStatus)) && (
            <span style={{ color: '#e53e3e' }}>({linkRefunds.filter(r => ['REVIEW', 'FAILED'].includes(r.refundStatus)).length} à traiter)</span>
          )}
        <InfoTip k="Lien de commande DEM Pro — remboursements automatiques" size={13} /></h2>
        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14 }}>
          Commande payée sur le lien puis refusée par la boutique, restée sans réponse, annulée avant récupération, ou payée deux fois :
          le client est remboursé automatiquement sur son numéro. « À vérifier » = le réseau a coupé pendant l'envoi : contrôler le relevé SamirPay avant tout.
        </p>
        {!linkRefunds || linkRefunds.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Aucun remboursement. ✓</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: 720, borderCollapse: 'collapse' }}>
              <thead><tr>
                <th style={thStyle}>Client</th><th style={thStyle}>Boutique</th><th style={thStyle}>Montant</th><th style={thStyle}>Opérateur</th>
                <th style={thStyle}>Motif</th><th style={thStyle}>État</th><th style={thStyle}></th>
              </tr></thead>
              <tbody>
                {linkRefunds.map(r => {
                  const todo = ['REVIEW', 'FAILED'].includes(r.refundStatus)
                  return (
                    <tr key={r.id}>
                      <td style={tdStyle}>{r.request?.customerName ?? '—'} ({r.request?.customerPhone ?? '—'})</td>
                      <td style={tdStyle}>{r.request?.merchant?.proBusinessName ?? '—'}</td>
                      <td style={{ ...tdStyle, fontWeight: 700 }}>{formatF(r.refundAmount ?? r.amount)}</td>
                      <td style={tdStyle}>{PM_LABELS[r.operatorName] ?? r.operatorName ?? '—'}</td>
                      <td style={tdStyle}>{LINK_REFUND_REASONS[r.refundReason] ?? r.refundReason ?? '—'}</td>
                      <td style={{ ...tdStyle, color: todo ? '#e53e3e' : undefined, fontWeight: todo ? 700 : 400 }}>
                        {LINK_REFUND_STATUS[r.refundStatus] ?? r.refundStatus}
                        {r.refundError && <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 400 }}>{r.refundError}</div>}
                      </td>
                      <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>
                        {isSuper && todo && (
                          <>
                            {r.refundStatus === 'FAILED' && (
                              <button onClick={() => linkRefundRetry(r.id)} disabled={confirmingId === r.id} style={{ ...btnConfirm, marginRight: 6 }}>
                                {confirmingId === r.id ? '…' : 'Renvoyer'}
                              </button>
                            )}
                            <button onClick={() => linkRefundDone(r.id)} disabled={confirmingId === r.id} style={btnConfirm}>
                              {confirmingId === r.id ? '…' : 'Marquer remboursé'}
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Problèmes de retrait : échecs (raison), bloqués « en cours » — renvoi par le super admin */}
      <CashoutIssuesSection isSuper={isSuper} reviewCount={manualReview?.length ?? 0} onChanged={() => load(true)} />

      {/* Retraits en attente de vérification manuelle */}
      <div style={{ ...glass, padding: '18px 20px' }}>
        <h2 style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>
          Retraits en vérification manuelle {manualReview?.length > 0 && <span style={{ color: '#e53e3e' }}>({manualReview.length})</span>}
        <InfoTip k="Retraits en vérification manuelle" size={13} /></h2>
        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14 }}>
          Panne réseau pendant le virement : le montant est réservé sur le solde du coursier ou du marchand tant que le retrait n'est pas clos.
          Vérifiez l'issue dans le tableau de bord SamirPay (ou Wave / Orange Money), puis confirmez-le ou remboursez-le.
          Au-delà de {REVIEW_ALERT_HOURS} h, une alerte financière part.
        </p>
        {reviewNotice && (
          <div role="status" style={{ marginBottom: 12, padding: '8px 12px', borderRadius: 8, background: 'rgba(21,128,61,.08)', color: '#15803d', fontSize: 12, fontWeight: 600 }}>
            {reviewNotice}
          </div>
        )}
        {!manualReview || manualReview.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Aucun retrait en attente. ✓</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: 560, borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={thStyle}>Coursier</th>
                  <th style={thStyle}>Téléphone</th>
                  <th style={thStyle}>Montant</th>
                  <th style={thStyle}>Description</th>
                  <th style={thStyle}>Depuis</th>
                  <th style={thStyle}>Clore</th>
                </tr>
              </thead>
              <tbody>
                {manualReview.map(tx => (
                  <tr key={tx.id}>
                    <td style={tdStyle}>{tx.user?.name ?? '—'}</td>
                    <td style={tdStyle}>{tx.user?.phone ?? '—'}</td>
                    <td style={tdStyle}>{Math.abs(tx.amount).toLocaleString()} F</td>
                    <td style={tdStyle}>{tx.description}</td>
                    <td style={tdStyle} title={new Date(tx.createdAt).toLocaleString('fr-FR')}>
                      <span style={{ color: hoursSince(tx.createdAt) >= REVIEW_ALERT_HOURS ? '#dc2626' : undefined, fontWeight: hoursSince(tx.createdAt) >= REVIEW_ALERT_HOURS ? 700 : undefined }}>
                        {hoursSince(tx.createdAt)} h
                      </span>
                    </td>
                    <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>
                      <button
                        type="button"
                        onClick={() => { setReviewNotice(null); setReviewAction({ tx, mode: 'confirm' }) }}
                        style={{ ...reviewBtn, color: '#15803d', borderColor: 'rgba(21,128,61,.4)' }}
                      >Confirmé</button>
                      <button
                        type="button"
                        onClick={() => { setReviewNotice(null); setReviewAction({ tx, mode: 'refund' }) }}
                        style={{ ...reviewBtn, color: '#dc2626', borderColor: 'rgba(220,38,38,.4)', marginLeft: 6 }}
                      >Rembourser</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Transactions orphelines */}
      <div style={{ ...glass, padding: '18px 20px' }}>
        <h2 style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>
          Transactions orphelines {(orphans?.topups.length ?? 0) + (orphans?.orders.length ?? 0) > 0 &&
            <span style={{ color: '#e53e3e' }}>({(orphans?.topups.length ?? 0) + (orphans?.orders.length ?? 0)})</span>}
        <InfoTip k="Transactions orphelines" size={13} /></h2>
        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14 }}>
          SamirPay n'a jamais renvoyé d'identifiant de transaction — en attente depuis plus de 30 min, aucun suivi automatique possible.
        </p>
        {!orphans || (orphans.topups.length === 0 && orphans.orders.length === 0) ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Aucune transaction orpheline. ✓</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {orphans.topups.length > 0 && (
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Recharges ({orphans.topups.length})</div>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', minWidth: 480, borderCollapse: 'collapse' }}>
                    <thead><tr><th style={thStyle}>Utilisateur</th><th style={thStyle}>Montant</th><th style={thStyle}>Depuis</th><th style={thStyle}></th></tr></thead>
                    <tbody>
                      {orphans.topups.map(tx => (
                        <tr key={tx.id}>
                          <td style={tdStyle}>{tx.user?.name ?? '—'} ({tx.user?.phone ?? '—'})</td>
                          <td style={tdStyle}>{tx.amount.toLocaleString()} F</td>
                          <td style={tdStyle}>{new Date(tx.createdAt).toLocaleString('fr-FR')}</td>
                          <td style={tdStyle}>
                            <button
                              onClick={() => confirmOrphan('topup', tx.id)}
                              disabled={confirmingId === tx.id}
                              style={btnConfirm}
                            >
                              {confirmingId === tx.id ? '…' : 'Marquer payé'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {orphans.orders.length > 0 && (
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Paiements de commande ({orphans.orders.length})</div>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', minWidth: 560, borderCollapse: 'collapse' }}>
                    <thead><tr><th style={thStyle}>Client</th><th style={thStyle}>Montant demandé au client</th><th style={thStyle}>Opérateur</th><th style={thStyle}>Depuis</th><th style={thStyle}></th></tr></thead>
                    <tbody>
                      {orphans.orders.map(a => (
                        <tr key={a.id}>
                          <td style={tdStyle}>{a.order?.client?.name ?? '—'} ({a.order?.client?.phone ?? '—'})</td>
                          <td style={tdStyle}>{a.order?.amountDue != null ? formatF(a.order.amountDue) : '—'}</td>
                          <td style={tdStyle}>{PM_LABELS[a.operatorName] ?? a.operatorName}</td>
                          <td style={tdStyle}>{new Date(a.createdAt).toLocaleString('fr-FR')}</td>
                          <td style={tdStyle}>
                            <button
                              onClick={() => confirmOrphan('order', a.id)}
                              disabled={confirmingId === a.id}
                              style={btnConfirm}
                            >
                              {confirmingId === a.id ? '…' : 'Marquer payé'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Export rapprochement comptable */}
      <div style={{ ...glass, padding: '18px 20px' }}>
        <h2 style={{ fontSize: 14, fontWeight: 600, marginBottom: 14 }}>Export rapprochement comptable<InfoTip k="Export rapprochement comptable" size={13} /></h2>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <DateRangeFilter value={range} onChange={setRange} />
          <button onClick={handleExportDailyReport} disabled={exporting} style={btnPrimary}>
            {exporting ? 'Export…' : 'Exporter (2 CSV)'}
          </button>
        </div>
        <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 10 }}>
          Génère un CSV des recharges/retraits wallet et un CSV de toutes les commandes payées en ligne sur la période (heure exacte de
          confirmation SamirPay, montant payé par le client, opérateur, statut de la commande et remboursement éventuel).
        </p>
      </div>

      {reviewAction && (
        <CashoutReviewModal
          tx={reviewAction.tx}
          mode={reviewAction.mode}
          onClose={() => setReviewAction(null)}
          onDone={async (message) => {
            setReviewAction(null)
            setReviewNotice(message)
            await load(true)
          }}
        />
      )}
    </div>
  )
}

const thStyle  = { textAlign: 'left', padding: '8px 10px', color: 'var(--text-muted)', fontSize: 11, fontWeight: 600, borderBottom: '1px solid rgba(0,119,182,0.12)' }
const tdStyle  = { padding: '8px 10px', fontSize: 12.5, borderBottom: '1px solid rgba(0,0,0,0.04)' }
const btnPrimary = { padding: '8px 16px', borderRadius: 'var(--radius-sm)', border: 'none', background: 'var(--primary)', color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer' }
const reviewBtn   = { padding: '5px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid', background: 'transparent', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }
const btnConfirm  = { padding: '5px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(56,161,105,0.4)', background: 'rgba(56,161,105,0.08)', color: '#38a169', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }
