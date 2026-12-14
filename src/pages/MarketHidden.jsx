import { useState, useEffect, useCallback } from 'react'
import api from '../lib/api'
import { glass, glassInput, pageWrap, pageScroll } from '../lib/glassStyles'
import { useResponsive } from '../lib/useResponsive'

// Admin › DEM Market › Masqués (Super, Commercial, Service client ; maquette
// validée 13/12). Retire une boutique ou un produit de dem.sn/market, avec un
// motif. Le Pro n'est pas prévenu ; sa boutique /commander reste active.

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
const SECTOR_LABEL = { restauration: 'Restauration', commerce: 'Commerce', services: 'Services', artisanat: 'Artisanat', autre: 'Autre' }
const FILTERS = [{ key: '', label: 'Tout' }, { key: 'shop', label: 'Boutiques' }, { key: 'product', label: 'Produits' }]

const GRADIENT = 'linear-gradient(135deg,#00B4D8,#0077B6)'
const fcfa = n => `${Number(n ?? 0).toLocaleString('fr-FR')} F`
const when = d => {
  const x = new Date(d)
  return `${x.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} à ${x.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
}
const lab = { fontSize: 10, color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '.5px', textTransform: 'uppercase' }
const hint = { fontSize: 11, color: 'var(--text-muted)' }
const input = { ...glassInput, background: 'rgba(255,255,255,.7)', fontSize: 13, fontFamily: 'inherit' }
const btn = { padding: '9px 16px', borderRadius: 'var(--radius-sm)', fontSize: 13, fontWeight: 700, border: 'none', display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }
const typeTag = { display: 'inline-block', padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700, background: 'rgba(0,180,216,.12)', color: '#0077b6' }
const th = { ...lab, textAlign: 'left', padding: '10px 12px', borderBottom: '1px solid rgba(0,119,182,.10)' }
const td = { padding: '10px 12px', fontSize: 12.5, borderBottom: '1px solid rgba(0,119,182,.08)', verticalAlign: 'middle' }

const shopSub = s => [s.area, s.sector ? SECTOR_LABEL[s.sector] ?? s.sector : null, `${s.products} produit${s.products > 1 ? 's' : ''}`].filter(Boolean).join(' · ')
const productSub = p => `${p.shop.name} · ${fcfa(p.price)}`

function Avatar({ name, size = 32 }) {
  return <span style={{ width: size, height: size, borderRadius: 99, background: '#CAF0F8', color: '#0077b6', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none', fontSize: 13 }}>{name.charAt(0).toUpperCase()}</span>
}
function Thumb({ src, size = 32 }) {
  const [broken, setBroken] = useState(false)
  const box = { width: size, height: size, borderRadius: 8, flex: 'none', background: GRADIENT, objectFit: 'cover', display: 'block' }
  if (!src || broken) return <span style={box} />
  return <img src={src} alt="" onError={() => setBroken(true)} style={box} />
}

export default function MarketHidden({ header }) {
  const { isMobile } = useResponsive()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [results, setResults] = useState(null) // { q, shops, products }
  const [pending, setPending] = useState(null) // { type, id, name }
  const [filter, setFilter] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    try {
      const r = await api.get('/admin/market/hidden')
      setData(r.data)
      setError('')
    } catch (e) {
      setError(e?.response?.data?.message ?? 'Impossible de charger les éléments masqués.')
    } finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])

  const runSearch = useCallback(async term => {
    try {
      const r = await api.get('/admin/market/search', { params: { q: term } })
      setResults({ q: term, ...r.data })
    } catch { setResults({ q: term, shops: [], products: [] }) }
  }, [])

  // Recherche 300 ms après la dernière frappe
  const term = q.trim()
  useEffect(() => {
    if (term.length < 2) return undefined
    const t = setTimeout(() => runSearch(term), 300)
    return () => clearTimeout(t)
  }, [term, runSearch])
  const shownResults = term.length >= 2 && results?.q === term ? results : null

  async function hide(reason, note) {
    setError('')
    try {
      const r = await api.post('/admin/market/hide', { type: pending.type, id: pending.id, reason, note })
      setNotice(r.data?.message ?? '')
      setPending(null)
      await Promise.all([load(), runSearch(term)])
    } catch (e) { setError(e?.response?.data?.message ?? 'Impossible de masquer.') }
  }
  async function unhide(type, id) {
    setError('')
    try {
      const r = await api.post('/admin/market/unhide', { type, id })
      setNotice(r.data?.message ?? '')
      await load()
      if (term.length >= 2) await runSearch(term)
    } catch (e) { setError(e?.response?.data?.message ?? 'Impossible de réafficher.') }
  }

  const rows = [
    ...(data?.shops ?? []).map(s => ({ ...s, type: 'shop' })),
    ...(data?.products ?? []).map(p => ({ ...p, type: 'product' })),
  ].filter(r => !filter || r.type === filter).sort((a, b) => new Date(b.hiddenAt) - new Date(a.hiddenAt))

  const resultRow = (type, item) => {
    const isPending = pending?.type === type && pending.id === item.id
    return (
      <div key={`${type}-${item.id}`}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 10, background: isPending ? 'rgba(0,180,216,.07)' : undefined }}>
          {type === 'shop' ? <Avatar name={item.name} size={34} /> : <Thumb src={item.image} size={34} />}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 700 }}>{item.name} <span style={{ ...typeTag, marginLeft: 4 }}>{type === 'shop' ? 'Boutique' : 'Produit'}</span></div>
            <div style={hint}>{type === 'shop' ? shopSub(item) : productSub(item)}</div>
          </div>
          {item.hidden ? (
            <span style={{ ...hint, fontWeight: 700, color: '#b45309' }}>Déjà masqué</span>
          ) : (
            <button type="button" onClick={() => setPending({ type, id: item.id, name: item.name })} style={{ ...btn, padding: '6px 12px', background: '#fff', color: '#b45309', border: '1px solid #F3DDBD' }}>
              {type === 'shop' ? 'Masquer la boutique' : 'Masquer'}
            </button>
          )}
        </div>
        {isPending && <HideConfirm key={`${type}-${item.id}`} target={pending} onCancel={() => setPending(null)} onConfirm={hide} />}
      </div>
    )
  }

  return (
    <div style={pageWrap}>
      {header(null)}
      <div style={pageScroll}>
        {error && <div style={{ ...glass, padding: '12px 16px', color: 'var(--danger)', fontSize: 13, marginBottom: 16 }}>{error}</div>}
        {notice && !error && <div style={{ ...glass, padding: '10px 16px', color: '#15803d', fontSize: 13, fontWeight: 600, marginBottom: 16 }}>{notice}</div>}

        <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
          <Stat label="Boutiques masquées" value={data?.shops.length ?? '—'} color="#b45309" />
          <Stat label="Produits masqués" value={data?.products.length ?? '—'} color="#b45309" />
          <Stat label="Visibles sur le Market" value={data ? `${data.visible.shops} boutique${data.visible.shops > 1 ? 's' : ''} · ${data.visible.products} produit${data.visible.products > 1 ? 's' : ''}` : '—'} />
        </div>

        <div style={{ display: 'flex', gap: 20, alignItems: 'flex-start', flexWrap: isMobile ? 'wrap' : 'nowrap' }}>
          <section style={{ width: isMobile ? '100%' : 520, flex: 'none' }}>
            <div style={{ ...glass, padding: 16 }}>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>Masquer une boutique ou un produit</div>
              <div style={{ ...hint, marginBottom: 10 }}>Il disparaît de dem.sn/market tout de suite (accueil, recherche, Autour de moi, pubs).</div>
              <input value={q} onChange={e => setQ(e.target.value)} placeholder="Chercher une boutique ou un produit…" style={{ ...input, borderColor: term ? '#00b4d8' : undefined }} />
              {shownResults && (
                <div style={{ ...glass, padding: 6, marginTop: 6, background: 'rgba(255,255,255,.92)' }}>
                  {shownResults.shops.map(s => resultRow('shop', s))}
                  {shownResults.products.map(p => resultRow('product', p))}
                  {!shownResults.shops.length && !shownResults.products.length && (
                    <div style={{ ...hint, padding: '10px 12px' }}>Aucune boutique ni produit pour « {term} ».</div>
                  )}
                </div>
              )}
            </div>
            <div style={{ ...hint, marginTop: 10, padding: '0 4px' }}>Le Pro n’est pas prévenu. Sa boutique et son lien /commander continuent de marcher : seul le Market le cache.</div>
          </section>

          <section style={{ flex: 1, minWidth: 0, width: isMobile ? '100%' : undefined }}>
            <div style={{ display: 'flex', gap: 4, background: 'rgba(255,255,255,.55)', borderRadius: 10, padding: 4, width: 320, maxWidth: '100%', marginBottom: 10 }}>
              {FILTERS.map(o => (
                <button key={o.key} type="button" aria-pressed={filter === o.key} onClick={() => setFilter(o.key)} style={{ flex: 1, padding: '7px 6px', borderRadius: 7, border: 'none', cursor: 'pointer', fontSize: 12, background: filter === o.key ? 'var(--primary)' : 'transparent', color: filter === o.key ? '#fff' : 'var(--text-muted)', fontWeight: filter === o.key ? 700 : 600 }}>{o.label}</button>
              ))}
            </div>
            <div style={{ ...glass, overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 640 }}>
                <thead><tr><th style={th}>Masqué</th><th style={th}>Type</th><th style={th}>Motif</th><th style={th}>Par</th><th style={th} /></tr></thead>
                <tbody>
                  {loading && <tr><td style={{ ...td, color: 'var(--text-muted)' }} colSpan={5}>Chargement…</td></tr>}
                  {!loading && !rows.length && <tr><td style={{ ...td, color: 'var(--text-muted)', textAlign: 'center', padding: 28 }} colSpan={5}>Rien n’est masqué{filter ? ' pour ce filtre' : ''}.</td></tr>}
                  {rows.map(r => (
                    <tr key={`${r.type}-${r.id}`}>
                      <td style={td}>
                        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                          {r.type === 'shop' ? <Avatar name={r.name} /> : <Thumb src={r.image} />}
                          <div><b>{r.name}</b><div style={hint}>{r.type === 'shop' ? shopSub(r) : productSub(r)}</div></div>
                        </div>
                      </td>
                      <td style={td}><span style={typeTag}>{r.type === 'shop' ? 'Boutique' : 'Produit'}</span></td>
                      <td style={td}><b style={{ fontSize: 12 }}>{REASONS[r.reason] ?? r.reason}</b>{r.note && <div style={hint}>{r.note}</div>}</td>
                      <td style={td}>{r.by ? `${r.by.name} (${r.by.role})` : '—'}<div style={hint}>{when(r.hiddenAt)}</div></td>
                      <td style={{ ...td, textAlign: 'right' }}>
                        <button type="button" onClick={() => unhide(r.type, r.id)} style={{ ...btn, padding: '6px 12px', background: 'rgba(255,255,255,.8)', color: '#0077b6', border: '1px solid rgba(0,119,182,.15)' }}>Réafficher</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value, color }) {
  return (
    <div style={{ ...glass, padding: '14px 16px', flex: '1 1 200px' }}>
      <div style={lab}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 800, color: color ?? 'var(--text)' }}>{value}</div>
    </div>
  )
}

function HideConfirm({ target, onCancel, onConfirm }) {
  const reasons = target.type === 'shop' ? SHOP_REASONS : PRODUCT_REASONS
  const [reason, setReason] = useState(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  async function confirm() {
    setBusy(true)
    await onConfirm(reason, note.trim())
    setBusy(false)
  }
  return (
    <div style={{ margin: '6px 10px 8px', padding: '12px 14px', borderRadius: 12, background: '#FFF4E5', border: '1px solid #F3DDBD' }}>
      <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Masquer « {target.name} » du Market ?</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
        {reasons.map(k => {
          const on = reason === k
          return (
            <button key={k} type="button" aria-pressed={on} onClick={() => setReason(k)} style={{ display: 'inline-flex', padding: '6px 11px', borderRadius: 99, fontSize: 12, fontWeight: on ? 700 : 600, cursor: 'pointer', fontFamily: 'inherit', border: `1px solid ${on ? '#00b4d8' : 'rgba(0,119,182,.18)'}`, background: on ? '#00b4d8' : 'rgba(255,255,255,.7)', color: on ? '#fff' : 'var(--text)' }}>
              {REASONS[k]}
            </button>
          )
        })}
      </div>
      <input style={input} value={note} maxLength={200} onChange={e => setNote(e.target.value)} placeholder="Note pour l’équipe (facultatif)" />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
        <span style={hint}>{target.type === 'shop' ? 'La boutique reste active sur son lien /commander.' : 'Le produit reste dans la boutique du Pro (lien /commander).'}</span>
        <span style={{ display: 'flex', gap: 6 }}>
          <button type="button" onClick={onCancel} disabled={busy} style={{ ...btn, padding: '6px 12px', background: 'rgba(255,255,255,.8)', color: 'var(--text-muted)' }}>Retour</button>
          <button type="button" onClick={confirm} disabled={!reason || busy} title={reason ? undefined : 'Choisissez un motif'} style={{ ...btn, padding: '6px 12px', background: '#B45309', color: '#fff', opacity: !reason || busy ? 0.6 : 1, cursor: !reason ? 'not-allowed' : busy ? 'wait' : 'pointer' }}>
            {busy ? 'En cours…' : 'Masquer'}
          </button>
        </span>
      </div>
    </div>
  )
}
