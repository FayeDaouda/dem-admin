import { useState, useEffect, useCallback, useMemo } from 'react'
import { Plus, X, Pencil, Pause, Play, Trash2, Copy, CalendarClock, CircleStop, EyeOff } from 'lucide-react'
import api from '../lib/api'
import { glass, glassInput, pageWrap, pageScroll } from '../lib/glassStyles'
import { useResponsive } from '../lib/useResponsive'

// Admin › DEM Market › Publicités (étape 5 du Market, maquette validée 13/12).
// L'équipe vend l'emplacement, puis crée l'annonce ; elle s'affiche seule sur
// dem.sn/market entre ses dates. Vues et clics comptés par le serveur.
// Rien n'est affiché d'office (15/12) : un emplacement sans annonce en ligne
// est masqué sur le Market. « En ce moment sur DEM Market » montre ce que
// voient les clients, avec retrait immédiat, date de fin et annonce suivante.

const DAY = 86_400_000

const SLOT_INFO = {
  HERO:   { label: 'Grande bannière',    where: 'Carrousel en haut' },
  TILE:   { label: 'Tuile',              where: 'À côté du carrousel' },
  BANNER: { label: 'Bandeau',            where: 'Après les promos' },
  GRID:   { label: 'Produit sponsorisé', where: 'En tête de la grille' },
}
const SLOT_ORDER = ['HERO', 'TILE', 'BANNER', 'GRID']

const STATUS = {
  LIVE:      { label: '● En ligne',   bg: '#dcfce7', color: '#15803d' },
  SCHEDULED: { label: '◷ Programmée', bg: '#e0f2fe', color: '#0369a1' },
  PAUSED:    { label: 'En pause',     bg: '#fef3c7', color: '#b45309' },
  ENDED:     { label: 'Terminée',     bg: '#eef2f6', color: '#64748b' },
}
const FILTERS = [
  { key: '', label: 'Toutes' },
  { key: 'LIVE', label: 'En ligne' },
  { key: 'SCHEDULED', label: 'Programmées' },
  { key: 'PAUSED', label: 'En pause' },
  { key: 'ENDED', label: 'Terminées' },
]
const LINKS = [
  { key: 'shop', label: 'Une boutique', cta: 'Voir la boutique' },
  { key: 'product', label: 'Un produit', cta: 'Voir le produit' },
  { key: 'url', label: 'Un site web', cta: 'En savoir plus' },
]

const GRADIENT = 'radial-gradient(circle at 0% 0%,rgba(255,255,255,.28),rgba(255,255,255,0) 55%),linear-gradient(135deg,#00B4D8 0%,#0096C7 45%,#0077B6 100%)'
const fcfa = n => `${Number(n ?? 0).toLocaleString('fr-FR')} F`
const num = n => Number(n ?? 0).toLocaleString('fr-FR')
const dm = d => new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' })
const isoDay = d => new Date(d).toISOString().slice(0, 10)
const addDays = (day, n) => isoDay(new Date(`${day}T00:00:00.000Z`).getTime() + n * DAY)
const DURATIONS = [[7, '1 semaine'], [14, '2 semaines'], [30, '1 mois'], [90, '3 mois']]
const hostOf = url => { try { return new URL(url).host.replace(/^www\./, '') } catch { return url } }

const lab = { fontSize: 10, color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '.5px', textTransform: 'uppercase' }
const hint = { fontSize: 11, color: 'var(--text-muted)' }
const fieldLabel = { fontSize: 11.5, fontWeight: 700, color: 'var(--text)', margin: '0 0 5px', display: 'block' }
const input = { ...glassInput, background: 'rgba(255,255,255,.7)', fontSize: 13, fontFamily: 'inherit' }
const btn = { padding: '9px 16px', borderRadius: 'var(--radius-sm)', fontSize: 13, fontWeight: 700, border: 'none', display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }
const iconBtn = { width: 28, height: 28, borderRadius: 7, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,.7)', border: '1px solid rgba(0,119,182,.12)', color: '#0077b6', cursor: 'pointer', padding: 0 }
const th = { ...lab, textAlign: 'left', padding: '10px 12px', borderBottom: '1px solid rgba(0,119,182,.10)', whiteSpace: 'nowrap' }
const td = { padding: '10px 12px', fontSize: 12.5, borderBottom: '1px solid rgba(0,119,182,.08)', verticalAlign: 'middle' }

// Places de chaque emplacement aujourd'hui (annonces en ligne)
function capacityOf(ads, slots) {
  const out = {}
  for (const s of slots) {
    const live = ads.filter(a => a.slot === s.key && a.status === 'LIVE')
    const free = s.max - live.length
    const until = live.length ? Math.min(...live.map(a => new Date(a.endsAt).getTime())) : null
    out[s.key] = { max: s.max, used: live.length, free, until }
  }
  return out
}
function capacityText(c, long = false) {
  if (c.free <= 0) return { text: `Complet jusqu’au ${dm(c.until)}`, color: '#b45309' }
  if (c.max === 1) return { text: 'Libre', color: '#15803d' }
  const places = `${c.free} place${c.free > 1 ? 's' : ''} libre${c.free > 1 ? 's' : ''}`
  return { text: long ? `${places} sur ${c.max}` : places, color: '#15803d' }
}

const emptyForm = () => ({
  id: null, slot: 'HERO', advertiser: '', ctaLabel: '', title: '', text: '',
  link: 'shop', shopId: '', productId: '', url: '', universe: '',
  start: '', end: '', amount: '', paymentRef: '', paused: false, imageUrl: null,
})
const formFromAd = (ad, copy = false) => ({
  id: copy ? null : ad.id, slot: ad.slot, advertiser: ad.advertiser, ctaLabel: ad.ctaLabel ?? '',
  title: ad.title, text: ad.text ?? '',
  link: ad.url ? 'url' : ad.productId ? 'product' : 'shop',
  shopId: ad.shopId ?? '', productId: ad.productId ?? '', url: ad.url ?? '', universe: ad.universe ?? '',
  start: copy ? '' : isoDay(ad.startsAt), end: copy ? '' : isoDay(new Date(ad.endsAt).getTime() - 1),
  amount: copy ? '' : String(ad.amountFcfa ?? ''), paymentRef: copy ? '' : ad.paymentRef ?? '',
  paused: copy ? false : ad.paused, imageUrl: copy ? null : ad.imageUrl,
})

// `header(actions)` : en-tête et onglets de la page DEM Market (Market.jsx)
export default function MarketAds({ header }) {
  const { isMobile } = useResponsive()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('')
  const [form, setForm] = useState(null) // null = panneau fermé
  const [rowError, setRowError] = useState(null) // { id, message }
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [confirmEnd, setConfirmEnd] = useState(null) // retrait immédiat

  const load = useCallback(async () => {
    try {
      const r = await api.get('/admin/market/ads')
      setData(r.data)
      setLoadError('')
    } catch (e) {
      setLoadError(e?.response?.data?.message ?? 'Impossible de charger les publicités.')
    } finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])

  const ads = useMemo(() => data?.ads ?? [], [data])
  const slots = useMemo(() => {
    const list = data?.slots ?? []
    return SLOT_ORDER.map(k => list.find(s => s.key === k)).filter(Boolean)
  }, [data])
  const capacity = useMemo(() => capacityOf(ads, slots), [ads, slots])

  const stats = useMemo(() => {
    const since = Date.now() - 30 * DAY
    const recent = ads.filter(a => new Date(a.endsAt).getTime() > since && a.status !== 'SCHEDULED')
    const views = recent.reduce((s, a) => s + a.views, 0)
    const clicks = recent.reduce((s, a) => s + a.clicks, 0)
    return {
      live: ads.filter(a => a.status === 'LIVE').length,
      scheduled: ads.filter(a => a.status === 'SCHEDULED').length,
      views, clicks,
      ctr: views ? (clicks / views * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) : null,
      cash: ads.filter(a => new Date(a.createdAt).getTime() > since).reduce((s, a) => s + (a.amountFcfa ?? 0), 0),
    }
  }, [ads])

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return ads.filter(a => (!filter || a.status === filter)
      && (!q || `${a.advertiser} ${a.title}`.toLowerCase().includes(q)))
  }, [ads, filter, search])

  const openForm = f => setForm({ ...f, key: Date.now() })
  const universeLabel = key => data?.universes?.find(u => u.key === key)?.label ?? key

  async function patch(ad, body) {
    setRowError(null)
    try {
      await api.patch(`/admin/market/ads/${ad.id}`, body)
      await load()
    } catch (e) {
      setRowError({ id: ad.id, message: e?.response?.data?.message ?? 'Action impossible.' })
    }
  }
  // Retirer maintenant : fin = tout de suite (vues et clics gardés)
  async function endNow(ad) {
    await patch(ad, { endsAt: new Date().toISOString() })
    setConfirmEnd(null)
  }
  async function remove(ad) {
    setRowError(null)
    try {
      await api.delete(`/admin/market/ads/${ad.id}`)
      setConfirmDelete(null)
      await load()
    } catch (e) {
      setRowError({ id: ad.id, message: e?.response?.data?.message ?? 'Suppression impossible.' })
    }
  }

  return (
    <div style={pageWrap}>
      {header(
        <button type="button" onClick={() => openForm(emptyForm())} style={{ ...btn, background: 'var(--primary)', color: '#fff' }}>
          <Plus size={15} /> Nouvelle publicité
        </button>,
      )}

      <div style={pageScroll}>
        <div style={{ display: 'flex', gap: 20, alignItems: 'flex-start', flexWrap: isMobile ? 'wrap' : 'nowrap' }}>
          <section style={{ flex: 1, minWidth: 0, width: isMobile ? '100%' : undefined }}>
            {loadError && <div style={{ ...glass, padding: '12px 16px', color: 'var(--danger)', fontSize: 13, marginBottom: 16 }}>{loadError}</div>}

            <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
              <Stat label="En ligne" value={stats.live} color="#15803d" />
              <Stat label="Programmées" value={stats.scheduled} color="#0369a1" />
              <Stat label="Vues · 30 jours" value={num(stats.views)} />
              <Stat label="Clics · 30 jours" value={<>{num(stats.clicks)}{stats.ctr && <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}> · {stats.ctr} %</span>}</>} />
              <Stat label="Encaissé · 30 jours" value={fcfa(stats.cash)} color="#0077b6" />
            </div>

            <div style={{ ...glass, padding: '14px 16px', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
                <div style={lab}>En ce moment sur DEM Market</div>
                <div style={hint}>Seules les publicités en ligne s’affichent. Un emplacement vide est masqué sur le Market.</div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                {slots.map(s => {
                  const c = capacity[s.key]
                  const live = ads.filter(a => a.slot === s.key && a.status === 'LIVE').sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt))
                  const next = ads.filter(a => a.slot === s.key && a.status === 'SCHEDULED').sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt))[0]
                  return (
                    <div key={s.key} style={{ padding: '10px 12px', borderRadius: 10, background: 'rgba(255,255,255,.7)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <div style={{ fontSize: 13, fontWeight: 700, flex: 1 }}>{SLOT_INFO[s.key].label}</div>
                          <span style={{ fontSize: 11, fontWeight: 700, color: live.length ? '#15803d' : '#64748b' }}>{live.length}/{s.max}</span>
                        </div>
                        <div style={hint}>{SLOT_INFO[s.key].where}</div>
                      </div>
                      {live.length === 0 ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 10px', borderRadius: 8, border: '1px dashed #cbd5e1', color: '#64748b', fontSize: 12 }}>
                          <EyeOff size={13} /> Vide : masqué sur le Market
                        </div>
                      ) : live.map(ad => (
                        <div key={ad.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '6px 8px', borderRadius: 8, background: 'rgba(0,180,216,.07)' }}>
                          <Thumb src={ad.imageUrl} w={40} h={28} r={5} />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={ad.title}>{ad.title}</div>
                            <div style={{ ...hint, whiteSpace: 'nowrap' }}>Retirée le {dm(ad.endsAt)}</div>
                          </div>
                          {confirmEnd === ad.id ? (
                            <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center', fontSize: 11.5 }}>
                              Retirer ?
                              <button type="button" onClick={() => endNow(ad)} style={{ ...btn, padding: '3px 8px', fontSize: 11.5, background: 'var(--danger)', color: '#fff' }}>Oui</button>
                              <button type="button" onClick={() => setConfirmEnd(null)} style={{ ...btn, padding: '3px 8px', fontSize: 11.5, background: 'rgba(255,255,255,.8)', color: 'var(--text-muted)' }}>Non</button>
                            </span>
                          ) : (
                            <span style={{ display: 'inline-flex', gap: 3 }}>
                              <IconBtn title="Modifier (contenu, date de fin…)" onClick={() => openForm(formFromAd(ad))}><Pencil size={12} /></IconBtn>
                              <IconBtn title="Programmer la suivante, à la fin de celle-ci" onClick={() => openForm({ ...emptyForm(), slot: s.key, link: s.key === 'GRID' ? 'product' : 'shop', start: isoDay(ad.endsAt) })}><CalendarClock size={12} /></IconBtn>
                              <IconBtn title="Retirer maintenant du Market" onClick={() => setConfirmEnd(ad.id)}><CircleStop size={12} /></IconBtn>
                            </span>
                          )}
                        </div>
                      ))}
                      {next && <div style={hint}>Ensuite : <b>{next.title}</b> à partir du {dm(next.startsAt)}</div>}
                      {c?.free > 0 && (
                        <button type="button" onClick={() => openForm({ ...emptyForm(), slot: s.key, link: s.key === 'GRID' ? 'product' : 'shop', start: isoDay(Date.now()) })}
                          style={{ ...btn, padding: '6px 10px', fontSize: 12, background: 'transparent', color: '#0077b6', border: '1px solid rgba(0,119,182,.25)', justifyContent: 'center' }}>
                          <Plus size={13} /> Ajouter
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher un annonceur, un titre…" style={{ ...input, width: 260, maxWidth: '100%' }} />
              <Segmented options={FILTERS} value={filter} onChange={setFilter} style={{ width: 430, maxWidth: '100%' }} />
            </div>

            <div style={{ ...glass, overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 880 }}>
                <thead>
                  <tr>
                    <th style={th}>Emplacement</th><th style={th}>Annonce</th><th style={th}>Mène vers</th><th style={th}>Dates</th>
                    <th style={{ ...th, textAlign: 'right' }}>Montant</th><th style={{ ...th, textAlign: 'right' }}>Vues</th>
                    <th style={{ ...th, textAlign: 'right' }}>Clics</th><th style={th}>Statut</th><th style={th} />
                  </tr>
                </thead>
                <tbody>
                  {loading && <tr><td style={{ ...td, color: 'var(--text-muted)' }} colSpan={9}>Chargement…</td></tr>}
                  {!loading && !shown.length && (
                    <tr><td style={{ ...td, color: 'var(--text-muted)', textAlign: 'center', padding: 28 }} colSpan={9}>
                      {ads.length ? 'Aucune publicité pour ce filtre.' : 'Aucune publicité pour l’instant. Créez la première avec « Nouvelle publicité ».'}
                    </td></tr>
                  )}
                  {shown.map(ad => {
                    const st = STATUS[ad.status]
                    const started = ad.status !== 'SCHEDULED'
                    const sub = ad.slot === 'GRID' ? `${ad.advertiser} · ${ad.universe ? `univers ${universeLabel(ad.universe)}` : 'tous univers'}` : ad.advertiser
                    return (
                      <tr key={ad.id} style={form?.id === ad.id ? { background: 'rgba(0,180,216,.06)' } : undefined}>
                        <td style={td}><span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700, background: 'rgba(0,180,216,.12)', color: '#0077b6', whiteSpace: 'nowrap' }}>{SLOT_INFO[ad.slot]?.label ?? ad.slot}</span></td>
                        <td style={td}>
                          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                            <Thumb src={ad.imageUrl} w={44} h={30} r={6} />
                            <div style={{ minWidth: 0 }}>
                              <b>{ad.title}</b>
                              <div style={hint}>{sub}</div>
                            </div>
                          </div>
                          {rowError?.id === ad.id && <div style={{ color: 'var(--danger)', fontSize: 11.5, marginTop: 4 }}>{rowError.message}</div>}
                        </td>
                        <td style={td}>{ad.url ? `Site web · ${hostOf(ad.url)}` : ad.productId ? `Produit · ${ad.productName ?? 'supprimé'}` : `Boutique · ${ad.shopName ?? '—'}`}</td>
                        <td style={{ ...td, whiteSpace: 'nowrap' }}>{dm(ad.startsAt)} → {dm(new Date(ad.endsAt).getTime() - 1)}</td>
                        <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap' }}>{fcfa(ad.amountFcfa)}</td>
                        <td style={{ ...td, textAlign: 'right' }}>{started ? num(ad.views) : '—'}</td>
                        <td style={{ ...td, textAlign: 'right' }}>{started ? num(ad.clicks) : '—'}</td>
                        <td style={td}><span style={{ display: 'inline-flex', padding: '3px 9px', borderRadius: 99, fontSize: 11, fontWeight: 700, background: st.bg, color: st.color, whiteSpace: 'nowrap' }}>{st.label}</span></td>
                        <td style={{ ...td, whiteSpace: 'nowrap' }}>
                          {confirmDelete === ad.id ? (
                            <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 12 }}>
                              {ad.status === 'LIVE' ? 'Supprimer (disparaît du Market) ?' : 'Supprimer ?'}
                              <button type="button" onClick={() => remove(ad)} style={{ ...btn, padding: '4px 10px', fontSize: 12, background: 'var(--danger)', color: '#fff' }}>Oui</button>
                              <button type="button" onClick={() => setConfirmDelete(null)} style={{ ...btn, padding: '4px 10px', fontSize: 12, background: 'rgba(255,255,255,.7)', color: 'var(--text-muted)' }}>Non</button>
                            </span>
                          ) : (
                            <span style={{ display: 'inline-flex', gap: 4 }}>
                              {ad.status === 'ENDED' ? (
                                <IconBtn title="Refaire cette publicité" onClick={() => openForm(formFromAd(ad, true))}><Copy size={13} /></IconBtn>
                              ) : (
                                <IconBtn title="Modifier" onClick={() => openForm(formFromAd(ad))}><Pencil size={13} /></IconBtn>
                              )}
                              {ad.status === 'LIVE' && <IconBtn title="Mettre en pause" onClick={() => patch(ad, { paused: true })}><Pause size={13} /></IconBtn>}
                              {ad.status === 'PAUSED' && <IconBtn title="Remettre en ligne" onClick={() => patch(ad, { paused: false })}><Play size={13} /></IconBtn>}
                              {ad.status === 'LIVE' && <IconBtn title="Retirer maintenant du Market (vues et clics gardés)" onClick={() => endNow(ad)}><CircleStop size={13} /></IconBtn>}
                              <IconBtn title="Supprimer définitivement" onClick={() => setConfirmDelete(ad.id)}><Trash2 size={13} /></IconBtn>
                            </span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {form && (
            <AdForm
              key={form.key}
              initial={form}
              slots={slots}
              capacity={capacity}
              shops={data?.shops ?? []}
              universes={data?.universes ?? []}
              maxDays={data?.maxDays ?? 92}
              isMobile={isMobile}
              onClose={() => setForm(null)}
              onSaved={async () => { setForm(null); await load() }}
            />
          )}
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value, color }) {
  return (
    <div style={{ ...glass, padding: '14px 16px', flex: '1 1 150px' }}>
      <div style={lab}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 800, color: color ?? 'var(--text)' }}>{value}</div>
    </div>
  )
}

function IconBtn({ title, onClick, children }) {
  return <button type="button" title={title} aria-label={title} onClick={onClick} style={iconBtn}>{children}</button>
}

function Thumb({ src, w, h, r }) {
  const [broken, setBroken] = useState(false)
  const box = { width: w, height: h, borderRadius: r, flex: 'none', background: GRADIENT, objectFit: 'cover', display: 'block' }
  if (!src || broken) return <span style={box} />
  return <img src={src} alt="" onError={() => setBroken(true)} style={box} />
}

function Segmented({ options, value, onChange, style }) {
  return (
    <div style={{ display: 'flex', gap: 4, background: 'rgba(255,255,255,.55)', borderRadius: 10, padding: 4, ...style }}>
      {options.map(o => (
        <button key={o.key} type="button" aria-pressed={value === o.key} onClick={() => onChange(o.key)} style={{
          flex: 1, textAlign: 'center', padding: '7px 6px', borderRadius: 7, border: 'none', cursor: 'pointer', fontSize: 12, whiteSpace: 'nowrap',
          background: value === o.key ? 'var(--primary)' : 'transparent',
          color: value === o.key ? '#fff' : 'var(--text-muted)', fontWeight: value === o.key ? 700 : 600,
        }}>{o.label}</button>
      ))}
    </div>
  )
}

function AdForm({ initial, slots, capacity, shops, universes, maxDays, isMobile, onClose, onSaved }) {
  const [f, setF] = useState(initial)
  const [products, setProducts] = useState([])
  const [file, setFile] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = patch => setF(prev => ({ ...prev, ...patch }))

  // Produits de la boutique choisie (ceux visibles sur le Market)
  useEffect(() => {
    if (f.link !== 'product' || !f.shopId) return undefined
    let alive = true
    api.get('/public/market/products', { params: { shop: f.shopId, limit: 48 } })
      .then(r => { if (alive) setProducts(r.data?.items ?? []) })
      .catch(() => { if (alive) setProducts([]) })
    return () => { alive = false }
  }, [f.link, f.shopId])

  const fileUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  useEffect(() => () => { if (fileUrl) URL.revokeObjectURL(fileUrl) }, [fileUrl])
  const preview = fileUrl ?? initial.imageUrl

  const days = f.start && f.end ? Math.round((new Date(f.end) - new Date(f.start)) / DAY) + 1 : null
  const linkInfo = LINKS.find(l => l.key === f.link)
  const shopsShown = f.shopId && !shops.some(s => s.id === f.shopId)
    ? [{ id: f.shopId, name: 'Boutique plus visible sur le Market', area: null }, ...shops]
    : shops

  function pickSlot(slot) {
    // Un produit sponsorisé mène forcément à un produit
    set(slot === 'GRID' ? { slot, link: 'product', url: '' } : { slot })
  }
  function pickLink(link) {
    if (f.slot === 'GRID' && link !== 'product') return
    set({ link, productId: '', ...(link === 'url' ? { shopId: '' } : { url: '' }) })
  }

  async function save() {
    setError('')
    if (f.advertiser.trim().length < 2) return setError('Indiquez l’annonceur.')
    if (f.title.trim().length < 2) return setError('Indiquez le titre.')
    if (!f.start || !f.end) return setError('Choisissez les dates.')
    if (days < 1) return setError('La date de fin doit suivre la date de début.')
    if (days > maxDays) return setError(`Une publicité dure ${maxDays} jours au plus.`)
    if (f.link === 'url' && !/^https:\/\//i.test(f.url.trim())) return setError('L’adresse du site doit commencer par https://')
    if (f.link !== 'url' && !f.shopId) return setError('Choisissez la boutique.')
    if (f.link === 'product' && !f.productId) return setError('Choisissez le produit.')
    const body = {
      slot: f.slot, advertiser: f.advertiser.trim(), title: f.title.trim(), text: f.text.trim(), ctaLabel: f.ctaLabel.trim(),
      shopId: f.link === 'url' ? null : f.shopId,
      productId: f.link === 'product' ? f.productId : null,
      url: f.link === 'url' ? f.url.trim() : null,
      universe: f.slot === 'GRID' ? f.universe || null : null,
      // Heure de Dakar = UTC : du premier jour 00:00 au lendemain du dernier jour 00:00
      startsAt: new Date(`${f.start}T00:00:00.000Z`).toISOString(),
      endsAt: new Date(new Date(`${f.end}T00:00:00.000Z`).getTime() + DAY).toISOString(),
      amountFcfa: Math.max(0, parseInt(String(f.amount).replace(/\D/g, ''), 10) || 0),
      paymentRef: f.paymentRef.trim(),
      paused: f.paused,
    }
    setSaving(true)
    try {
      const r = f.id ? await api.patch(`/admin/market/ads/${f.id}`, body) : await api.post('/admin/market/ads', body)
      if (file) {
        const fd = new FormData()
        fd.append('file', file)
        await api.post(`/admin/market/ads/${r.data.ad.id}/image`, fd, { headers: { 'Content-Type': 'multipart/form-data' } })
      }
      await onSaved()
    } catch (e) {
      setError(e?.response?.data?.message ?? 'Enregistrement impossible.')
    } finally { setSaving(false) }
  }

  const ctaShown = f.ctaLabel.trim() || linkInfo.cta
  return (
    <aside style={{ ...glass, width: isMobile ? '100%' : 400, flex: 'none', padding: '20px 22px', background: 'rgba(255,255,255,.82)', display: 'flex', flexDirection: 'column', gap: 14, boxSizing: 'border-box' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <b style={{ fontSize: 16 }}>{f.id ? 'Modifier la publicité' : 'Nouvelle publicité'}</b>
        <button type="button" onClick={onClose} aria-label="Fermer" style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', padding: 0 }}><X size={18} /></button>
      </div>

      <div>
        <span style={fieldLabel}>Emplacement</span>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          {slots.map(s => {
            const on = f.slot === s.key
            const t = capacityText(capacity[s.key], true)
            return (
              <button key={s.key} type="button" aria-pressed={on} onClick={() => pickSlot(s.key)} style={{
                textAlign: 'left', padding: on ? '7px 9px' : '8px 10px', borderRadius: 10, cursor: 'pointer', fontFamily: 'inherit',
                border: on ? '2px solid #00b4d8' : '1px solid rgba(0,119,182,.15)', background: on ? 'rgba(0,180,216,.08)' : 'transparent',
              }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text)' }}>{SLOT_INFO[s.key].label}</div>
                <div style={{ ...hint, color: t.color === '#b45309' ? '#b45309' : hint.color }}>{t.text}</div>
              </button>
            )
          })}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10 }}>
        <Field label="Annonceur"><input style={input} value={f.advertiser} maxLength={60} onChange={e => set({ advertiser: e.target.value })} /></Field>
        <Field label="Texte du bouton"><input style={input} value={f.ctaLabel} maxLength={30} placeholder={linkInfo.cta} onChange={e => set({ ctaLabel: e.target.value })} /></Field>
      </div>
      <Field label="Titre"><input style={input} value={f.title} maxLength={90} onChange={e => set({ title: e.target.value })} /></Field>
      <Field label={<>Texte <span style={{ fontWeight: 500, color: 'var(--text-muted)' }}>(facultatif)</span></>}>
        <input style={input} value={f.text} maxLength={160} onChange={e => set({ text: e.target.value })} />
      </Field>

      <div>
        <span style={fieldLabel}>Image</span>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <Thumb key={preview ?? 'none'} src={preview} w={120} h={56} r={10} />
          <div style={hint}>
            Format large, 1200 × 500 conseillé.<br />
            <label style={{ color: '#0077b6', fontWeight: 700, cursor: 'pointer' }}>
              {preview ? 'Changer l’image' : 'Ajouter une image'}
              <input type="file" accept="image/*" hidden onChange={e => setFile(e.target.files?.[0] ?? null)} />
            </label>
          </div>
        </div>
      </div>

      <div>
        <span style={fieldLabel}>Mène vers</span>
        <Segmented options={f.slot === 'GRID' ? LINKS.filter(l => l.key === 'product') : LINKS} value={f.link} onChange={pickLink} />
        {f.link === 'url' ? (
          <input style={{ ...input, marginTop: 6 }} value={f.url} placeholder="https://" onChange={e => set({ url: e.target.value })} />
        ) : (
          <>
            <select style={{ ...input, marginTop: 6 }} value={f.shopId} onChange={e => set({ shopId: e.target.value, productId: '' })}>
              <option value="">Choisir une boutique…</option>
              {shopsShown.map(s => <option key={s.id} value={s.id}>{s.area ? `${s.name} — ${s.area}` : s.name}</option>)}
            </select>
            {f.link === 'product' && f.shopId && (
              <select style={{ ...input, marginTop: 6 }} value={f.productId} onChange={e => set({ productId: e.target.value })}>
                <option value="">Choisir un produit…</option>
                {f.productId && !products.some(p => p.id === f.productId) && <option value={f.productId}>Produit actuel</option>}
                {products.map(p => <option key={p.id} value={p.id}>{`${p.name} — ${fcfa(p.price)}`}</option>)}
              </select>
            )}
            <div style={{ ...hint, marginTop: 4 }}>Seules les boutiques visibles sur le Market sont proposées.</div>
          </>
        )}
      </div>

      {f.slot === 'GRID' && (
        <Field label="Univers">
          <select style={input} value={f.universe} onChange={e => set({ universe: e.target.value })}>
            <option value="">Tous les univers</option>
            {universes.map(u => <option key={u.key} value={u.key}>{u.label}</option>)}
          </select>
          <div style={{ ...hint, marginTop: 4 }}>Le produit passe en tête de la grille quand le client regarde cet univers.</div>
        </Field>
      )}

      <div>
        <div style={{ display: 'flex', gap: 10 }}>
          <Field label="Du"><input type="date" style={input} value={f.start} onChange={e => set({ start: e.target.value })} /></Field>
          <Field label="Au"><input type="date" style={input} value={f.end} min={f.start || undefined} onChange={e => set({ end: e.target.value })} /></Field>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
          {DURATIONS.filter(([n]) => n <= maxDays).map(([n, name]) => {
            const from = f.start || isoDay(Date.now())
            const on = f.end === addDays(from, n - 1) && f.start === from
            return (
              <button key={n} type="button" onClick={() => set({ start: from, end: addDays(from, n - 1) })}
                style={{ padding: '4px 10px', borderRadius: 99, fontSize: 11.5, fontWeight: 700, cursor: 'pointer', border: `1px solid ${on ? '#0077b6' : 'rgba(0,119,182,.25)'}`, background: on ? '#0077b6' : 'transparent', color: on ? '#fff' : '#0077b6' }}>{name}</button>
            )
          })}
        </div>
        <div style={{ ...hint, marginTop: 6, color: days > maxDays ? 'var(--danger)' : hint.color }}>
          {days > 0 ? `${days} jour${days > 1 ? 's' : ''} · retirée automatiquement du Market le ${dm(`${addDays(f.end, 1)}T00:00:00.000Z`)} · ` : ''}{maxDays} jours au plus.
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10 }}>
        <Field label="Montant payé"><input style={input} inputMode="numeric" value={f.amount} placeholder="0 F" onChange={e => set({ amount: e.target.value })} /></Field>
        <Field label="Référence paiement"><input style={input} value={f.paymentRef} maxLength={80} onChange={e => set({ paymentRef: e.target.value })} /></Field>
      </div>

      <button type="button" role="switch" aria-checked={f.paused} onClick={() => set({ paused: !f.paused })} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 12px', borderRadius: 10, background: 'rgba(255,255,255,.7)', border: 'none', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>
        <span>
          <span style={{ display: 'block', fontSize: 12.5, fontWeight: 700, color: 'var(--text)' }}>En pause</span>
          <span style={hint}>La pub reste enregistrée mais ne s’affiche pas.</span>
        </span>
        <span style={{ width: 40, height: 22, borderRadius: 99, background: f.paused ? '#00b4d8' : '#d5dee8', position: 'relative', flex: 'none', transition: 'background .2s' }}>
          <i style={{ position: 'absolute', top: 3, left: f.paused ? 21 : 3, width: 16, height: 16, borderRadius: 99, background: '#fff', transition: 'left .2s' }} />
        </span>
      </button>

      <div>
        <span style={fieldLabel}>Aperçu sur le Market</span>
        <div style={{
          borderRadius: 14, padding: 16, color: '#fff', fontFamily: 'Montserrat, Inter, sans-serif',
          background: preview ? `linear-gradient(90deg,rgba(0,119,182,.94) 0%,rgba(0,150,199,.75) 55%,rgba(0,180,216,.25) 100%), url("${preview}") center/cover` : GRADIENT,
        }}>
          <div style={{ fontSize: 10, fontWeight: 800, opacity: 0.85, letterSpacing: '.6px', textTransform: 'uppercase' }}>Sponsorisé · {f.advertiser || 'Annonceur'}</div>
          <div style={{ fontSize: 18, fontWeight: 900, fontStyle: 'italic', margin: '4px 0' }}>{f.title || 'Titre de la publicité'}</div>
          {f.text && <div style={{ fontSize: 12, opacity: 0.9 }}>{f.text}</div>}
          <span style={{ display: 'inline-block', marginTop: 10, padding: '7px 14px', borderRadius: 99, background: '#fff', color: '#03045E', fontSize: 12, fontWeight: 800 }}>{ctaShown} →</span>
        </div>
      </div>

      {error && <div style={{ color: 'var(--danger)', fontSize: 12.5, fontWeight: 600 }}>{error}</div>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" onClick={onClose} disabled={saving} style={{ ...btn, background: 'rgba(255,255,255,.7)', color: 'var(--text-muted)' }}>Annuler</button>
        <button type="button" onClick={save} disabled={saving} style={{ ...btn, background: 'var(--primary)', color: '#fff', opacity: saving ? 0.7 : 1, cursor: saving ? 'wait' : 'pointer' }}>
          {saving ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </div>
    </aside>
  )
}

function Field({ label, children }) {
  return (
    <label style={{ flex: 1, minWidth: 0, display: 'block' }}>
      <span style={fieldLabel}>{label}</span>
      {children}
    </label>
  )
}
