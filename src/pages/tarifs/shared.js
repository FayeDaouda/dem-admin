import { useCallback, useEffect, useMemo, useState } from 'react'
import api from '../../lib/api'

// ── Tarification « Dakar ville » (VF3) — partagé par les onglets de Tarifs ──
// Serveur : dem-backend src/modules/pricing/dakar-ville.js, routes
// /admin/pricing/*. Chaque onglet charge les réglages, modifie sa partie et
// renvoie l'ensemble (PUT /admin/pricing/dakar-ville).

export const C = {
  navy: '#03045e', blue: '#0077b6', cyan: '#00b4d8', text: '#0f2942', muted: '#5a7a96',
  light: '#9fe3f2', lighter: '#d6f4fb', danger: '#b42318', amber: '#b45309', green: '#15803d',
}

export const card = {
  background: 'rgba(255,255,255,.7)', border: '1px solid rgba(255,255,255,.9)', borderRadius: 16,
  boxShadow: '0 8px 32px rgba(0,119,182,.10)', padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 14,
  marginBottom: 18,
}
export const navyCard = { borderRadius: 14, padding: 16, background: `linear-gradient(135deg, ${C.navy}, ${C.blue})`, color: '#fff', display: 'flex', flexDirection: 'column', gap: 8 }
export const h2 = { margin: 0, fontSize: 16, fontWeight: 800, color: C.navy }
export const h3 = { margin: 0, fontSize: 13, fontWeight: 800, letterSpacing: '.04em', textTransform: 'uppercase', color: C.blue }
export const sub = { fontSize: 12.5, color: C.muted }
export const input = { font: 'inherit', fontSize: 15, fontWeight: 700, padding: '9px 10px', borderRadius: 10, border: '1px solid rgba(0,119,182,.25)', background: '#fff', color: C.text, boxSizing: 'border-box' }
export const btnPrimary = { font: 'inherit', fontSize: 12.5, fontWeight: 700, color: '#fff', background: `linear-gradient(135deg, ${C.cyan}, ${C.blue})`, border: 0, borderRadius: 10, padding: '9px 16px', minHeight: 40, cursor: 'pointer' }
export const btnSecondary = { font: 'inherit', fontSize: 12.5, fontWeight: 700, color: C.blue, background: '#fff', border: '1px solid rgba(0,119,182,.25)', borderRadius: 10, padding: '9px 14px', minHeight: 40, cursor: 'pointer' }
export const btnSoft = { font: 'inherit', fontSize: 12.5, fontWeight: 700, color: C.blue, background: 'rgba(0,180,216,.10)', border: '1px solid rgba(0,180,216,.35)', borderRadius: 10, padding: '8px 12px', minHeight: 36, cursor: 'pointer' }
export const pill = (tone) => ({
  fontSize: 11.5, fontWeight: 800, padding: '3px 10px', borderRadius: 999,
  ...(tone === 'ok' ? { color: C.green, background: 'rgba(34,197,94,.12)' }
    : tone === 'warn' ? { color: C.amber, background: 'rgba(245,158,11,.16)' }
      : tone === 'ko' ? { color: C.danger, background: '#fff5f4' }
        : { color: C.blue, background: 'rgba(0,180,216,.12)' }),
})

export const fmtF = (n) => (n == null ? '—' : `${Math.round(n).toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ')} F`)
export const fmtNum = (n) => Math.round(n).toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ')
export const fmtKm = (n) => (n == null ? '—' : `${String(Math.round(n * 10) / 10).replace('.', ',')} km`)

// Couleurs des paliers de la grille (maquette lot 40)
export const TIERS = [900, 1100, 1400, 1700, 2000, 2300, 2600]
const TONE = { 900: ['#ffffff', C.navy], 1100: ['#e6f8fc', C.navy], 1400: ['#bdebf5', C.navy], 1700: ['#7fd8ec', C.navy], 2000: ['#1aa6cc', '#fff'], 2300: ['#0077b6', '#fff'], 2600: ['#03045e', '#fff'] }
export function toneOf(v) {
  const t = TIERS.reduce((best, x) => (Math.abs(x - v) < Math.abs(best - v) ? x : best), TIERS[0])
  return TONE[t]
}

// Couleurs des 13 zones sur la carte (carte VF3 de Dave)
export const ZONE_COLORS = ['#4ba9c6', '#6bc6e0', '#a0dceb', '#3173ad', '#07135a', '#37509a', '#d2eef6', '#8ab6e0', '#5f6bb5', '#4294c2', '#4a78c9', '#2f5c96', '#728ccc']
export const ZONE_DARK = [true, true, false, true, true, true, false, false, true, true, true, true, true]

export const MODE_INFO = {
  DAKAR_VILLE: { title: 'Dakar ville · 13 zones', desc: 'Grille VF3 de 900 à 2 600 F, tout compris. Hors des 13 zones, la course est refusée.', short: '900 à 2 600 F · hors zone refusée' },
  ZONES_50: { title: 'Grille 50 zones', desc: 'Ancienne grille : Dakar et banlieue (Pikine, Guédiawaye, Keur Massar, Rufisque).', short: 'Dakar + banlieue' },
  DISTANCE: { title: 'Prix à la distance', desc: 'Ancien calcul : prix de base + prix par km, distance par la route.', short: 'Prix de base + prix par km' },
}

const _round50 = (n) => Math.round(n / 50) * 50

/** Ajout d'un type de course (même règle que le serveur). */
export function typeAdd(cfg, base) {
  if (!cfg || cfg.type === 'GRID') return 0
  let add = cfg.type === 'FIXED' ? Number(cfg.amount) || 0 : _round50((base * (Number(cfg.percent) || 0)) / 100)
  if (cfg.cap != null && cfg.cap !== '') add = Math.min(add, Number(cfg.cap))
  return Math.max(0, add)
}

/** Supplément de pointe sur un prix (créneau supposé actif). */
export function peakAdd(peak, price) {
  if (!peak?.enabled) return 0
  return peak.type === 'FIXED' ? Number(peak.amount) || 0 : _round50((price * (Number(peak.percent) || 0)) / 100)
}

export const errMsg = (e, fallback = 'Une erreur est survenue.') => e?.response?.data?.message ?? fallback

/**
 * Réglages Dakar ville : { data (réponse complète), saved, draft, setDraft,
 * save(patch?), reset(), reload(), loading, error, saving, notice }.
 */
export function useDakarVille() {
  const [data, setData] = useState(null)
  const [draft, setDraft] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')

  const apply = useCallback((d) => {
    setData(d)
    setDraft(JSON.parse(JSON.stringify(d.settings)))
  }, [])

  const reload = useCallback(async () => {
    try { apply((await api.get('/admin/pricing/dakar-ville')).data); setError('') } catch (e) { setError(errMsg(e, 'Chargement impossible.')) }
  }, [apply])

  useEffect(() => { reload() }, [reload])

  const save = useCallback(async (extra = {}) => {
    setSaving(true); setError(''); setNotice('')
    try {
      const { data: d } = await api.put('/admin/pricing/dakar-ville', { ...draft, ...extra })
      apply(d)
      setNotice(d.message ?? 'Enregistré.')
      setTimeout(() => setNotice(''), 3000)
      return true
    } catch (e) {
      setError(errMsg(e, 'Enregistrement impossible.'))
      return false
    } finally { setSaving(false) }
  }, [draft, apply])

  const reset = useCallback(async () => {
    setSaving(true); setError('')
    try { apply((await api.post('/admin/pricing/dakar-ville/reset')).data) } catch (e) { setError(errMsg(e)) } finally { setSaving(false) }
  }, [apply])

  const cancel = useCallback(() => { if (data) setDraft(JSON.parse(JSON.stringify(data.settings))) }, [data])

  const saved = data?.settings ?? null
  return useMemo(() => ({ data, saved, draft, setDraft, save, reset, cancel, reload, loading: !data && !error, error, saving, notice }),
    [data, saved, draft, save, reset, cancel, reload, error, saving, notice])
}

export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
