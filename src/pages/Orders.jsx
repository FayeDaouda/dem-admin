import { useState, useEffect, useCallback, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import api from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { useAutoRefresh } from '../lib/useAutoRefresh'
import { canSee, asksSuper, isSuperRole, ACTION_ROLES } from '../lib/droits'
import Badge from '../components/Badge'
import PageHeader from '../components/PageHeader'
import { RefreshCw, Search, X, MapPin, Phone, MessageCircle, Copy, Check, Plus } from 'lucide-react'
import { glass, glassInput, pageWrap, pageScroll, stickyTh, stickyCol, stickyThCol } from '../lib/glassStyles'
import DocThumb from '../components/DocThumb'
import { useUrlQuery } from '../lib/useUrlQuery'
import { cancelReasonLabel } from '../lib/cancelReasons'
import InfoTip from '../components/InfoTip'
import DispatchPicker from '../components/DispatchPicker'
import OrderRequestModal from './orders/OrderRequestModal'
import ClientOrderModal from './orders/ClientOrderModal'
import InternalNotes from '../components/InternalNotes'
import { clientCharge } from '../lib/orderPrice'

// Catégories de colis (dem-backend orders/package-categories.js)
const PACKAGE_LABELS = { DOCUMENTS: 'Documents', SMALL: 'Petit colis', LARGE: 'Grand colis', FOOD: 'Repas / alimentaire', VALUABLE: 'Objet de valeur', OTHER: 'Autre' }


const firstNonEmpty = (...values) => values.find(v => typeof v === 'string' && v.trim() !== '') ?? '—'

// DEM Pro : on affiche le nom de l'entreprise plutôt que le nom du responsable.
const clientDisplayName = (client, clientName, clientPhone) =>
  client?.role === 'DEM_PRO' && client?.proBusinessName?.trim()
    ? client.proBusinessName
    : firstNonEmpty(client?.name, clientName, client?.phone, clientPhone)

// Groupes de statut : mêmes clés que le serveur (admin.orders.service.js,
// ORDER_STATUS_GROUPS) — « En cours » = acceptée, récupérée ou en transit.
const FILTERS = [
  { key: 'all',       label: 'Toutes' },
  { key: 'scheduled', label: 'Programmées' },
  { key: 'pending',   label: 'En attente' },
  { key: 'active',    label: 'En cours' },
  { key: 'delivered', label: 'Livrées' },
  { key: 'cancelled', label: 'Annulées' },
]

// Types de course : mêmes clés que le serveur (admin.order-kinds.js). Une
// course peut avoir plusieurs types (ex. Mission programmée).
const TYPE_GROUPS = [
  { label: null, options: [
    { key: 'SIMPLE',       label: 'Simple' },
    { key: 'BATCH_CLIENT', label: 'Groupée (client)' },
    { key: 'BATCH_PRO',    label: 'Tournée DEM Pro' },
    { key: 'SCHEDULED',    label: 'Programmée' },
  ] },
  { label: 'Mission', options: [
    { key: 'MISSION',            label: 'Toutes les Missions' },
    { key: 'MISSION_FOOD',       label: 'Mission · Repas' },
    { key: 'MISSION_GIFT',       label: 'Mission · Fleurs ou cadeau' },
    { key: 'MISSION_DOCUMENTS',  label: 'Mission · Documents' },
    { key: 'MISSION_OTHER',      label: 'Mission · Autre chose' },
    { key: 'MISSION_ROUND_TRIP', label: 'Mission · Aller-retour' },
  ] },
  { label: 'Origine', options: [
    { key: 'API',        label: 'API partenaires' },
    { key: 'ORDER_LINK', label: 'Lien de commande (boutique)' },
    { key: 'ADMIN',      label: 'Créée par l’admin' },
  ] },
]
const TYPE_KEYS = TYPE_GROUPS.flatMap(g => g.options.map(o => o.key))

// Pastilles du type dans la ligne (la Mission a déjà la sienne)
function typeTags(o) {
  const pro = o.client?.role === 'DEM_PRO'
  return [
    o.batchOrderId && (pro ? { label: 'TOURNÉE', title: 'Tournée DEM Pro' } : { label: 'GROUPÉE', title: 'Livraison groupée (client)' }),
    o.scheduledAt && { label: 'PROGRAMMÉE', title: `Programmée pour le ${fmtDate(o.scheduledAt)}` },
    o.origin === 'API' && { label: 'API', title: 'Créée par l’API partenaires' },
    o.origin === 'ORDER_LINK' && { label: 'LIEN', title: 'Demande du lien de commande (boutique DEM Pro)' },
    o.createdByAdminId && { label: 'ADMIN', title: `Créée depuis l’admin${o.createdByName ? ` par ${o.createdByName}` : ''}` },
    pro && !o.batchOrderId && !o.origin && { label: 'PRO', title: 'Commande d’un compte DEM Pro' },
  ].filter(Boolean)
}

const LIVE_STATUSES = ['PENDING', 'ACCEPTED', 'PICKED_UP', 'IN_TRANSIT']
const LATE_MIN = 5 // au-delà, une course en attente s'affiche en orange (comme le Dashboard)

const fmtDate = d => d ? new Date(d).toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'
const fmtTime = d => d ? new Date(d).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : null

function minutesSince(date) {
  return date ? Math.max(0, Math.round((Date.now() - new Date(date).getTime()) / 60000)) : null
}

function formatDuration(min) {
  if (min == null) return '—'
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  return h < 24 ? `${h} h ${String(min % 60).padStart(2, '0')}` : `${Math.floor(h / 24)} j ${h % 24} h`
}

export default function Orders() {
  const { user } = useAuth()
  const role = user?.adminRole
  const canDispatchRole = canSee(role, ACTION_ROLES.orderDispatch)
  const dispatchAll = canSee(role, ACTION_ROLES.orderDispatchAll) // sinon (Commercial) : courses DEM Pro seulement
  const canCancel   = canSee(role, ACTION_ROLES.orderCancel)
  const canCancelAny = canSee(role, ACTION_ROLES.orderCancelAny) // sinon : course en attente seulement
  const askSuper    = asksSuper(role) // Resp. flottes : « Demander » au Super Admin (niveau 2)
  const [orderRequest, setOrderRequest] = useState(null) // 'cancel' | 'geste'
  const canCreateForClient = canSee(role, ACTION_ROLES.orderCreateForClient)
  const [clientOrder, setClientOrder] = useState(false) // fenêtre « Nouvelle course client »
  const [dispatchNew, setDispatchNew] = useState(null)   // course juste créée, à proposer / attribuer
  const canMarkPaid = canSee(role, ACTION_ROLES.orderMarkPaid)
  const canForce    = canSee(role, ACTION_ROLES.orderForceStatus)
  const LIMIT = 50

  // Filtre et recherche gardés dans l'adresse (?statut=…&q=…) : un lien ou un
  // rechargement rouvre la même liste. ?q= vient aussi de la recherche globale.
  const [params, setParams] = useSearchParams()
  const statusFilter = FILTERS.some(f => f.key === params.get('statut')) ? params.get('statut') : 'all'
  const proOnly = params.get('pro') === '1' // filtre « Commandes DEM Pro » (?pro=1)
  const typeFilter = TYPE_KEYS.includes(params.get('type')) ? params.get('type') : '' // ?type=…
  const [search, setSearch] = useState(() => params.get('q') ?? '')
  useUrlQuery(setSearch)
  const [debouncedSearch, setDebouncedSearch] = useState(search.trim())

  const [orders, setOrders]   = useState([])
  const [total, setTotal]     = useState(0)
  const [counts, setCounts]   = useState({})
  const [page, setPage]       = useState(1)
  const [loading, setLoading] = useState(true)
  const [notice, setNotice]   = useState(null) // message de la page (après une action)

  const [detail, setDetail]   = useState(null)
  const [confirming, setConfirming] = useState(null) // 'paid' | 'redispatch' | 'PICKED_UP' | 'DELIVERED'
  // « Marquer payé » : comment le coursier a encaissé — obligatoire (sans
  // ça la course restait « Payée » sans mode, impossible à vérifier ensuite)
  const [paidMethod, setPaidMethod] = useState('')
  const [busy, setBusy]       = useState(false)
  const [actionError, setActionError] = useState('')
  const [driverPicker, setDriverPicker] = useState(null) // true = fenêtre de dispatch ouverte
  const [cancelReasons, setCancelReasons] = useState(null)
  const [cancelPicker, setCancelPicker]   = useState(null) // { orderId, code, note }

  function toggleProOnly() {
    setParams(prev => {
      const next = new URLSearchParams(prev)
      if (proOnly) next.delete('pro')
      else next.set('pro', '1')
      return next
    }, { replace: true })
    setPage(1)
  }

  function setType(key) {
    setParams(prev => {
      const next = new URLSearchParams(prev)
      if (key) next.set('type', key)
      else next.delete('type')
      return next
    }, { replace: true })
    setPage(1)
  }

  function setFilter(key) {
    setParams(prev => {
      const next = new URLSearchParams(prev)
      if (key === 'all') next.delete('statut')
      else next.set('statut', key)
      return next
    }, { replace: true })
    setPage(1)
  }

  useEffect(() => {
    const t = setTimeout(() => {
      const q = search.trim()
      setDebouncedSearch(q)
      setPage(1)
      setParams(prev => {
        const next = new URLSearchParams(prev)
        if (q) next.set('q', q)
        else next.delete('q')
        return next
      }, { replace: true })
    }, 350)
    return () => clearTimeout(t)
  }, [search, setParams])

  // Liste (statut + recherche appliqués par le serveur sur TOUTES les commandes)
  // et nombre de courses par filtre, pour la même recherche.
  const lastRequest = useRef(0)
  const fetch = useCallback(async (silent = false) => {
    const requestId = ++lastRequest.current
    if (!silent) setLoading(true)
    const base = { ...(debouncedSearch ? { search: debouncedSearch } : {}), ...(proOnly ? { clientType: 'DEM_PRO' } : {}), ...(typeFilter ? { kind: typeFilter } : {}) }
    try {
      const listParams = { ...base, page, limit: LIMIT }
      if (statusFilter !== 'all') listParams.group = statusFilter
      const [list, ...countRes] = await Promise.all([
        api.get('/admin/orders', { params: listParams }),
        ...FILTERS.map(f => api.get('/admin/orders', { params: { ...base, limit: 1, ...(f.key === 'all' ? {} : { group: f.key }) } }).catch(() => null)),
      ])
      if (requestId !== lastRequest.current) return // réponse périmée
      setOrders(Array.isArray(list.data?.orders) ? list.data.orders : [])
      setTotal(list.data?.total ?? 0)
      setCounts(Object.fromEntries(FILTERS.map((f, i) => [f.key, countRes[i]?.data?.total])))
    } catch (e) {
      console.error(e)
    } finally {
      if (!silent && requestId === lastRequest.current) setLoading(false)
    }
  }, [page, statusFilter, debouncedSearch, proOnly, typeFilter])

  useEffect(() => { fetch() }, [fetch])
  useAutoRefresh(() => fetch(true))

  const totalPages = Math.max(1, Math.ceil(total / LIMIT))

  // ── Fiche ──
  // Affichage immédiat avec la ligne de la liste, puis complétée par
  // GET /admin/orders/:id (origine de la réduction, etc.)
  const openDetail = (o) => {
    setDetail(o)
    setConfirming(null)
    setActionError('')
    api.get(`/admin/orders/${o.id}`)
      .then(res => setDetail(prev => (prev?.id === o.id ? { ...prev, ...res.data } : prev)))
      .catch(() => {})
  }

  const closeDetail = () => { if (!busy) { setDetail(null); setConfirming(null); setActionError('') } }

  async function runAction(fn) {
    setBusy(true)
    setActionError('')
    try { await fn() }
    catch (e) { setActionError(e.response?.data?.message ?? 'L’action a échoué. Réessayez.') }
    finally { setBusy(false) }
  }

  const markPaid = () => runAction(async () => {
    if (!paidMethod) return
    await api.patch(`/admin/orders/${detail.id}/payment`, { paymentStatus: 'PAID', paymentMethod: paidMethod })
    setDetail(prev => prev ? { ...prev, paymentStatus: 'PAID', paymentMethod: paidMethod } : prev)
    setConfirming(null)
    fetch(true)
  })

  const redispatch = () => runAction(async () => {
    await api.patch(`/admin/orders/${detail.id}/redispatch`)
    setDetail(prev => prev ? { ...prev, status: 'PENDING', driver: null } : prev)
    setConfirming(null)
    fetch(true)
  })

  // Coursier bloqué (téléphone qui plante, app figée) : l'admin marque le
  // colis récupéré ou livré à sa place. Le serveur passe par les mêmes
  // étapes que l'app coursier : crédit du coursier, badges, client prévenu.
  const forceStatus = (status) => runAction(async () => {
    await api.patch(`/admin/orders/${detail.id}/force-status`, { status })
    setConfirming(null)
    setNotice({ ok: true, text: status === 'DELIVERED' ? 'Course marquée livrée.' : 'Colis marqué récupéré.' })
    const res = await api.get(`/admin/orders/${detail.id}`)
    setDetail(prev => (prev?.id === res.data?.id ? { ...prev, ...res.data } : prev))
    fetch(true)
  })

  // Proposer / attribuer / réattribuer : components/DispatchPicker.jsx
  const openDriverPicker = () => setDriverPicker(true)
  const onDispatched = ({ text, order }) => {
    setDriverPicker(null)
    setNotice({ ok: true, text })
    if (order) setDetail(prev => (prev?.id === order.id ? { ...prev, ...order } : prev))
    else setDetail(null)
    fetch(true)
  }

  // Le motif d'annulation détermine le message envoyé au client/coursier —
  // toujours choisi dans une liste préparée par le backend (jamais de texte
  // libre affiché tel quel), voir dem-backend/admin-cancel-reasons.js.
  const openCancelPicker = async () => {
    setCancelPicker({ orderId: detail.id, code: '', note: '', error: '' })
    if (cancelReasons) return
    try {
      const res = await api.get('/admin/orders/cancel-reasons')
      setCancelReasons(res.data?.reasons ?? [])
    } catch {
      setCancelReasons([])
    }
  }

  const confirmCancelOrder = async () => {
    if (!cancelPicker?.code) return
    setBusy(true)
    try {
      await api.patch(`/admin/orders/${cancelPicker.orderId}/cancel`, { reasonCode: cancelPicker.code, note: cancelPicker.note || undefined })
      setCancelPicker(null)
      setDetail(null)
      setNotice({ ok: true, text: 'Course annulée.' })
      fetch(true)
    } catch (e) {
      setCancelPicker(p => p ? { ...p, error: e.response?.data?.message ?? 'Erreur lors de l’annulation' } : p)
    } finally { setBusy(false) }
  }

  // Actions possibles sur la course ouverte (droits d'affichage = droits serveur)
  const proOrder = detail?.client?.role === 'DEM_PRO'
  const canDispatch = canDispatchRole && (dispatchAll || proOrder)
  // Commercial : demandes sur les commandes Pro ; sans droit d'annuler, toute
  // course non terminée s'annule par une demande
  const askHere = askSuper && (dispatchAll || proOrder)
  const askCancel = askHere && (canCancel
    ? !canCancelAny && ['ACCEPTED', 'PICKED_UP', 'IN_TRANSIT'].includes(detail?.status)
    : !['DELIVERED', 'CANCELLED'].includes(detail?.status))
  const actions = detail ? [
    canDispatch && detail.status === 'PENDING' && !detail.driver && { key: 'pick', label: 'Proposer / attribuer', color: '#0077b6', onClick: openDriverPicker },
    canDispatch && detail.driver && (isSuperRole(role) ? ['ACCEPTED', 'PICKED_UP', 'IN_TRANSIT'] : ['ACCEPTED']).includes(detail.status) && { key: 'reassign', label: 'Réattribuer', color: '#7c3aed', onClick: openDriverPicker },
    canDispatch && detail.status === 'ACCEPTED' && { key: 'redispatch', label: 'Relancer la recherche', color: '#f97316', onClick: () => setConfirming('redispatch') },
    canForce && detail.driver && detail.status === 'ACCEPTED' && { key: 'pickup', label: 'Colis récupéré', color: '#7c3aed', onClick: () => setConfirming('PICKED_UP') },
    canForce && detail.driver && ['ACCEPTED', 'PICKED_UP', 'IN_TRANSIT'].includes(detail.status) && { key: 'deliver', label: 'Colis livré', color: '#16a34a', onClick: () => setConfirming('DELIVERED') },
    canMarkPaid && detail.status === 'DELIVERED' && detail.paymentStatus === 'PENDING' && { key: 'paid', label: 'Marquer payé', color: '#16a34a', onClick: () => { setPaidMethod(''); setConfirming('paid') } },
    canCancel && !['DELIVERED', 'CANCELLED'].includes(detail.status) && (canCancelAny || ['SCHEDULED', 'PENDING'].includes(detail.status)) && { key: 'cancel', label: 'Annuler la course', color: '#dc2626', onClick: openCancelPicker },
    askCancel && { key: 'ask-cancel', label: "Demander l'annulation", color: '#dc2626', onClick: () => setOrderRequest('cancel') },
    askHere && detail.status !== 'CANCELLED' && (detail.client?.id || detail.clientId) && { key: 'ask-geste', label: 'Demander un geste', color: '#7c3aed', onClick: () => setOrderRequest('geste') },
  ].filter(Boolean) : []

  // Texte et action de la confirmation ouverte
  const driverName = detail?.driver ? firstNonEmpty(detail.driver.name, detail.driver.phone) : 'le coursier'
  const confirmCopy = !confirming ? null
    : confirming === 'paid' ? { title: `Marquer le paiement de ${clientCharge(detail).toLocaleString('fr-FR')} F comme reçu par ${driverName} ?`, button: 'Confirmer', color: '#16a34a', run: markPaid, disabled: !paidMethod }
    : confirming === 'redispatch' ? { title: 'Relancer la recherche ? Le coursier actuel sera retiré et un nouveau coursier sera cherché automatiquement.', button: 'Confirmer', color: '#f97316', run: redispatch }
    : confirming === 'PICKED_UP' ? { title: `Marquer le colis comme récupéré par ${driverName} ?`, button: 'Colis récupéré', color: '#7c3aed', run: () => forceStatus('PICKED_UP') }
    : { title: `Marquer la course comme livrée par ${driverName} ?`, button: 'Colis livré', color: '#16a34a', run: () => forceStatus('DELIVERED') }
  const confirmHint = confirming === 'PICKED_UP'
    ? 'Sans code de retrait ni contrôle de distance. Le client est prévenu que son colis est en route.'
    : confirming === 'DELIVERED'
      ? `Sans code de livraison. ${driverName} est crédité de ${(detail?.price ?? 0).toLocaleString('fr-FR')} F et le client est prévenu. La course passe en Livrée : impossible de revenir en arrière.`
      : confirming === 'paid'
        ? 'Un paiement en ligne se confirme tout seul : ne marquez payé que ce que le coursier a encaissé lui-même. Les frais DEM sont repris sur son wallet.'
        : null
  // Paiement de la course, rappelé avant « Colis livré »
  const deliverPayment = confirming === 'DELIVERED' && detail ? paymentSummary(detail) : null

  return (
    <div style={pageWrap}>
      <PageHeader
        title="Courses"
        subtitle="Toutes les commandes, du plus récent au plus ancien"
        actions={<>
          <button onClick={() => fetch()} style={btnOutline}><RefreshCw size={14} /> Actualiser</button>
          {canCreateForClient && (
            <button onClick={() => setClientOrder(true)} style={{ ...btnOutline, background: 'var(--primary)', color: '#fff', border: 'none', fontWeight: 600 }}><Plus size={14} /> Nouvelle course client</button>
          )}
        </>}
      />

      {notice && (
        <div style={{ ...glass, display: 'flex', alignItems: 'center', gap: 10, padding: '8px 14px', marginBottom: 12, fontSize: 13, color: notice.ok ? '#15803d' : '#dc2626', flexShrink: 0 }}>
          <span style={{ flex: 1 }}>{notice.text}</span>
          <button onClick={() => setNotice(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}><X size={14} /></button>
        </div>
      )}

      {/* Recherche + filtres de statut, sur une ligne */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16, flexWrap: 'wrap', flexShrink: 0 }}>
        <div style={{ position: 'relative', flex: '0 1 320px', minWidth: 220 }}>
          <Search size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="ID, client, entreprise, coursier, adresse…"
            style={{ ...glassInput, paddingLeft: 36, width: '100%' }}
          />
        </div>
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', background: 'rgba(255,255,255,.45)', borderRadius: 'var(--radius)', padding: 4 }}>
          {FILTERS.map(f => {
            const active = statusFilter === f.key
            return (
              <button key={f.key} onClick={() => setFilter(f.key)} style={{
                padding: '6px 12px', borderRadius: 'var(--radius-sm)', border: 'none', cursor: 'pointer', fontSize: 12.5,
                background: active ? 'var(--primary)' : 'transparent', color: active ? '#fff' : 'var(--text-muted)', fontWeight: active ? 700 : 500,
              }}>
                {f.label}{counts[f.key] != null && <span style={{ marginLeft: 5, opacity: 0.8 }}>{counts[f.key].toLocaleString('fr-FR')}</span>}
              </button>
            )
          })}
        </div>
        <button onClick={toggleProOnly} title="Seulement les commandes des comptes DEM Pro" style={{
          padding: '7px 12px', borderRadius: 'var(--radius-sm)', fontSize: 12.5, cursor: 'pointer', fontWeight: proOnly ? 700 : 500,
          border: `1px solid ${proOnly ? '#f97316' : 'rgba(0,119,182,.25)'}`, background: proOnly ? 'rgba(249,115,22,.12)' : 'rgba(255,255,255,.5)', color: proOnly ? '#c2410c' : 'var(--text-muted)',
        }}>Commandes DEM Pro</button>
        <select value={typeFilter} onChange={e => setType(e.target.value)} title="Type de course" aria-label="Type de course"
          style={{ ...glassInput, width: 'auto', padding: '6px 10px', fontSize: 12.5, fontWeight: typeFilter ? 700 : 500, color: typeFilter ? 'var(--text)' : 'var(--text-muted)' }}>
          <option value="">Tous les types de course</option>
          {TYPE_GROUPS.map(g => g.label
            ? <optgroup key={g.label} label={g.label}>{g.options.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}</optgroup>
            : g.options.map(o => <option key={o.key} value={o.key}>{o.label}</option>))}
        </select>
      </div>

      <div style={pageScroll}>
        <div style={card}>
          {loading ? (
            <div style={{ color: 'var(--text-muted)', padding: 20 }}>Chargement…</div>
          ) : orders.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', padding: 20, textAlign: 'center' }}>Aucune course pour ce filtre.</div>
          ) : (
            <table style={tableStyle}>
              <thead>
                <tr>
                  {['ID', 'Type', 'Statut', 'Client', 'Coursier', 'Trajet', 'Prix client', 'Paiement', 'Créée le'].map((h, i) => (
                    <th key={h} style={{ ...thStyle, ...(i === 0 ? stickyThCol : stickyTh) }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {orders.map(o => {
                  const live = LIVE_STATUSES.includes(o.status)
                  const since = live ? minutesSince(o.status === 'PENDING' ? o.createdAt : (o.acceptedAt ?? o.createdAt)) : null
                  const late = o.status === 'PENDING' && since >= LATE_MIN
                  return (
                    <tr key={o.id} style={{ borderBottom: '1px solid var(--border)', cursor: 'pointer' }} onClick={() => openDetail(o)}>
                      <td style={{ ...tdStyle, ...stickyCol }}><code style={{ fontSize: 11, color: 'var(--text-muted)' }}>{o.id.slice(0, 8)}</code></td>
                      <td style={tdStyle}>
                        <Badge status={o.orderType} />
                        {o.missionKind && (
                          <span title={o.missionIssue ? `Mission · problème au retrait (${MISSION_ISSUES[o.missionIssue] ?? o.missionIssue})` : `Mission · ${MISSION_LABELS[o.missionKind] ?? o.missionKind}`}
                            style={{ display: 'inline-block', marginLeft: 6, fontSize: 10.5, fontWeight: 700, padding: '2px 8px', borderRadius: 999,
                              background: o.missionIssue ? 'rgba(245,158,11,.15)' : 'rgba(3,4,94,.10)', color: o.missionIssue ? '#b45309' : '#03045E' }}>
                            MISSION{o.missionIssue ? ' · !' : ''}
                          </span>
                        )}
                        {typeTags(o).map(t => <span key={t.label} title={t.title} style={typeTag}>{t.label}</span>)}
                      </td>
                      <td style={tdStyle}>{(() => { const f = deliveryFailure(o); return f
                        ? <Badge status={f.returned ? 'CANCELLED' : 'FLAGGED'} label={f.returned ? 'Colis rendu' : 'Livraison impossible'} />
                        : <Badge status={o.status} /> })()}</td>
                      <td style={tdStyle}>{clientDisplayName(o.client, o.clientName, o.clientPhone)}</td>
                      <td style={tdStyle}>{firstNonEmpty(o.driver?.name, o.driver?.phone)}</td>
                      <td style={{ ...tdStyle, fontSize: 12, maxWidth: 240 }} title={`${o.pickupAddress} → ${o.deliveryAddress}`}>
                        <div style={ellipsis}>{o.pickupAddress}</div>
                        <div style={{ ...ellipsis, color: 'var(--text-muted)' }}>→ {o.deliveryAddress}</div>
                      </td>
                      <td style={{ ...tdStyle, fontWeight: 600, whiteSpace: 'nowrap' }}>{clientCharge(o).toLocaleString('fr-FR')} F</td>
                      {/* Le paiement n'a de sens qu'une fois la course livrée */}
                      <td style={tdStyle}>{o.status === 'DELIVERED' ? <Badge status={o.paymentStatus ?? 'PENDING'} /> : <span style={{ color: 'var(--text-muted)' }}>—</span>}</td>
                      <td style={{ ...tdStyle, fontSize: 12, whiteSpace: 'nowrap' }}>
                        <div style={{ color: 'var(--text-muted)' }}>{fmtDate(o.createdAt)}</div>
                        {live && <div style={{ fontWeight: late ? 700 : 500, color: late ? '#f59e0b' : 'var(--text-muted)' }}>{o.status === 'PENDING' ? 'attend' : 'en cours'} depuis {formatDuration(since)}</div>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, marginTop: 12 }}>
          <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1} style={btnOutline}>← Préc.</button>
          <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            Page {page} / {totalPages} — {total.toLocaleString('fr-FR')} course{total > 1 ? 's' : ''}
          </span>
          <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages} style={btnOutline}>Suiv. →</button>
        </div>
      </div>

      {/* ── Fiche d'une course : en-tête, actions, puis deux colonnes ── */}
      {detail && (
        <div style={overlay} onClick={closeDetail}>
          <div style={modalBox} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
              <div>
                <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                  Course <code style={{ fontSize: 13, color: 'var(--text-muted)' }}>{detail.id.slice(0, 8)}</code>
                  <CopyButton text={detail.id} />
                </h2>
                <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                  <Badge status={detail.orderType} />
                  <Badge status={detail.status} />
                  {detail.status === 'DELIVERED' && <Badge status={detail.paymentStatus ?? 'PENDING'} />}
                  {detail.batchOrderId && <span style={pill}>Livraison groupée DEM Pro</span>}
                  {(() => { const f = deliveryFailure(detail); return f && (
                    <span style={{ ...pill, background: f.returned ? 'rgba(100,116,139,.14)' : 'rgba(220,38,38,.12)', color: f.returned ? '#475569' : '#b91c1c' }}>
                      {f.returned ? 'Colis rendu à la boutique' : 'Livraison impossible'}
                    </span>
                  ) })()}
                  {/* Code de retrait DEM Pro : donné par la boutique, ou retrait sans code */}
                  {detail.pickupCode?.verified && <span style={pill}>Code de retrait donné</span>}
                  {detail.pickupCode?.skipped && (
                    <span style={{ ...pill, background: 'rgba(245,158,11,.14)', color: '#b45309' }}>
                      Retrait sans code{detail.pickupCode.skippedBy === 'ADMIN' ? ' (admin)' : ''}
                    </span>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 22, fontWeight: 800 }}>{clientCharge(detail).toLocaleString('fr-FR')} F</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>prix client · créée le {fmtDate(detail.createdAt)}</div>
                </div>
                <button onClick={closeDetail} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}><X size={18} /></button>
              </div>
            </div>

            {/* Attribution en cours par un autre admin (C13) */}
            {detail.dispatchLock && (
              <div style={{ fontSize: 12.5, fontWeight: 600, color: '#b45309', background: 'rgba(245,158,11,.10)', padding: '6px 10px', borderRadius: 8, marginBottom: 10 }}>
                En cours d'attribution par {detail.dispatchLock.byName ?? 'un autre admin'}
              </div>
            )}

            {/* Actions, en haut */}
            {actions.length > 0 && !confirming && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
                {actions.map(a => (
                  <button key={a.key} onClick={a.onClick} disabled={busy} style={{ ...btnOutline, color: a.color, borderColor: a.color, background: a.color + '14', fontWeight: 600 }}>{a.label}</button>
                ))}
              </div>
            )}

            {/* Confirmation dans la fiche (plus de fenêtre du navigateur) */}
            {confirming && (
              <div style={{ background: 'var(--surface2)', borderRadius: 10, padding: '12px 14px', marginBottom: 14, fontSize: 13 }}>
                <div style={{ fontWeight: 600, marginBottom: confirmHint ? 4 : 8 }}>{confirmCopy.title}</div>
                {confirmHint && <div style={{ color: 'var(--text-muted)', marginBottom: 8 }}>{confirmHint}</div>}
                {deliverPayment && (
                  <div style={{ fontWeight: 600, color: deliverPayment.color, marginBottom: 8 }}>Paiement : {deliverPayment.label}</div>
                )}
                {confirming === 'paid' && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                    {COLLECT_METHODS.map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setPaidMethod(val)}
                        disabled={busy}
                        aria-pressed={paidMethod === val}
                        style={{ ...btnOutline, ...(paidMethod === val ? { background: 'var(--primary)', color: '#fff', borderColor: 'transparent', fontWeight: 600 } : {}) }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button onClick={() => setConfirming(null)} disabled={busy} style={btnOutline}>Retour</button>
                  <button onClick={confirmCopy.run} disabled={busy || confirmCopy.disabled} style={{ ...btnOutline, color: '#fff', background: confirmCopy.color, borderColor: 'transparent', fontWeight: 600, opacity: confirmCopy.disabled ? 0.5 : 1 }}>
                    {busy ? 'En cours…' : confirmCopy.button}
                  </button>
                </div>
              </div>
            )}
            {actionError && <div style={{ fontSize: 12.5, color: '#dc2626', marginBottom: 12 }}>{actionError}</div>}

            <div className="fiche-cols">
              {/* Colonne gauche : déroulé de la course */}
              <div>
                <FicheSection title="Chronologie">
                  <Timeline order={detail} />
                </FicheSection>

                <FicheSection title="Trajet">
                  <Place label="Départ" address={detail.pickupAddress} lat={detail.pickupLatitude} lng={detail.pickupLongitude} />
                  <Place label="Arrivée" address={detail.deliveryAddress} lat={detail.deliveryLatitude} lng={detail.deliveryLongitude} />
                  {detail.packageCategory && (
                    <Row label="Type de colis" value={[
                      PACKAGE_LABELS[detail.packageCategory] ?? detail.packageCategory,
                      detail.isFragile ? 'Fragile' : null,
                      detail.packageSurcharge > 0 ? `supplément ${Math.round(detail.packageSurcharge).toLocaleString('fr-FR')} F` : null,
                      detail.prohibitedItemsAckAt ? 'objets interdits : absence confirmée par le client' : null,
                    ].filter(Boolean).join(' · ')} />
                  )}
                  {(detail.description || detail.weight) && (
                    <Row label="Colis" value={[detail.description, detail.weight ? `${detail.weight} kg` : null].filter(Boolean).join(' · ')} />
                  )}
                </FicheSection>

                {(() => {
                  const f = deliveryFailure(detail)
                  if (!f) return null
                  return (
                    <FicheSection title={f.returned ? 'Colis rendu à la boutique' : 'Livraison impossible'}>
                      <Row label="Motif" value={<strong style={{ color: '#b91c1c' }}>{f.reason}</strong>} />
                      {f.note && <Row label="Note du coursier" value={f.note} />}
                      <Row label="Appels au destinataire" value={`${f.calls}`} />
                      <Row label="Déclarée le" value={fmtDate(f.declaredAt)} />
                      {f.returned
                        ? <Row label="Colis rendu le" value={fmtDate(f.returnedAt)} />
                        : <Row label="Retour" value={<span style={{ color: '#b45309', fontWeight: 600 }}>Colis en route vers la boutique</span>} />}
                      {f.charge > 0 && (
                        <Row label="Facturé au commerçant" value={
                          <span>
                            <strong>{Math.round(f.charge).toLocaleString('fr-FR')} F</strong>
                            {f.returnFee > 0 && <span style={{ display: 'block', fontSize: 12, color: 'var(--text-muted)' }}>aller {Math.round(f.charge - f.returnFee).toLocaleString('fr-FR')} F + retour {Math.round(f.returnFee).toLocaleString('fr-FR')} F</span>}
                          </span>
                        } />
                      )}
                    </FicheSection>
                  )
                })()}

                {detail.missionKind && (
                  <FicheSection title={`Mission · ${MISSION_LABELS[detail.missionKind] ?? detail.missionKind}`}>
                    {detail.missionKind === 'ROUND_TRIP' ? (<>
                      <Row label="Transporte" value={detail.missionItem ?? '—'} />
                      <Row label="Étape" value={detail.missionStopAddress ?? '—'} />
                      <Row label="À l’étape" value={(detail.missionStopActions ?? '').split(',').filter(Boolean).map(a => STOP_ACTIONS[a] ?? a).join(' · ') || '—'} />
                      <Row label="Accueille" value={`${detail.missionStopContactName ?? '—'}${detail.missionStopContactPhone ? ` · ${detail.missionStopContactPhone}` : ''}`} />
                      {detail.missionStopNote && <Row label="Consigne" value={`« ${detail.missionStopNote} »`} />}
                      {detail.missionStopWaitMin > 0 && <Row label="Attente à l’étape" value={`jusqu’à ${detail.missionStopWaitMin} min`} />}
                      <Row label="Suivi de l’étape" value={detail.missionStopDoneAt
                        ? `${detail.missionStopFailed ? 'non faite (problème signalé)' : 'faite, code vérifié'} à ${new Date(detail.missionStopDoneAt).toLocaleTimeString('fr-FR', { timeStyle: 'short' })}`
                        : detail.missionStopArrivedAt ? `coursier sur place depuis ${new Date(detail.missionStopArrivedAt).toLocaleTimeString('fr-FR', { timeStyle: 'short' })}` : 'pas encore'} />
                      {detail.missionLegs && <Row label="Prix" value={`aller ${Math.round(detail.missionLegs.outbound).toLocaleString('fr-FR')} F + retour ${Math.round(detail.missionLegs.back).toLocaleString('fr-FR')} F − ${detail.missionLegs.discountPct} % (${Math.round(detail.missionLegs.discount).toLocaleString('fr-FR')} F)`} />}
                    </>) : <Row label="Au nom de" value={detail.missionPickupName ?? '—'} />}
                    {detail.missionReference && <Row label="Référence" value={detail.missionReference} />}
                    {detail.missionReadyAt && <Row label="Prête à" value={new Date(detail.missionReadyAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })} />}
                    {detail.missionWaitMin > 0 && <Row label="Attente sur place" value={`jusqu’à ${detail.missionWaitMin} min`} />}
                    {detail.missionSize && <Row label="Taille" value={MISSION_SIZES[detail.missionSize] ?? detail.missionSize} />}
                    {detail.missionMessage && <Row label="Petit mot" value={`« ${detail.missionMessage} »`} />}
                    {detail.missionSurprise && <Row label="Surprise" value="aucun SMS au destinataire avant la remise" />}
                    <Row label="Forfait" value={`${Math.round(detail.missionFee ?? 0).toLocaleString('fr-FR')} F (compris dans la part coursier)`} />
                    {detail.missionKind !== 'ROUND_TRIP' && <Row label="Déjà payée" value={detail.missionPrepaidAckAt ? `confirmé par le client le ${new Date(detail.missionPrepaidAckAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}` : '—'} />}
                    {detail.missionIssue && (
                      <div style={{ fontSize: 13, fontWeight: 600, color: '#b45309', background: 'rgba(245,158,11,.12)', borderRadius: 10, padding: '8px 12px' }}>
                        {detail.missionIssue.startsWith('STOP_') ? 'Problème à l’étape' : 'Problème au retrait'} : {MISSION_ISSUES[detail.missionIssue] ?? detail.missionIssue}
                        {detail.missionIssueNote ? ` — « ${detail.missionIssueNote} »` : ''}
                        {detail.missionIssueAt ? ` (${new Date(detail.missionIssueAt).toLocaleTimeString('fr-FR', { timeStyle: 'short' })})` : ''}
                      </div>
                    )}
                    {detail.missionRefPhotoUrl && <DocThumb url={detail.missionRefPhotoUrl} label={detail.missionKind === 'ROUND_TRIP' ? 'Photo du document (client)' : 'Photo du bon (client)'} width={160} height={120} />}
                    {detail.missionStopPhotoUrl && <DocThumb url={detail.missionStopPhotoUrl} label="Photo à l’étape (coursier)" width={160} height={120} />}
                  </FicheSection>
                )}

                {Array.isArray(detail.items) && detail.items.length > 0 && (
                  <FicheSection title={`Articles (${detail.items.length})`}>
                    {detail.items.map((it, i) => (
                      <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 13 }}>
                        <span>{it.name ?? 'Article'} <span style={{ color: 'var(--text-muted)' }}>× {it.quantity ?? 1}</span></span>
                        <span style={{ whiteSpace: 'nowrap' }}>{((Number(it.price) || 0) * (Number(it.quantity) || 1)).toLocaleString('fr-FR')} F</span>
                      </div>
                    ))}
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {detail.proPaymentMode === 'SPLIT_IN_APP' ? 'Articles payés dans l’app (inclus dans le paiement en ligne)'
                        : detail.proPaymentMode === 'PREPAID_LINK' ? 'Articles payés en ligne par le client (lien de commande) — rien à encaisser pour eux'
                        : 'Articles réglés hors de l’app'}
                    </div>
                  </FicheSection>
                )}

                {detail.pickupPhotoUrl && (
                  <FicheSection title={detail.missionKind ? 'Commande récupérée (photo du coursier)' : 'Colis au départ'}>
                    <DocThumb url={detail.pickupPhotoUrl} label="Photo au départ" width={160} height={120} />
                  </FicheSection>
                )}

                {detail.status === 'DELIVERED' && (
                  <FicheSection title="Preuve de livraison">
                    {detail.proofPhotoUrl
                      ? <DocThumb url={detail.proofPhotoUrl} label="Photo" width={160} height={120} />
                      : <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Aucune photo envoyée par le coursier.</div>}
                  </FicheSection>
                )}
              </div>

              {/* Colonne droite : personnes et argent */}
              <div>
                <FicheSection title="Personnes">
                  <PersonCard role={detail.client?.role === 'DEM_PRO' ? 'Client · DEM Pro' : 'Client'}
                    name={clientDisplayName(detail.client, detail.clientName, detail.clientPhone)}
                    phone={firstNonEmpty(detail.client?.phone, detail.clientPhone)}
                    extra={detail.createdByName ? `Créée par ${detail.createdByName}` : null} />
                  <PersonCard role="Coursier"
                    name={firstNonEmpty(detail.driver?.name, detail.driver?.phone)}
                    phone={detail.driver?.phone}
                    extra={[
                      detail.driver ? [detail.driver.vehicleType, detail.driver.vehiclePlate].filter(Boolean).join(' · ') : (['DELIVERED', 'CANCELLED'].includes(detail.status) ? 'Aucun coursier' : 'Pas encore de coursier'),
                      detail.dispatchedByName && `${detail.dispatchedAction === 'SUGGEST' ? 'Proposée' : 'Attribuée'} par ${detail.dispatchedByName}`,
                    ].filter(Boolean).join(' · ')} />
                  {(detail.receiverName || detail.receiverPhone || detail.senderName || detail.senderPhone) && (
                    <PersonCard role="Destinataire"
                      name={firstNonEmpty(detail.receiverName, detail.receiverPhone)}
                      phone={detail.receiverPhone}
                      extra={detail.senderName || detail.senderPhone ? `Expéditeur : ${firstNonEmpty(detail.senderName, detail.senderPhone)}` : null} />
                  )}
                </FicheSection>

                <FicheSection title={detail.status === 'CANCELLED' ? 'Montants prévus' : 'Montants'}>
                  <Row label="Part coursier" value={`${(detail.price ?? 0).toLocaleString('fr-FR')} F`} />
                  <Row label="Frais DEM"     value={`+ ${(detail.demFee ?? 0).toLocaleString('fr-FR')} F`} />
                  {detail.discountAmount > 0 && <Row label="Réduction" value={
                    <span>
                      − {detail.discountAmount.toLocaleString('fr-FR')} F
                      {/* Origine de la réduction (Centre des récompenses) */}
                      {detail.discountOrigin && (
                        <span style={{ display: 'block', fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                          <strong style={{ color: 'var(--text)' }}>{detail.discountOrigin.label}</strong>
                          {detail.discountOrigin.detail ? ` · ${detail.discountOrigin.detail}` : ''}
                        </span>
                      )}
                    </span>
                  } />}
                  <div style={{ borderTop: '1px dashed var(--border)', paddingTop: 6 }}>
                    <Row label="Prix client" value={<strong>{clientCharge(detail).toLocaleString('fr-FR')} F</strong>} />
                  </div>
                </FicheSection>

                {detail.status !== 'CANCELLED' && (
                  <FicheSection title="Paiement">
                    <Row label="Statut" value={detail.status === 'DELIVERED' ? <Badge status={detail.paymentStatus ?? 'PENDING'} /> : 'Après la livraison'} />
                    {(() => { const p = paymentSummary(detail); return <Row label="Mode" value={<span style={{ color: p.color, fontWeight: 600 }}>{p.label}</span>} /> })()}
                    {(() => {
                      const c = amountToCollect(detail)
                      if (!c) return null
                      return detail.paymentStatus === 'PAID'
                        ? <Row label="Encaissé" value={<span><strong>{c.total.toLocaleString('fr-FR')} F</strong> <span style={{ color: 'var(--text-muted)' }}>(produits {c.products.toLocaleString('fr-FR')} F + course {c.course.toLocaleString('fr-FR')} F)</span>{detail.paymentMethod ? ` · ${COLLECTED_LABELS[detail.paymentMethod] ?? detail.paymentMethod}` : ''}{detail.samirpayOrderRef ? <span style={{ display: 'block', fontSize: 12, color: 'var(--text-muted)' }}>Réf. {detail.samirpayOrderRef}</span> : null}</span>} />
                        : <Row label="À encaisser" value={<span><strong>{c.total.toLocaleString('fr-FR')} F</strong> <span style={{ color: 'var(--text-muted)' }}>(produits {c.products.toLocaleString('fr-FR')} F + course {c.course.toLocaleString('fr-FR')} F)</span></span>} />
                    })()}
                    {detail.paidOnlineAt && <Row label="Payée en ligne le" value={fmtDate(detail.paidOnlineAt)} />}
                    {detail.disputeNotes && <Row label="Note litige" value={<span style={{ color: 'var(--danger)' }}>{detail.disputeNotes}</span>} />}
                  </FicheSection>
                )}

                {detail.rating && (
                  <FicheSection title="Note du client">
                    <div style={{ fontSize: 16, color: '#f59e0b', letterSpacing: 2 }}>
                      {'★'.repeat(detail.rating.score)}<span style={{ color: 'var(--border)' }}>{'★'.repeat(Math.max(0, 5 - detail.rating.score))}</span>
                      <span style={{ fontSize: 13, color: 'var(--text)', letterSpacing: 0, marginLeft: 8 }}>{detail.rating.score}/5</span>
                    </div>
                    {detail.rating.comment && <div style={{ fontSize: 13, fontStyle: 'italic' }}>« {detail.rating.comment} »</div>}
                  </FicheSection>
                )}

                <InternalNotes key={detail.id} endpoint={`/admin/orders/${detail.id}/notes`} Section={FicheSection}
                  placeholder="Client rappelé, retard prévenu… (jamais vu du client ni du coursier)" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Course saisie pour un client (Resp. flottes, C3), puis dispatch */}
      {clientOrder && (
        <ClientOrderModal
          onClose={() => setClientOrder(false)}
          onCreated={() => fetch(true)}
          onDispatch={order => { setClientOrder(false); setDispatchNew(order) }}
        />
      )}
      {dispatchNew && (
        <DispatchPicker order={dispatchNew} onClose={() => setDispatchNew(null)}
          onDone={({ text }) => { setDispatchNew(null); setNotice({ ok: true, text }); fetch(true) }} />
      )}

      {/* Demandes au Super Admin (Resp. flottes) */}
      {orderRequest && detail && (
        <OrderRequestModal mode={orderRequest} order={detail} onClose={() => setOrderRequest(null)}
          onDone={text => { setOrderRequest(null); setNotice({ ok: true, text }) }} />
      )}

      {/* Proposer, attribuer ou réattribuer */}
      {driverPicker && detail && (
        <DispatchPicker order={detail} onClose={() => setDriverPicker(null)} onDone={onDispatched} />
      )}

      {/* Motif d'annulation — obligatoire, jamais de texte libre envoyé au client/coursier */}
      {cancelPicker && (
        <div style={{ ...overlay, zIndex: 120 }} onClick={() => !busy && setCancelPicker(null)}>
          <div style={{ ...modalBox, width: 460 }} onClick={e => e.stopPropagation()}>
            <h2 style={{ marginBottom: 4, fontSize: 16 }}>Annuler la course</h2>
            <p style={{ marginBottom: 16, fontSize: 12, color: 'var(--text-muted)' }}>
              Le motif choisi détermine le message envoyé au client (et au coursier si assigné) —
              jamais le mot "admin", toujours une formulation professionnelle déjà rédigée.
            </p>
            {cancelReasons === null ? (
              <div style={{ color: 'var(--text-muted)', padding: 12 }}>Chargement des motifs…</div>
            ) : (
              <>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Motif *</label>
                <select value={cancelPicker.code} onChange={e => setCancelPicker(p => ({ ...p, code: e.target.value }))} style={{ ...glassInput, width: '100%', marginBottom: 14 }}>
                  <option value="">— Sélectionner un motif —</option>
                  {cancelReasons.map(r => <option key={r.code} value={r.code}>{r.label}</option>)}
                </select>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Note interne (optionnelle — jamais montrée au client/coursier)</label>
                <textarea value={cancelPicker.note} onChange={e => setCancelPicker(p => ({ ...p, note: e.target.value }))} rows={3}
                  style={{ ...glassInput, width: '100%', resize: 'vertical', fontFamily: 'inherit' }} placeholder="Contexte pour l'équipe support/audit…" />
              </>
            )}
            {cancelPicker.error && <div style={{ fontSize: 12.5, color: '#dc2626', marginTop: 10 }}>{cancelPicker.error}</div>}
            <div style={{ marginTop: 20, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button onClick={() => setCancelPicker(null)} disabled={busy} style={btnOutline}>Retour</button>
              <button onClick={confirmCancelOrder} disabled={busy || !cancelPicker.code}
                style={{ ...btnOutline, color: '#fff', borderColor: '#dc2626', background: cancelPicker.code ? '#dc2626' : 'rgba(220,38,38,0.4)' }}>
                {busy ? 'Annulation…' : 'Confirmer l’annulation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// Encaissé PAR LE COURSIER (jamais un paiement en ligne DEM, qui se confirme seul)
// Livraison impossible (coursier, 04/12) puis colis rendu à la boutique :
// stopFailedAt / stopFailedReason (« CODE — note ») / returnedAt / returnFee
// / customerCallCount / deliveryFailedCharge. Absents = courses anciennes ou
// serveur sans la PR #97 : rien ne s'affiche.
const DELIVERY_FAIL_LABELS = {
  CUSTOMER_ABSENT:   'Destinataire absent',
  UNREACHABLE:       'Destinataire injoignable',
  REFUSED:           'Colis refusé',
  ADDRESS_NOT_FOUND: 'Adresse introuvable',
  OTHER:             'Autre problème',
}
function deliveryFailure(o) {
  if (!o?.stopFailedAt || o.batchOrderId) return null
  const raw = String(o.stopFailedReason ?? '')
  const [code, ...rest] = raw.split(' — ')
  return {
    returned: o.status === 'CANCELLED' && o.cancelReason === 'DELIVERY_RETURNED',
    reason: DELIVERY_FAIL_LABELS[code] ?? (code || 'Non précisé'),
    note: rest.join(' — ') || null,
    calls: Number(o.customerCallCount) || 0,
    charge: Number(o.deliveryFailedCharge) || 0,
    returnFee: Number(o.returnFee) || 0,
    declaredAt: o.stopFailedAt,
    returnedAt: o.returnedAt ?? null,
  }
}

// Produits à encaisser à la livraison (paiement intégré : lien de commande,
// API cash_on_delivery) : articles + course, tant que rien n'est payé.
function amountToCollect(o) {
  if (o?.proPaymentMode !== 'SPLIT_IN_APP' || !Array.isArray(o.items) || o.items.length === 0) return null
  const products = Math.round(o.items.reduce((s, it) => s + (Number(it.price) || 0) * (Number(it.quantity) || 1), 0))
  if (!(products > 0)) return null
  const course = clientCharge(o)
  return { products, course, total: products + course }
}

const COLLECT_METHODS = [['CASH', 'Espèces'], ['WAVE', 'Wave (au coursier)'], ['ORANGE_MONEY', 'Orange Money (au coursier)']]
const COLLECTED_LABELS = { CASH: 'Espèces (au coursier)', WAVE: 'Wave (au coursier)', ORANGE_MONEY: 'Orange Money (au coursier)' }

// Qui a payé la livraison, et comment — même lecture que le serveur :
// paidOnlineAt = argent reçu par DEM (SamirPay), WALLET = wallet client,
// sinon encaissé par le coursier (mode choisi par lui ou par l'admin).
function paymentSummary(o) {
  const ok = '#15803d', warn = '#b45309', muted = 'var(--text-muted)'
  if (o.paidOnlineAt) return { label: 'Payée en ligne via DEM — rien à encaisser', color: ok }
  if (o.paymentMethod === 'WALLET') return { label: 'Wallet DEM du client — rien à encaisser', color: ok }
  if (o.paymentMode === 'merchant') {
    return o.paymentStatus === 'PAID'
      ? { label: 'Réglée par le commerçant', color: ok }
      : { label: 'À régler par le commerçant — rien à encaisser au destinataire', color: muted }
  }
  if (o.paymentStatus === 'PAID') {
    return COLLECTED_LABELS[o.paymentMethod]
      ? { label: COLLECTED_LABELS[o.paymentMethod], color: ok }
      : { label: 'Non précisé (marquée payée sans mode)', color: warn }
  }
  if (o.paymentStatus === 'DISPUTED') return { label: 'En litige', color: '#dc2626' }
  if (o.proPaymentMode === 'SPLIT_IN_APP') return { label: 'À payer en ligne (articles + livraison) — pas d’espèces', color: warn }
  return { label: `${clientCharge(o).toLocaleString('fr-FR')} F à encaisser par le coursier`, color: warn }
}
const CANCELLED_BY_LABELS = { CLIENT: 'le client', DRIVER: 'le coursier', ADMIN: 'l’équipe DEM', SYSTEM: 'automatiquement' }

// Étapes de la course avec leur heure et la durée de chaque étape (données
// déjà renvoyées par le serveur) ; pour une annulation : motif, auteur, note.
function Timeline({ order }) {
  const end = order.status === 'CANCELLED'
    ? { label: 'Annulée', at: order.cancelledAt, color: '#dc2626' }
    : { label: 'Livrée', at: order.deliveredAt, color: '#16a34a' }
  const steps = [
    order.scheduledAt && { label: 'Programmée pour', at: order.scheduledAt, noDuration: true },
    { label: 'Créée', at: order.createdAt },
    { label: 'Acceptée par un coursier', at: order.acceptedAt },
    { label: 'Colis récupéré', at: order.pickedUpAt },
    end,
  ].filter(Boolean)
  let prev = null
  const rows = steps.map(s => {
    const gap = s.at && prev && !s.noDuration ? Math.max(0, Math.round((new Date(s.at) - new Date(prev)) / 60000)) : null
    if (s.at && !s.noDuration) prev = s.at
    return { ...s, gap }
  })
  const total = end.at && order.createdAt ? Math.max(0, Math.round((new Date(end.at) - new Date(order.createdAt)) / 60000)) : null
  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {rows.map(s => (
          <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
            <span style={{ width: 9, height: 9, borderRadius: 5, flexShrink: 0, background: s.at ? (s.color ?? 'var(--primary)') : 'transparent', border: `2px solid ${s.at ? (s.color ?? 'var(--primary)') : 'var(--border)'}` }} />
            <span style={{ flex: 1, color: s.at ? 'var(--text)' : 'var(--text-muted)' }}>{s.label}</span>
            {s.gap != null && <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>+{formatDuration(s.gap)}</span>}
            <span style={{ color: 'var(--text-muted)', fontSize: 12, minWidth: 92, textAlign: 'right' }}>{fmtTime(s.at) ?? '—'}</span>
          </div>
        ))}
      </div>
      {total != null && (
        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
          {order.status === 'CANCELLED' ? 'Annulée après' : 'Durée totale :'} <strong style={{ color: 'var(--text)' }}>{formatDuration(total)}</strong>
        </div>
      )}
      {order.status === 'CANCELLED' && (
        <div style={{ marginTop: 4, padding: '8px 10px', borderRadius: 8, background: 'rgba(220,38,38,0.06)', fontSize: 12.5 }}>
          <div><strong>{cancelReasonLabel(order.cancelReason)}</strong>{order.cancelledBy ? ` · annulée par ${CANCELLED_BY_LABELS[order.cancelledBy] ?? order.cancelledBy}` : ''}{order.cancelledByName ? ` (${order.cancelledByName})` : ''}</div>
          {order.cancelNote && <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>« {order.cancelNote} »</div>}
        </div>
      )}
    </>
  )
}

// Adresse + lien vers la carte (les coordonnées GPS sont toujours connues)
function Place({ label, address, lat, lng }) {
  const hasGps = lat != null && lng != null
  return (
    <Row label={label} value={
      <span>
        {address || '—'}
        {hasGps && (
          <a href={`https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noreferrer"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 3, marginLeft: 8, fontSize: 12, color: 'var(--primary)', fontWeight: 600, textDecoration: 'none' }}>
            <MapPin size={12} /> Carte
          </a>
        )}
      </span>
    } />
  )
}

// Une personne de la course : nom, téléphone, appel et WhatsApp en un clic
function PersonCard({ role, name, phone, extra }) {
  const digits = (phone ?? '').replace(/[^\d]/g, '')
  const hasPhone = digits.length >= 7
  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '8px 12px' }}>
      <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.4 }}>{role}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
        <span style={{ fontSize: 13.5, fontWeight: 600, flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{name}</span>
        {hasPhone && (
          <>
            <a href={`tel:${phone}`} title={`Appeler ${phone}`} style={iconLink}><Phone size={13} /></a>
            <a href={`https://wa.me/${digits}`} target="_blank" rel="noreferrer" title="WhatsApp" style={iconLink}><MessageCircle size={13} /></a>
          </>
        )}
      </div>
      {hasPhone && <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{phone}</div>}
      {extra && <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 1 }}>{extra}</div>}
    </div>
  )
}

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false)
  return (
    <button title="Copier l’identifiant complet" onClick={() => {
      navigator.clipboard?.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) }).catch(() => {})
    }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: copied ? '#16a34a' : 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 11 }}>
      {copied ? <><Check size={13} /> copié</> : <Copy size={13} />}
    </button>
  )
}

// Mission « On récupère pour vous » (dem-backend orders/mission.js)
const MISSION_LABELS = { FOOD: 'Repas', GIFT: 'Fleurs ou cadeau', DOCUMENTS: 'Documents', OTHER: 'Autre chose', ROUND_TRIP: 'Aller-retour' }
const STOP_ACTIONS = { HANDOVER: 'remettre', SIGN: 'faire signer', COLLECT: 'récupérer', WAIT: 'attendre' }
const MISSION_SIZES = { SMALL: 'Petit', MEDIUM: 'Moyen', LARGE: 'Grand' }
const MISSION_ISSUES = { NOT_READY: 'pas encore prête', NOT_FOUND: 'introuvable à ce nom', PAYMENT_ASKED: 'on demande au coursier de payer', STOP_ABSENT: 'personne à l’étape', STOP_REFUSED: 'refus de signer ou de recevoir' }

function FicheSection({ title, children }) {
  return (
    <div style={{ borderTop: '1px solid var(--border)', padding: '12px 0 8px' }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: 0.5, textTransform: 'uppercase', marginBottom: 8 }}>{title}<InfoTip k={title} size={12} /></div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>{children}</div>
    </div>
  )
}

function Row({ label, value }) {
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13 }}>
      <span style={{ color: 'var(--text-muted)', minWidth: 110 }}>{label}</span>
      <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{value}</span>
    </div>
  )
}

const card       = { ...glass, padding: '12px 16px' }
const tableStyle = { width: '100%', minWidth: 900, borderCollapse: 'collapse' }
const thStyle    = { textAlign: 'left', padding: '8px 10px', color: 'var(--text-muted)', fontSize: 12, fontWeight: 600, borderBottom: '1px solid rgba(0,119,182,0.12)' }
const tdStyle    = { padding: '9px 10px', verticalAlign: 'middle', fontSize: 13 }
const ellipsis   = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }
const btnOutline = { display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(0,119,182,0.25)', background: 'rgba(255,255,255,0.5)', color: 'var(--text-muted)', fontSize: 13, cursor: 'pointer' }
const overlay    = { position: 'fixed', inset: 0, background: 'rgba(0,40,80,0.45)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }
const modalBox   = { ...glass, background: 'rgba(255,255,255,0.97)', padding: '22px 26px', width: 920, maxWidth: '94vw', maxHeight: '92vh', overflowY: 'auto' }
const typeTag    = { display: 'inline-block', marginLeft: 6, fontSize: 10.5, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: 'rgba(0,180,216,.12)', color: '#0077b6' }
const pill       = { fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 20, background: 'rgba(2,132,199,0.12)', color: '#0369a1' }
const iconLink   = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 26, height: 26, borderRadius: 13, border: '1px solid var(--border)', color: 'var(--primary)', background: 'rgba(255,255,255,0.7)' }
