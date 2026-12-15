import { useState, useEffect, useCallback } from 'react'
import { Users } from 'lucide-react'
import api from '../lib/api'
import { glass, pageWrap, pageScroll } from '../lib/glassStyles'
import { useResponsive } from '../lib/useResponsive'

// Admin › DEM Market › Visiteurs (Commercial, Marketing, Super).
// Compteur affiché en haut de dem.sn/market : le VRAI nombre de visiteurs du
// jour (un navigateur compté une fois par jour). Réglages : afficher ou non,
// seuil minimum avant d'afficher (un petit chiffre ne donne pas envie),
// texte à côté du chiffre. Serveur : GET/PUT /admin/market/visitors
// (market/market.visitors.js).

const GRADIENT = 'linear-gradient(135deg,#00B4D8,#0077B6)'
const HERO = 'radial-gradient(130% 90% at 85% 0%, #0A3A8C 0%, #03045E 55%, #020338 100%)'
const card = { ...glass, borderRadius: 18, overflow: 'hidden' }
const lab = { fontSize: 10, color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '.5px', textTransform: 'uppercase' }
const line = '1px solid rgba(0,119,182,.10)'
const stepBtn = { width: 32, height: 32, borderRadius: 9, border: '1px solid rgba(0,119,182,.15)', background: '#fff', color: '#0077b6', fontSize: 16, fontWeight: 700, cursor: 'pointer', padding: 0 }

const num = n => Math.round(n).toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ')
const dayLabel = (iso, i) => {
  if (i === 0) return 'Auj.'
  if (i === 1) return 'Hier'
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')
}

export default function MarketVisitors({ header }) {
  const { isMobile } = useResponsive()
  const [view, setView] = useState(null)
  const [settings, setSettings] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState(false)

  const load = useCallback(async () => {
    try {
      const r = await api.get('/admin/market/visitors')
      setView(r.data)
      setSettings(r.data.settings)
      setError('')
    } catch (e) {
      setError(e?.response?.data?.message ?? 'Impossible de charger le compteur de visiteurs.')
    } finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])
  // Chiffre du jour à jour
  useEffect(() => {
    const t = setInterval(load, 60000)
    return () => clearInterval(t)
  }, [load])

  const saved = view?.settings
  const set = patch => { setSettings(s => ({ ...s, ...patch })); setDone(false) }
  const labelOk = (settings?.label ?? '').trim().length >= 3
  const dirty = settings && saved && ['enabled', 'minToShow', 'label'].some(k => settings[k] !== saved[k])

  async function save() {
    if (!settings || saving || !labelOk) return
    setSaving(true); setError('')
    try {
      const { enabled, minToShow, label } = settings
      const r = await api.put('/admin/market/visitors', { enabled, minToShow, label: label.trim() })
      setView(r.data); setSettings(r.data.settings); setDone(true)
    } catch (e) {
      setError(e?.response?.data?.message ?? 'Enregistrement impossible.')
    } finally { setSaving(false) }
  }

  const on = !!settings?.enabled
  const today = view?.today ?? 0
  const min = settings?.minToShow ?? 50
  const visible = on && today >= min
  const days = view?.days ?? []
  const peak = Math.max(1, ...days.map(d => d.count))
  const status = !settings ? '' : !on ? 'Éteint : rien ne s’affiche sur le Market.'
    : visible ? `Affiché sur le Market : ${num(today)} ${settings.label}.`
    : `Caché pour l’instant : ${num(today)} visiteur${today > 1 ? 's' : ''} aujourd’hui, il en faut ${num(min)} pour l’afficher.`

  return (
    <div style={pageWrap}>
      {header(null)}
      <div style={pageScroll}>
        {error && <div style={{ ...glass, padding: '12px 16px', color: 'var(--danger)', fontSize: 13, marginBottom: 14 }}>{error}</div>}

        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'stretch', marginBottom: 18 }}>
          <section style={{ ...card, flex: '999 1 560px', minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '18px 20px', borderBottom: line }}>
              <span style={{ flex: 'none', width: 42, height: 42, borderRadius: 13, background: GRADIENT, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Users size={20} color="#fff" /></span>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <strong style={{ fontSize: 15, fontWeight: 800 }}>Compteur de visiteurs du jour</strong>
                <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{loading ? 'Chargement…' : status}</span>
              </div>
              {settings && (visible
                ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 99, background: '#dcfce7', color: '#166534', fontSize: 11.5, fontWeight: 700 }}>
                    <span style={{ position: 'relative', width: 7, height: 7, borderRadius: 99, background: '#16a34a' }}><span className="mg-ping" style={{ position: 'absolute', inset: 0, borderRadius: 99, background: '#16a34a' }} /></span>Affiché
                  </span>
                : <span style={{ padding: '4px 10px', borderRadius: 99, background: '#e2e8f0', color: '#475569', fontSize: 11.5, fontWeight: 700 }}>{on ? 'Caché' : 'Éteint'}</span>)}
              <button type="button" role="switch" aria-checked={on} aria-label="Afficher le compteur sur le Market" disabled={!settings} onClick={() => set({ enabled: !on })}
                style={{ width: 44, height: 26, borderRadius: 99, position: 'relative', flex: 'none', border: 'none', padding: 0, cursor: 'pointer', background: on ? '#00b4d8' : '#d5dee8', transition: 'background .2s' }}>
                <i style={{ position: 'absolute', top: 4, left: on ? 22 : 4, width: 18, height: 18, borderRadius: 99, background: '#fff', transition: 'left .2s', boxShadow: '0 1px 3px rgba(0,0,0,.2)' }} />
              </button>
            </div>

            {settings && (
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'minmax(0,1fr)' : 'minmax(0,1fr) minmax(0,1.6fr)', gap: 12, padding: '18px 20px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 14, borderRadius: 14, background: 'rgba(255,255,255,.7)', border: line }}>
                  <span style={{ fontSize: 11.5, fontWeight: 700 }}>Afficher à partir de</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button type="button" aria-label="Moins 10 visiteurs" onClick={() => set({ minToShow: Math.max(0, min - 10) })} style={stepBtn}>−</button>
                    <strong style={{ flex: 1, textAlign: 'center', fontSize: 22, fontWeight: 800, color: '#03045e', fontVariantNumeric: 'tabular-nums' }} aria-live="polite">{num(min)}</strong>
                    <button type="button" aria-label="Plus 10 visiteurs" onClick={() => set({ minToShow: Math.min(100000, min + 10) })} style={stepBtn}>+</button>
                  </div>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Visiteurs dans la journée. En dessous, le compteur reste caché.</span>
                </div>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 14, borderRadius: 14, background: 'rgba(255,255,255,.7)', border: line }}>
                  <span style={{ fontSize: 11.5, fontWeight: 700 }}>Texte à côté du chiffre</span>
                  <input type="text" value={settings.label} maxLength={60} onChange={e => set({ label: e.target.value })}
                    style={{ height: 40, padding: '0 12px', borderRadius: 10, border: `1px solid ${labelOk ? 'rgba(0,119,182,.18)' : 'var(--danger)'}`, background: '#fff', fontSize: 14, fontWeight: 600, color: '#03045e', fontFamily: 'inherit', outline: 'none' }} />
                  <span style={{ fontSize: 11, color: labelOk ? 'var(--text-muted)' : 'var(--danger)' }}>{labelOk ? `${settings.label.trim().length} / 60 caractères. Ex. : personnes sur DEM Market aujourd’hui` : '3 caractères au moins.'}</span>
                </label>
              </div>
            )}

            <div style={{ margin: '0 20px 18px', padding: '12px 14px', borderRadius: 12, background: 'rgba(255,255,255,.45)', display: 'flex', flexWrap: 'wrap', gap: '8px 18px', fontSize: 12, color: '#33506b' }}>
              <span style={{ ...lab, width: '100%' }}>Règles fixes</span>
              <span>Vrai chiffre, jamais modifié</span><span>Un visiteur compté une fois par jour</span><span>Remis à zéro à minuit</span><span>Rien de personnel enregistré</span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 12, padding: '14px 20px', borderTop: line, background: 'rgba(255,255,255,.35)', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }} role="status">
                {done ? 'Enregistré. Le Market suit dans la minute.' : 'Les changements comptent dès l’enregistrement.'}
              </span>
              <button type="button" onClick={save} disabled={!dirty || saving || !labelOk}
                style={{ padding: '10px 20px', border: 'none', borderRadius: 10, background: GRADIENT, color: '#fff', fontSize: 13, fontWeight: 700, fontFamily: 'inherit', boxShadow: '0 8px 18px -8px rgba(0,119,182,.8)', cursor: dirty && !saving && labelOk ? 'pointer' : 'default', opacity: dirty && !saving && labelOk ? 1 : 0.5 }}>
                {saving ? 'Enregistrement…' : 'Enregistrer'}
              </button>
            </div>
          </section>

          <aside style={{ flex: '1 1 320px', minWidth: 0, borderRadius: 18, overflow: 'hidden', color: '#fff', background: HERO, display: 'flex', flexDirection: 'column', gap: 16, padding: 20 }}>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.14em', color: '#48CAE4' }}>AUJOURD’HUI</span>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
              <strong style={{ fontSize: 40, fontWeight: 800, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{num(today)}</strong>
              <span style={{ fontSize: 13, color: '#C9D6F2' }}>visiteur{today > 1 ? 's' : ''}</span>
            </div>

            {/* 7 derniers jours */}
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 92 }} aria-label="Visiteurs des 7 derniers jours">
              {[...days].reverse().map((d, k) => {
                const i = days.length - 1 - k
                return (
                  <div key={d.day} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, height: '100%', justifyContent: 'flex-end' }} title={`${num(d.count)} visiteurs`}>
                    <span style={{ fontSize: 10.5, fontWeight: 700, color: '#E4ECFA', fontVariantNumeric: 'tabular-nums' }}>{d.count ? num(d.count) : ''}</span>
                    <span style={{ width: '100%', maxWidth: 26, height: `${Math.max(4, (d.count / peak) * 56)}px`, borderRadius: 7, background: i === 0 ? 'linear-gradient(180deg,#48CAE4,#00B4D8)' : 'rgba(255,255,255,.18)' }} />
                    <span style={{ fontSize: 10.5, color: i === 0 ? '#fff' : '#9FB3D9', fontWeight: i === 0 ? 700 : 500 }}>{dayLabel(d.day, i)}</span>
                  </div>
                )
              })}
            </div>

            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.14em', color: '#48CAE4', marginTop: 4 }}>SUR LE MARKET</span>
            <div style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 10, maxWidth: '100%', padding: '8px 16px 8px 10px', borderRadius: 99, background: '#fff', boxShadow: '0 12px 26px -18px rgba(0,0,0,.6)', opacity: visible ? 1 : 0.45 }}>
              <span style={{ position: 'relative', flex: 'none', width: 22, height: 22, borderRadius: 99, background: '#E8F6EC', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <span style={{ width: 8, height: 8, borderRadius: 99, background: '#16A34A' }} />
              </span>
              <span style={{ fontSize: 13, fontWeight: 600, color: '#5A6480', minWidth: 0 }}>
                <b style={{ fontSize: 15, fontWeight: 900, color: '#03045E', fontVariantNumeric: 'tabular-nums' }}>{num(today)}</b> {settings?.label ?? ''}
              </span>
            </div>
            <div style={{ marginTop: 'auto', padding: '12px 14px', borderRadius: 14, background: 'rgba(72,202,228,.14)', border: '1px solid rgba(72,202,228,.3)', fontSize: 13, lineHeight: 1.5 }}>
              {visible ? 'Les clients voient ce compteur en haut du Market, sur téléphone et sur ordinateur.' : 'Aperçu : les clients ne le voient pas encore.'}
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}
