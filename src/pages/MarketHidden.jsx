import { useState, useEffect, useCallback, useRef } from 'react'
import { History, Flag, Search, X, ChevronLeft, ChevronRight } from 'lucide-react'
import api from '../lib/api'
import { glass, glassInput, pageWrap, pageScroll } from '../lib/glassStyles'
import { useResponsive } from '../lib/useResponsive'

// Admin › DEM Market › Masqués (Super, Commercial, Service client ; refonte
// du 15/12). Toutes les boutiques et tous les produits listés d'office, la
// recherche réduit la liste. Masquer un ou plusieurs éléments avec motif,
// durée (retour automatique) et message au Pro (prévenu par notification) ;
// historique de chaque élément ; signalements des visiteurs du Market.
// « Produit interdit » : le produit n'est plus vendu nulle part.
// Serveur : market/market.moderation.js.

const REASONS = {
  INAPPROPRIATE: 'Photo ou texte inapproprié',
  FORBIDDEN: 'Produit interdit',
  COMPLAINT: 'Plainte client',
  MISLEADING_PRICE: 'Prix trompeur',
  DISPUTE: 'Boutique en litige',
  OTHER: 'Autre',
}
const SHOP_REASONS = ['INAPPROPRIATE', 'COMPLAINT', 'DISPUTE', 'MISLEADING_PRICE', 'OTHER']
const PRODUCT_REASONS = ['INAPPROPRIATE', 'FORBIDDEN', 'COMPLAINT', 'MISLEADING_PRICE', 'OTHER']
const DURATIONS = [[1, '1 jour'], [3, '3 jours'], [7, '7 jours'], [30, '30 jours'], [null, 'Sans limite']]
const STATUS = [{ key: '', label: 'Tout' }, { key: 'visible', label: 'Visibles' }, { key: 'hidden', label: 'Masqués' }]
const SECTOR_LABEL = { restauration: 'Restauration', commerce: 'Commerce', services: 'Services', artisanat: 'Artisanat', autre: 'Autre' }

const GRADIENT = 'linear-gradient(135deg,#00B4D8,#0077B6)'
const AMBER = '#B45309'
const fcfa = n => `${Number(n ?? 0).toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ')} F`
const num = n => Number(n ?? 0).toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ')
const when = d => {
  const x = new Date(d)
  return `${x.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} à ${x.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
}
const day = d => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })
const plural = (n, one, many) => `${num(n)} ${n > 1 ? many : one}`
const lab = { fontSize: 10, color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '.5px', textTransform: 'uppercase' }
const hint = { fontSize: 11.5, color: 'var(--text-muted)' }
const input = { ...glassInput, background: 'rgba(255,255,255,.8)', fontSize: 13, fontFamily: 'inherit' }
const btn = { padding: '8px 14px', borderRadius: 'var(--radius-sm)', fontSize: 12.5, fontWeight: 700, border: 'none', display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }
const ghost = { ...btn, background: 'rgba(255,255,255,.85)', color: '#0077b6', border: '1px solid rgba(0,119,182,.15)' }
const amberBtn = { ...btn, background: '#fff', color: AMBER, border: '1px solid #F3DDBD' }
const th = { ...lab, textAlign: 'left', padding: '10px 12px', borderBottom: '1px solid rgba(0,119,182,.10)', whiteSpace: 'nowrap' }
const td = { padding: '10px 12px', fontSize: 12.5, borderBottom: '1px solid rgba(0,119,182,.08)', verticalAlign: 'middle' }
const pill = (bg, color) => ({ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 9px', borderRadius: 99, background: bg, color, fontSize: 11.5, fontWeight: 700, whiteSpace: 'nowrap' })

const shopSub = s => [s.area, s.sector ? SECTOR_LABEL[s.sector] ?? s.sector : null, plural(s.products, 'produit', 'produits')].filter(Boolean).join(' · ')

function Avatar({ name, size = 34 }) {
  return <span style={{ width: size, height: size, borderRadius: 99, background: '#CAF0F8', color: '#0077b6', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none', fontSize: 13 }}>{(name || '?').charAt(0).toUpperCase()}</span>
}
function Thumb({ src, size = 34 }) {
  const [broken, setBroken] = useState(false)
  const box = { width: size, height: size, borderRadius: 9, flex: 'none', background: GRADIENT, objectFit: 'cover', display: 'block' }
  if (!src || broken) return <span style={box} />
  return <img src={src} alt="" loading="lazy" onError={() => setBroken(true)} style={box} />
}

function StateCell({ item, type }) {
  const h = item.hidden
  if (h) {
    return (
      <div>
        <span style={pill('#FFF4E5', AMBER)}>Masqué · {REASONS[h.reason] ?? h.reason}</span>
        <div style={{ ...hint, marginTop: 3 }}>
          {h.until ? `Retour le ${day(h.until)}` : 'Sans limite'}{h.by ? ` · ${h.by.name}` : ''}
        </div>
      </div>
    )
  }
  if (type === 'shop' && !item.onMarket) return <span style={pill('#EEF3F8', '#5A6480')} title="Offre sans vente en ligne ou aucun produit en stock">Pas sur le Market</span>
  if (type === 'product' && item.shop?.hidden) return <span style={pill('#EEF3F8', '#5A6480')}>Boutique masquée</span>
  if (type === 'product' && !item.inStock) return <span style={pill('#EEF3F8', '#5A6480')}>Épuisé</span>
  return <span style={pill('#dcfce7', '#166534')}>Visible</span>
}

export default function MarketHidden({ header }) {
  const { isMobile } = useResponsive()
  const [view, setView] = useState('shop') // shop | product | reports
  const [sum, setSum] = useState(null)
  const [list, setList] = useState(null) // { items, total, page, pageSize }
  const [reports, setReports] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  const [status, setStatus] = useState('')
  const [reason, setReason] = useState('')
  const [shop, setShop] = useState(null) // { id, name } : produits d'une boutique
  const [page, setPage] = useState(1)
  const [picked, setPicked] = useState(() => new Set())
  const [dialog, setDialog] = useState(null) // { type, items:[{id,name}] }
  const [historyOf, setHistoryOf] = useState(null) // { type, id, name }
  const seq = useRef(0)

  // Recherche 300 ms après la dernière frappe
  useEffect(() => {
    const t = setTimeout(() => { setTerm(q.trim()); setPage(1) }, 300)
    return () => clearTimeout(t)
  }, [q])

  const loadSummary = useCallback(async () => {
    try { setSum((await api.get('/admin/market/hidden')).data) } catch { /* bandeau facultatif */ }
  }, [])

  const loadList = useCallback(async () => {
    const mine = ++seq.current
    setLoading(true)
    try {
      if (view === 'reports') {
        const r = await api.get('/admin/market/reports')
        if (mine === seq.current) setReports(r.data.reports ?? [])
      } else {
        const r = await api.get('/admin/market/catalog', { params: { type: view, q: term || undefined, status: status || undefined, reason: reason || undefined, shopId: view === 'product' ? shop?.id : undefined, page } })
        if (mine === seq.current) setList(r.data)
      }
      if (mine === seq.current) setError('')
    } catch (e) {
      if (mine === seq.current) setError(e?.response?.data?.message ?? 'Impossible de charger la liste.')
    } finally { if (mine === seq.current) setLoading(false) }
  }, [view, term, status, reason, shop, page])

  useEffect(() => { loadSummary() }, [loadSummary])
  useEffect(() => { loadList() }, [loadList])
  useEffect(() => { setPicked(new Set()) }, [view, term, status, reason, shop, page])

  const refresh = () => Promise.all([loadSummary(), loadList()])
  const switchView = v => { setView(v); setPage(1); setReason(''); setStatus(''); if (v !== 'product') setShop(null) }
  const openShopProducts = s => { setShop({ id: s.id, name: s.name }); setView('product'); setPage(1); setQ(''); setTerm(''); setStatus(''); setReason('') }

  async function unhide(type, items) {
    setError(''); setNotice('')
    try {
      const body = items.length === 1 ? { type, id: items[0].id } : { type, ids: items.map(i => i.id) }
      const r = await api.post('/admin/market/unhide', body)
      setNotice(r.data?.message ?? '')
      await refresh()
    } catch (e) { setError(e?.response?.data?.message ?? 'Impossible de réafficher.') }
  }
  async function dismiss(r) {
    setError(''); setNotice('')
    try {
      await api.post('/admin/market/reports/dismiss', { type: r.type, id: r.id })
      setNotice(`Signalements de « ${r.name} » ignorés.`)
      await refresh()
    } catch (e) { setError(e?.response?.data?.message ?? 'Impossible d’ignorer.') }
  }

  const items = list?.items ?? []
  const type = view === 'shop' ? 'shop' : 'product'
  const pickedItems = items.filter(i => picked.has(i.id))
  const allPicked = items.length > 0 && items.every(i => picked.has(i.id))
  const toggle = id => setPicked(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const from = list ? (list.page - 1) * list.pageSize + 1 : 0
  const to = list ? Math.min(list.total, list.page * list.pageSize) : 0
  const lastPage = list ? Math.max(1, Math.ceil(list.total / list.pageSize)) : 1

  const tabs = [
    { key: 'shop', label: 'Boutiques', count: sum ? `${num(sum.shops)}${sum.hiddenShops ? ` · ${num(sum.hiddenShops)} masquée${sum.hiddenShops > 1 ? 's' : ''}` : ''}` : null },
    { key: 'product', label: 'Produits', count: sum ? `${num(sum.products)}${sum.hiddenProducts ? ` · ${num(sum.hiddenProducts)} masqué${sum.hiddenProducts > 1 ? 's' : ''}` : ''}` : null },
    { key: 'reports', label: 'Signalements', count: sum?.reportsOpen ? num(sum.reportsOpen) : null, alert: !!sum?.reportsOpen },
  ]

  return (
    <div style={pageWrap}>
      {header(null)}
      <div style={pageScroll}>
        {error && <div style={{ ...glass, padding: '12px 16px', color: 'var(--danger)', fontSize: 13, marginBottom: 14 }}>{error}</div>}
        {notice && !error && <div role="status" style={{ ...glass, padding: '10px 16px', color: '#15803d', fontSize: 13, fontWeight: 600, marginBottom: 14 }}>{notice}</div>}

        {/* Boutiques | Produits | Signalements */}
        <div style={{ display: 'flex', gap: 4, background: 'rgba(255,255,255,.55)', borderRadius: 12, padding: 4, marginBottom: 12, flexWrap: isMobile ? 'wrap' : 'nowrap' }}>
          {tabs.map(t => {
            const on = view === t.key
            return (
              <button key={t.key} type="button" aria-pressed={on} onClick={() => switchView(t.key)}
                style={{ flex: '1 1 0', minWidth: 0, padding: '9px 12px', borderRadius: 9, border: 'none', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left', background: on ? '#fff' : 'transparent', boxShadow: on ? '0 6px 14px -8px rgba(3,4,94,.45)' : 'none', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 800, color: on ? '#03045e' : 'var(--text-muted)' }}>{t.label}</span>
                {t.count && <span style={t.alert ? pill('#FFF4E5', AMBER) : { ...hint, fontWeight: 600 }}>{t.count}</span>}
              </button>
            )
          })}
        </div>

        {view === 'reports' ? (
          <Reports reports={reports} loading={loading} isMobile={isMobile}
            onHide={r => setDialog({ type: r.type, items: [{ id: r.id, name: r.name }] })}
            onDismiss={dismiss}
            onHistory={r => setHistoryOf({ type: r.type, id: r.id, name: r.name })} />
        ) : (
          <>
            {/* Recherche et filtres */}
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
              <label style={{ position: 'relative', flex: '1 1 280px', minWidth: 0 }}>
                <Search size={15} color="#5A6480" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} aria-hidden="true" />
                <input value={q} onChange={e => setQ(e.target.value)} aria-label="Rechercher"
                  placeholder={view === 'shop' ? 'Chercher une boutique…' : shop ? `Chercher dans ${shop.name}…` : 'Chercher un produit ou une boutique…'}
                  style={{ ...input, paddingLeft: 34 }} />
              </label>
              <div style={{ display: 'flex', gap: 3, background: 'rgba(255,255,255,.6)', borderRadius: 9, padding: 3 }}>
                {STATUS.map(o => (
                  <button key={o.key} type="button" aria-pressed={status === o.key} onClick={() => { setStatus(o.key); setPage(1); if (o.key !== 'hidden') setReason('') }}
                    style={{ padding: '6px 11px', borderRadius: 7, border: 'none', cursor: 'pointer', fontSize: 12, fontFamily: 'inherit', fontWeight: status === o.key ? 700 : 600, background: status === o.key ? 'var(--primary)' : 'transparent', color: status === o.key ? '#fff' : 'var(--text-muted)' }}>{o.label}</button>
                ))}
              </div>
              {status === 'hidden' && (
                <select value={reason} onChange={e => { setReason(e.target.value); setPage(1) }} aria-label="Motif" style={{ ...input, width: 'auto', padding: '7px 10px' }}>
                  <option value="">Tous les motifs</option>
                  {(type === 'shop' ? SHOP_REASONS : PRODUCT_REASONS).map(k => <option key={k} value={k}>{REASONS[k]}</option>)}
                </select>
              )}
              {shop && view === 'product' && (
                <span style={{ ...pill('#E0F7FA', '#0369a1'), padding: '6px 6px 6px 11px' }}>
                  Boutique : {shop.name}
                  <button type="button" aria-label="Toutes les boutiques" onClick={() => { setShop(null); setPage(1) }} style={{ border: 'none', background: 'rgba(3,105,161,.12)', borderRadius: 99, width: 20, height: 20, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}><X size={12} color="#0369a1" /></button>
                </span>
              )}
            </div>

            {/* Sélection : actions groupées */}
            {pickedItems.length > 0 && (
              <div style={{ ...glass, display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', marginBottom: 10, flexWrap: 'wrap', background: 'rgba(3,4,94,.92)', color: '#fff' }}>
                <strong style={{ fontSize: 13, flex: 1 }}>{plural(pickedItems.length, type === 'shop' ? 'boutique sélectionnée' : 'produit sélectionné', type === 'shop' ? 'boutiques sélectionnées' : 'produits sélectionnés')}</strong>
                {pickedItems.some(i => !i.hidden) && (
                  <button type="button" onClick={() => setDialog({ type, items: pickedItems.filter(i => !i.hidden).map(i => ({ id: i.id, name: i.name })) })} style={{ ...btn, background: '#fff', color: AMBER }}>Masquer ({pickedItems.filter(i => !i.hidden).length})</button>
                )}
                {pickedItems.some(i => i.hidden) && (
                  <button type="button" onClick={() => unhide(type, pickedItems.filter(i => i.hidden))} style={{ ...btn, background: 'rgba(255,255,255,.14)', color: '#fff' }}>Réafficher ({pickedItems.filter(i => i.hidden).length})</button>
                )}
                <button type="button" onClick={() => setPicked(new Set())} style={{ ...btn, background: 'transparent', color: '#CAF0F8' }}>Annuler</button>
              </div>
            )}

            <div style={{ ...glass, overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 760 }}>
                <thead>
                  <tr>
                    <th style={{ ...th, width: 36 }}>
                      <input type="checkbox" aria-label="Tout sélectionner sur cette page" checked={allPicked} disabled={!items.length}
                        onChange={() => setPicked(allPicked ? new Set() : new Set(items.map(i => i.id)))} />
                    </th>
                    <th style={th}>{view === 'shop' ? 'Boutique' : 'Produit'}</th>
                    {view === 'product' && <th style={th}>Prix</th>}
                    <th style={th}>Sur le Market</th>
                    <th style={th}>Signalements</th>
                    <th style={th} />
                  </tr>
                </thead>
                <tbody>
                  {loading && !items.length && <tr><td style={{ ...td, color: 'var(--text-muted)' }} colSpan={6}>Chargement…</td></tr>}
                  {!loading && !items.length && (
                    <tr><td style={{ ...td, color: 'var(--text-muted)', textAlign: 'center', padding: 28 }} colSpan={6}>
                      {term ? `Aucun résultat pour « ${term} ».` : status === 'hidden' ? 'Rien n’est masqué.' : view === 'shop' ? 'Aucune boutique.' : 'Aucun produit.'}
                    </td></tr>
                  )}
                  {items.map(it => (
                    <tr key={it.id} style={{ background: picked.has(it.id) ? 'rgba(0,180,216,.06)' : it.hidden ? 'rgba(255,244,229,.45)' : undefined, opacity: loading ? 0.6 : 1 }}>
                      <td style={td}><input type="checkbox" aria-label={`Sélectionner ${it.name}`} checked={picked.has(it.id)} onChange={() => toggle(it.id)} /></td>
                      <td style={td}>
                        <div style={{ display: 'flex', gap: 10, alignItems: 'center', minWidth: 0 }}>
                          {view === 'shop' ? <Avatar name={it.name} /> : <Thumb src={it.image} />}
                          <div style={{ minWidth: 0 }}>
                            <b style={{ fontSize: 13 }}>{it.name}</b>
                            <div style={hint}>
                              {view === 'shop' ? shopSub(it) : (
                                <button type="button" onClick={() => openShopProducts(it.shop)} style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', color: '#0077b6', fontSize: 11.5, fontWeight: 600, fontFamily: 'inherit' }}>{it.shop.name}</button>
                              )}
                            </div>
                            {it.hidden?.message && <div style={{ ...hint, color: '#0369a1' }}>Message au Pro : « {it.hidden.message} »</div>}
                            {it.hidden?.note && <div style={hint}>Note : {it.hidden.note}</div>}
                          </div>
                        </div>
                      </td>
                      {view === 'product' && <td style={{ ...td, fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{fcfa(it.price)}</td>}
                      <td style={td}><StateCell item={it} type={type} /></td>
                      <td style={td}>
                        {it.reports > 0
                          ? <button type="button" onClick={() => switchView('reports')} style={{ ...pill('#FFF4E5', AMBER), border: 'none', cursor: 'pointer', fontFamily: 'inherit' }}><Flag size={12} /> {it.reports}</button>
                          : <span style={{ color: '#9fb3c6' }}>—</span>}
                      </td>
                      <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <span style={{ display: 'inline-flex', gap: 6 }}>
                          {view === 'shop' && <button type="button" onClick={() => openShopProducts(it)} style={ghost}>Ses produits</button>}
                          <button type="button" aria-label={`Historique de ${it.name}`} title="Historique" onClick={() => setHistoryOf({ type, id: it.id, name: it.name })} style={{ ...ghost, padding: '8px 10px' }}><History size={14} /></button>
                          {it.hidden
                            ? <button type="button" onClick={() => unhide(type, [it])} style={ghost}>Réafficher</button>
                            : <button type="button" onClick={() => setDialog({ type, items: [{ id: it.id, name: it.name }] })} style={amberBtn}>Masquer</button>}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {list && list.total > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
                <span style={hint}>{num(from)}–{num(to)} sur {plural(list.total, view === 'shop' ? 'boutique' : 'produit', view === 'shop' ? 'boutiques' : 'produits')}</span>
                <span style={{ display: 'flex', gap: 6 }}>
                  <button type="button" disabled={page <= 1} onClick={() => setPage(p => p - 1)} style={{ ...ghost, opacity: page <= 1 ? 0.45 : 1 }}><ChevronLeft size={14} /> Précédent</button>
                  <button type="button" disabled={page >= lastPage} onClick={() => setPage(p => p + 1)} style={{ ...ghost, opacity: page >= lastPage ? 0.45 : 1 }}>Suivant <ChevronRight size={14} /></button>
                </span>
              </div>
            )}
          </>
        )}

        <div style={{ ...hint, marginTop: 14, padding: '0 4px' }}>
          Un élément masqué disparaît de dem.sn/market (accueil, recherche, Autour de moi, pubs, panier groupé). Le Pro est prévenu avec le motif et votre message ; la note reste interne. La boutique et son lien de commande continuent de marcher, sauf un produit interdit, qui n’est plus vendu nulle part.
        </div>
      </div>

      {dialog && (
        <HideDialog target={dialog} onClose={() => setDialog(null)}
          onDone={async msg => { setDialog(null); setNotice(msg); setPicked(new Set()); await refresh() }} />
      )}
      {historyOf && <HistoryDialog target={historyOf} onClose={() => setHistoryOf(null)} />}
    </div>
  )
}

// ── Signalements des visiteurs ───────────────────────────────────────────────
function Reports({ reports, loading, isMobile, onHide, onDismiss, onHistory }) {
  if (loading && !reports) return <div style={{ ...glass, padding: 20, ...hint }}>Chargement…</div>
  if (!reports?.length) {
    return (
      <div style={{ ...glass, padding: '28px 20px', textAlign: 'center' }}>
        <Flag size={22} color="#9fb3c6" />
        <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 6 }}>Aucun signalement en attente</div>
        <div style={hint}>Les visiteurs signalent un produit ou une boutique depuis sa fiche sur le Market.</div>
      </div>
    )
  }
  return (
    <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'minmax(0,1fr)' : 'repeat(auto-fill, minmax(340px, 1fr))', gap: 12 }}>
      {reports.map(r => (
        <article key={`${r.type}-${r.id}`} style={{ ...glass, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {r.type === 'shop' ? <Avatar name={r.name} size={40} /> : <Thumb src={r.image} size={40} />}
            <div style={{ flex: 1, minWidth: 0 }}>
              <b style={{ fontSize: 13.5 }}>{r.name}</b>
              <div style={hint}>{r.type === 'shop' ? ['Boutique', r.area].filter(Boolean).join(' · ') : `${r.shop.name} · ${fcfa(r.price)}`}</div>
            </div>
            <span style={pill('#FFF4E5', AMBER)}><Flag size={12} /> {r.count}</span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {Object.entries(r.reasons).map(([k, n]) => <span key={k} style={pill('#EEF3F8', '#33506b')}>{REASONS[k] ?? k}{n > 1 ? ` × ${n}` : ''}</span>)}
          </div>
          {r.notes.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {r.notes.map((n, i) => <div key={i} style={{ fontSize: 12, color: '#33506b', background: 'rgba(255,255,255,.6)', borderRadius: 8, padding: '6px 9px' }}>« {n} »</div>)}
            </div>
          )}
          <div style={{ ...hint }}>Dernier signalement le {when(r.lastAt)}{r.hidden ? ' · déjà masqué' : ''}</div>
          <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
            <button type="button" onClick={() => onHistory(r)} style={{ ...ghost, padding: '8px 10px' }} aria-label="Historique"><History size={14} /></button>
            <button type="button" onClick={() => onDismiss(r)} style={ghost}>Ignorer</button>
            {!r.hidden && <button type="button" onClick={() => onHide(r)} style={{ ...btn, background: AMBER, color: '#fff' }}>Masquer</button>}
          </div>
        </article>
      ))}
    </div>
  )
}

// ── Fenêtres ─────────────────────────────────────────────────────────────────
function Modal({ title, onClose, children, width = 520 }) {
  useEffect(() => {
    const k = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div role="dialog" aria-modal="true" aria-label={title} onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}
      style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(3,4,94,.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ width, maxWidth: '100%', maxHeight: '90vh', overflowY: 'auto', background: '#fff', borderRadius: 18, boxShadow: '0 30px 60px -20px rgba(3,4,94,.5)', padding: 20 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 14 }}>
          <strong style={{ flex: 1, fontSize: 15.5, fontWeight: 800, color: '#03045e' }}>{title}</strong>
          <button type="button" onClick={onClose} aria-label="Fermer" style={{ border: 'none', background: '#EEF3F8', borderRadius: 99, width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flex: 'none' }}><X size={15} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

function Choice({ on, onClick, children }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      style={{ display: 'inline-flex', padding: '7px 12px', borderRadius: 99, fontSize: 12.5, fontWeight: on ? 700 : 600, cursor: 'pointer', fontFamily: 'inherit', border: `1px solid ${on ? '#00b4d8' : 'rgba(0,119,182,.18)'}`, background: on ? '#00b4d8' : '#fff', color: on ? '#fff' : 'var(--text)' }}>
      {children}
    </button>
  )
}

function HideDialog({ target, onClose, onDone }) {
  const { type, items } = target
  const reasons = type === 'shop' ? SHOP_REASONS : PRODUCT_REASONS
  const [reason, setReason] = useState(null)
  const [days, setDays] = useState(7)
  const [message, setMessage] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [openedAt] = useState(() => Date.now())
  const forbidden = reason === 'FORBIDDEN'
  const many = items.length > 1
  const what = type === 'shop' ? (many ? `${items.length} boutiques` : `la boutique « ${items[0].name} »`) : (many ? `${items.length} produits` : `« ${items[0].name} »`)

  async function confirm() {
    if (!reason || busy) return
    setBusy(true); setErr('')
    try {
      const body = { type, reason, days: forbidden ? null : days, message: message.trim() || null, note: note.trim() || null, ...(many ? { ids: items.map(i => i.id) } : { id: items[0].id }) }
      const r = await api.post('/admin/market/hide', body)
      await onDone(r.data?.message ?? 'Retiré du Market.')
    } catch (e) {
      setErr(e?.response?.data?.message ?? 'Impossible de masquer.')
      setBusy(false)
    }
  }

  return (
    <Modal title={`Masquer ${what} du Market`} onClose={onClose}>
      {many && <div style={{ ...hint, marginBottom: 12 }}>{items.slice(0, 6).map(i => i.name).join(', ')}{items.length > 6 ? `, et ${items.length - 6} autres` : ''}</div>}

      <div style={{ ...lab, marginBottom: 6 }}>Motif</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
        {reasons.map(k => <Choice key={k} on={reason === k} onClick={() => setReason(k)}>{REASONS[k]}</Choice>)}
      </div>

      {forbidden ? (
        <div style={{ padding: '10px 12px', borderRadius: 12, background: '#FEF2F2', border: '1px solid #FECACA', color: '#991B1B', fontSize: 12.5, fontWeight: 600, marginBottom: 14 }}>
          Produit interdit : il n’est plus vendu nulle part, même par le lien de commande de la boutique, et ne revient pas tout seul.
        </div>
      ) : (
        <>
          <div style={{ ...lab, marginBottom: 6 }}>Durée</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
            {DURATIONS.map(([d, l]) => <Choice key={l} on={days === d} onClick={() => setDays(d)}>{l}</Choice>)}
          </div>
          <div style={{ ...hint, marginBottom: 14 }}>{days ? `De retour tout seul le ${day(openedAt + days * 86400000)} ; le Pro est prévenu.` : 'Reste masqué jusqu’à ce que l’équipe le réaffiche.'}</div>
        </>
      )}

      <label style={{ display: 'block', marginBottom: 12 }}>
        <span style={{ ...lab, display: 'block', marginBottom: 6 }}>Message au Pro (facultatif)</span>
        <input style={input} value={message} maxLength={200} onChange={e => setMessage(e.target.value)} placeholder="Ex. : changez la photo, elle n’est pas celle du produit" />
        <span style={hint}>Le Pro le reçoit avec le motif, par notification et dans son catalogue.</span>
      </label>
      <label style={{ display: 'block', marginBottom: 14 }}>
        <span style={{ ...lab, display: 'block', marginBottom: 6 }}>Note pour l’équipe (facultatif)</span>
        <input style={input} value={note} maxLength={200} onChange={e => setNote(e.target.value)} placeholder="Visible seulement dans l’admin" />
      </label>

      {err && <div style={{ color: 'var(--danger)', fontSize: 12.5, marginBottom: 10 }}>{err}</div>}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <button type="button" onClick={onClose} disabled={busy} style={{ ...btn, background: '#EEF3F8', color: 'var(--text-muted)' }}>Annuler</button>
        <button type="button" onClick={confirm} disabled={!reason || busy} title={reason ? undefined : 'Choisissez un motif'}
          style={{ ...btn, background: AMBER, color: '#fff', opacity: !reason || busy ? 0.55 : 1, cursor: !reason ? 'not-allowed' : busy ? 'wait' : 'pointer' }}>
          {busy ? 'En cours…' : many ? `Masquer les ${items.length}` : 'Masquer'}
        </button>
      </div>
    </Modal>
  )
}

const EVENT = {
  HIDE: ['Masqué', '#FFF4E5', AMBER],
  UNHIDE: ['Réaffiché', '#dcfce7', '#166534'],
  AUTO_UNHIDE: ['De retour tout seul', '#dcfce7', '#166534'],
  REPORT: ['Signalé par un visiteur', '#EEF3F8', '#33506b'],
}

function HistoryDialog({ target, onClose }) {
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    api.get('/admin/market/history', { params: { type: target.type, id: target.id } })
      .then(r => setData(r.data)).catch(e => setErr(e?.response?.data?.message ?? 'Historique indisponible.'))
  }, [target])
  return (
    <Modal title={`Historique · ${target.name}`} onClose={onClose} width={480}>
      {err && <div style={{ color: 'var(--danger)', fontSize: 12.5 }}>{err}</div>}
      {!data && !err && <div style={hint}>Chargement…</div>}
      {data && !data.events.length && <div style={hint}>Jamais masqué ni signalé.</div>}
      {data && data.events.length > 0 && (
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {data.events.map((e, i) => {
            const [label, bg, color] = EVENT[e.kind] ?? EVENT.REPORT
            return (
              <li key={i} style={{ display: 'flex', gap: 10 }}>
                <span style={{ flex: 'none', width: 8, height: 8, borderRadius: 99, background: color, marginTop: 6 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span style={pill(bg, color)}>{label}</span>
                    <span style={hint}>{when(e.at)}{e.by ? ` · ${e.by.name} (${e.by.role})` : ''}</span>
                  </div>
                  {e.reason && <div style={{ fontSize: 12.5, fontWeight: 700, marginTop: 3 }}>{REASONS[e.reason] ?? e.reason}{e.kind === 'REPORT' && e.status !== 'OPEN' ? ` · ${e.status === 'HIDDEN' ? 'traité (masqué)' : 'ignoré'}` : ''}</div>}
                  {e.until && <div style={hint}>Retour prévu le {day(e.until)}</div>}
                  {e.message && <div style={{ ...hint, color: '#0369a1' }}>Message au Pro : « {e.message} »</div>}
                  {e.note && <div style={hint}>{e.kind === 'REPORT' ? `« ${e.note} »` : `Note : ${e.note}`}</div>}
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </Modal>
  )
}
