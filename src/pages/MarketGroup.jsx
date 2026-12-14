import { useState, useEffect, useCallback, useMemo } from 'react'
import { Link } from 'react-router-dom'
import api from '../lib/api'
import { glass, pageWrap, pageScroll } from '../lib/glassStyles'
import { useResponsive } from '../lib/useResponsive'

// Admin › DEM Market › Panier groupé (Super seul, maquette validée le 14/12).
// Un seul coursier pour 2 ou 3 boutiques du même panier : ouvrir ou éteindre,
// frais par retrait en plus, distance max entre boutiques, délai de réponse
// des boutiques ; paniers groupés récents avec la réponse de chaque boutique.
// Serveur : GET/PUT /admin/market/group-settings (market/market.group.js).

const GRADIENT = 'linear-gradient(135deg,#00B4D8,#0077B6)'
const HERO = 'radial-gradient(130% 90% at 85% 0%, #0A3A8C 0%, #03045E 55%, #020338 100%)'
const card = { ...glass, borderRadius: 18, overflow: 'hidden' }
const lab = { fontSize: 10, color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '.5px', textTransform: 'uppercase' }
const line = '1px solid rgba(0,119,182,.10)'
const stepBtn = { width: 32, height: 32, borderRadius: 9, border: '1px solid rgba(0,119,182,.15)', background: '#fff', color: '#0077b6', fontSize: 16, fontWeight: 700, cursor: 'pointer', padding: 0 }
const pill = (bg, color, extra) => ({ padding: '3px 9px', borderRadius: 99, background: bg, color, fontSize: 11.5, fontWeight: 600, whiteSpace: 'nowrap', ...extra })

const fcfa = n => `${Math.round(n).toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ')} F`
const kmLabel = km => `${String(km).replace('.', ',')} km`

// Exemple de l'encadré : boutiques à 1 200 F, 900 F et 1 000 F du client
const LEGS = [1200, 900, 1000]

// Icône de l'onglet (livraisons uniquement à moto)
export function MotoIcon({ size = 16 }) {
  return <Moto size={size} stroke="currentColor" />
}

function Moto({ size = 21, stroke = '#fff' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="5.5" cy="17" r="3" /><circle cx="18.5" cy="17" r="3" /><path d="M8.5 17h6l3-6h-4l-2-3H9M5.5 17l3-6h5" />
    </svg>
  )
}

function Stepper({ label, value, hint, onDown, onUp, downLabel, upLabel }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 14, borderRadius: 14, background: 'rgba(255,255,255,.7)', border: '1px solid rgba(0,119,182,.10)' }}>
      <span style={{ fontSize: 11.5, fontWeight: 700 }}>{label}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button type="button" aria-label={downLabel} onClick={onDown} style={stepBtn}>−</button>
        <strong style={{ flex: 1, textAlign: 'center', fontSize: 22, fontWeight: 800, color: '#03045e', fontVariantNumeric: 'tabular-nums' }} aria-live="polite">{value}</strong>
        <button type="button" aria-label={upLabel} onClick={onUp} style={stepBtn}>+</button>
      </div>
      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{hint}</span>
    </div>
  )
}

// Réponse d'une boutique (OrderRequest.status)
function shopPill(s, group, now) {
  const name = s.name
  if (s.status === 'ACCEPTED' || s.status === 'CONFIRMED') return { text: `${name} · Acceptée`, style: pill('#dcfce7', '#166534') }
  if (s.status === 'REJECTED') return { text: `${name} · Refusée`, style: pill('#fee2e2', '#991b1b', { textDecoration: 'line-through' }) }
  if (s.status === 'PENDING' && group.status === 'WAITING') {
    const left = Math.max(0, Math.ceil((new Date(group.deadlineAt).getTime() - now) / 60000))
    return { text: <>{name} · <b>Attente {left} min</b></>, style: pill('#e0f7fa', '#0369a1') }
  }
  return { text: `${name} · Pas de réponse`, style: pill('#f1f5f9', '#475569', { textDecoration: 'line-through' }) }
}

const GROUP_STATUS = {
  WAITING:   ['En attente', '#fef3c7', '#92400e'],
  LAUNCHING: ['En attente', '#fef3c7', '#92400e'],
  LAUNCHED:  ['Coursier parti', '#e0f2fe', '#0369a1'],
  CANCELLED: ['Annulé', '#fee2e2', '#991b1b'],
}

function when(iso) {
  const d = new Date(iso)
  const today = new Date()
  const yest = new Date(Date.now() - 86400000)
  const hm = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === today.toDateString()) return `Aujourd’hui ${hm}`
  if (d.toDateString() === yest.toDateString()) return `Hier ${hm}`
  return `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} ${hm}`
}

export default function MarketGroup({ header }) {
  const { isMobile } = useResponsive()
  const [settings, setSettings] = useState(null)
  const [saved, setSaved] = useState(null) // réglages tels qu'enregistrés
  const [groups, setGroups] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState(false)
  const [shops, setShops] = useState(2)
  const [now, setNow] = useState(() => Date.now())

  const load = useCallback(async () => {
    try {
      const r = await api.get('/admin/market/group-settings')
      setSettings(r.data.settings)
      setSaved(r.data.settings)
      setGroups(r.data.groups ?? [])
      setError('')
    } catch (e) {
      setError(e?.response?.data?.message ?? 'Impossible de charger les réglages du panier groupé.')
    } finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])
  // Minutes d'attente des boutiques à jour
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(t)
  }, [])

  const set = patch => { setSettings(s => ({ ...s, ...patch })); setDone(false) }
  const dirty = settings && saved && ['enabled', 'extraStopFee', 'maxKm', 'waitMinutes'].some(k => settings[k] !== saved[k])

  async function save() {
    if (!settings || saving) return
    setSaving(true); setError('')
    try {
      const { enabled, extraStopFee, maxKm, waitMinutes } = settings
      const r = await api.put('/admin/market/group-settings', { enabled, extraStopFee, maxKm, waitMinutes })
      setSettings(r.data.settings); setSaved(r.data.settings); setDone(true)
    } catch (e) {
      setError(e?.response?.data?.message ?? 'Enregistrement impossible.')
    } finally { setSaving(false) }
  }

  const counts = useMemo(() => ({
    launched: groups.filter(g => g.status === 'LAUNCHED').length,
    cancelled: groups.filter(g => g.status === 'CANCELLED').length,
    silent: groups.reduce((n, g) => n + (g.status === 'WAITING' ? 0 : g.shops.filter(s => s.status === 'EXPIRED' || s.status === 'PENDING').length), 0),
  }), [groups])

  const on = !!settings?.enabled
  const fee = settings?.extraStopFee ?? 300
  const legs = LEGS.slice(0, shops)
  const extra = fee * (shops - 1)
  const total = LEGS[0] + extra
  const separate = legs.reduce((a, b) => a + b, 0)
  const pickPill = active => ({ flex: 1, padding: '8px 10px', border: 'none', borderRadius: 9, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', background: active ? '#fff' : 'transparent', color: active ? '#03045E' : '#C9D6F2' })

  return (
    <div style={pageWrap}>
      {header(null)}
      <div style={pageScroll}>
        {error && <div style={{ ...glass, padding: '12px 16px', color: 'var(--danger)', fontSize: 13, marginBottom: 14 }}>{error}</div>}

        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'stretch', marginBottom: 18 }}>
          <section style={{ ...card, flex: '999 1 560px', minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '18px 20px', borderBottom: line }}>
              <span style={{ flex: 'none', width: 42, height: 42, borderRadius: 13, background: GRADIENT, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Moto /></span>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <strong style={{ fontSize: 15, fontWeight: 800 }}>Commande chez plusieurs boutiques</strong>
                <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                  {loading ? 'Chargement…' : on ? 'Ouvert : les clients mettent 2 ou 3 boutiques dans le même panier.' : 'Éteint : les clients commandent boutique par boutique.'}
                </span>
              </div>
              {settings && (on
                ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 99, background: '#dcfce7', color: '#166534', fontSize: 11.5, fontWeight: 700 }}>
                    <span style={{ position: 'relative', width: 7, height: 7, borderRadius: 99, background: '#16a34a' }}><span className="mg-ping" style={{ position: 'absolute', inset: 0, borderRadius: 99, background: '#16a34a' }} /></span>Ouvert
                  </span>
                : <span style={{ padding: '4px 10px', borderRadius: 99, background: '#e2e8f0', color: '#475569', fontSize: 11.5, fontWeight: 700 }}>Éteint</span>)}
              <button type="button" role="switch" aria-checked={on} aria-label="Ouvrir aux clients" disabled={!settings} onClick={() => set({ enabled: !on })}
                style={{ width: 44, height: 26, borderRadius: 99, position: 'relative', flex: 'none', border: 'none', padding: 0, cursor: 'pointer', background: on ? '#00b4d8' : '#d5dee8', transition: 'background .2s' }}>
                <i style={{ position: 'absolute', top: 4, left: on ? 22 : 4, width: 18, height: 18, borderRadius: 99, background: '#fff', transition: 'left .2s', boxShadow: '0 1px 3px rgba(0,0,0,.2)' }} />
              </button>
            </div>

            {settings && (
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'minmax(0,1fr)' : 'repeat(3, minmax(0, 1fr))', gap: 12, padding: '18px 20px' }}>
                <Stepper label="Frais par retrait en plus" value={fcfa(settings.extraStopFee)} hint="De 0 à 5 000 F, par boutique après la 1re."
                  downLabel="Moins 50 F" upLabel="Plus 50 F"
                  onDown={() => set({ extraStopFee: Math.max(0, settings.extraStopFee - 50) })}
                  onUp={() => set({ extraStopFee: Math.min(5000, settings.extraStopFee + 50) })} />
                <Stepper label="Distance max entre boutiques" value={kmLabel(settings.maxKm)} hint="Au-delà, le client commande à part."
                  downLabel="Moins 0,5 km" upLabel="Plus 0,5 km"
                  onDown={() => set({ maxKm: Math.max(0.5, Math.round((settings.maxKm - 0.5) * 10) / 10) })}
                  onUp={() => set({ maxKm: Math.min(20, Math.round((settings.maxKm + 0.5) * 10) / 10) })} />
                <Stepper label="Délai de réponse des boutiques" value={`${settings.waitMinutes} min`} hint="Sans réponse, le client est livré sans cette boutique."
                  downLabel="Moins 5 minutes" upLabel="Plus 5 minutes"
                  onDown={() => set({ waitMinutes: Math.max(5, settings.waitMinutes - 5) })}
                  onUp={() => set({ waitMinutes: Math.min(120, settings.waitMinutes + 5) })} />
              </div>
            )}

            <div style={{ margin: '0 20px 18px', padding: '12px 14px', borderRadius: 12, background: 'rgba(255,255,255,.45)', display: 'flex', flexWrap: 'wrap', gap: '8px 18px', fontSize: 12, color: '#33506b' }}>
              <span style={{ ...lab, width: '100%' }}>Règles fixes</span>
              <span>{settings?.maxShops ?? 3} boutiques au plus</span><span>Restaurants exclus</span><span>Paiement à la livraison</span><span>App coursier 1.2.8 ou plus</span><span>Le coursier part quand les boutiques ont répondu</span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 12, padding: '14px 20px', borderTop: line, background: 'rgba(255,255,255,.35)', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }} role="status">
                {done ? 'Enregistré. Le Market et les apps suivent tout de suite.' : 'Les changements comptent pour les prochains paniers.'}
              </span>
              <button type="button" onClick={save} disabled={!dirty || saving}
                style={{ padding: '10px 20px', border: 'none', borderRadius: 10, background: GRADIENT, color: '#fff', fontSize: 13, fontWeight: 700, fontFamily: 'inherit', boxShadow: '0 8px 18px -8px rgba(0,119,182,.8)', cursor: dirty && !saving ? 'pointer' : 'default', opacity: dirty && !saving ? 1 : 0.5 }}>
                {saving ? 'Enregistrement…' : 'Enregistrer'}
              </button>
            </div>
          </section>

          <aside style={{ flex: '1 1 320px', minWidth: 0, borderRadius: 18, overflow: 'hidden', color: '#fff', background: HERO, display: 'flex', flexDirection: 'column', gap: 14, padding: 20 }}>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.14em', color: '#48CAE4' }}>CE QUE PAIE LE CLIENT</span>
            <div style={{ display: 'flex', gap: 6, background: 'rgba(255,255,255,.08)', borderRadius: 12, padding: 4 }}>
              <button type="button" aria-pressed={shops === 2} onClick={() => setShops(2)} style={pickPill(shops === 2)}>2 boutiques</button>
              <button type="button" aria-pressed={shops === 3} onClick={() => setShops(3)} style={pickPill(shops === 3)}>3 boutiques</button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13, color: '#E4ECFA', fontVariantNumeric: 'tabular-nums' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Livraison la plus longue</span><strong style={{ color: '#fff' }}>{fcfa(LEGS[0])}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span>{shops - 1} retrait{shops > 2 ? 's' : ''} en plus × {fcfa(fee)}</span><strong style={{ color: '#fff' }}>+ {fcfa(extra)}</strong></div>
              <div style={{ height: 1, background: 'rgba(255,255,255,.14)' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}><span style={{ fontWeight: 700, color: '#fff' }}>Livraison groupée</span><strong style={{ fontSize: 26, fontWeight: 800, color: '#fff' }}>{fcfa(total)}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Livrées une par une</span><span style={{ textDecoration: 'line-through', color: '#C9D6F2' }}>{fcfa(separate)}</span></div>
            </div>
            <div style={{ marginTop: 'auto', padding: '12px 14px', borderRadius: 14, background: 'rgba(72,202,228,.14)', border: '1px solid rgba(72,202,228,.3)', fontSize: 13, lineHeight: 1.5 }}>
              Le client économise <strong>{fcfa(Math.max(0, separate - total))}</strong>. Exemple avec des boutiques à 1 200 F, 900 F et 1 000 F du client.
            </div>
          </aside>
        </div>

        <section style={card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '14px 18px', borderBottom: line, flexWrap: 'wrap' }}>
            <span style={lab}>Paniers groupés récents · {groups.length} dernier{groups.length > 1 ? 's' : ''}</span>
            {groups.length > 0 && (
              <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 12, color: '#33506b' }}>
                <span><strong>{counts.launched}</strong> lancé{counts.launched > 1 ? 's' : ''}</span><span>·</span>
                <span><strong>{counts.cancelled}</strong> annulé{counts.cancelled > 1 ? 's' : ''}</span><span>·</span>
                <span><strong>{counts.silent}</strong> boutique{counts.silent > 1 ? 's' : ''} sans réponse</span>
              </span>
            )}
          </div>
          {!loading && groups.length === 0 ? (
            <div style={{ padding: '22px 18px', fontSize: 13, color: 'var(--text-muted)' }}>Aucun panier groupé pour l’instant.</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', minWidth: 860, fontSize: 13, borderCollapse: 'separate', borderSpacing: 0 }}>
                <thead>
                  <tr>
                    {[['Reçu', '13%', 'left', '10px 18px'], ['Client', '15%', 'left'], ['Boutiques et réponses', '40%', 'left'], ['Livraison', '11%', 'right'], ['Statut', '12%', 'left'], ['', '9%', 'right', '10px 18px']].map(([t, w, a, p]) => (
                      <th key={t || 'course'} scope="col" style={{ width: w, textAlign: a, padding: p ?? '10px 12px', ...lab, borderBottom: line }}>
                        {t || <span className="sr-only">Course</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {groups.map((g, i) => {
                    const [label, bg, color] = GROUP_STATUS[g.status] ?? GROUP_STATUS.WAITING
                    const td = { padding: 12, borderBottom: i < groups.length - 1 ? '1px solid rgba(0,119,182,.08)' : 'none' }
                    return (
                      <tr key={g.id}>
                        <td style={{ ...td, padding: '12px 18px', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{when(g.createdAt)}</td>
                        <td style={{ ...td, fontWeight: 700 }}>{g.customerName || 'Client'}</td>
                        <td style={td}>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {g.shops.map((s, k) => { const p = shopPill(s, g, now); return <span key={k} style={p.style}>{p.text}</span> })}
                          </div>
                        </td>
                        <td style={{ ...td, textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: g.status === 'CANCELLED' || g.deliveryTotal == null ? '#9fb3c6' : undefined }}>
                          {g.status === 'CANCELLED' || g.deliveryTotal == null ? '—' : fcfa(g.deliveryTotal)}
                        </td>
                        <td style={td}><span style={pill(bg, color, { fontWeight: 700 })}>{label}</span></td>
                        <td style={{ ...td, padding: '12px 18px', textAlign: 'right' }}>
                          {g.batchOrderId && g.status === 'LAUNCHED'
                            ? <Link to={`/orders?q=${g.batchOrderId}`} style={{ fontWeight: 700, fontSize: 12.5, textDecoration: 'none', color: '#0077b6' }}>Course ›</Link>
                            : <span style={{ color: '#9fb3c6' }}>—</span>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
