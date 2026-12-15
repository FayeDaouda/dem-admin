import { useState, useEffect } from 'react'
import { Wrench, X } from 'lucide-react'
import api from '../lib/api'

// Admin › DEM Market : mode maintenance (Super seul). Allumé, dem.sn/market
// affiche une page de maintenance (titre, message, retour prévu) et le
// serveur refuse la navigation et les nouvelles commandes du Market ; le
// suivi des commandes passées reste ouvert. Serveur : GET/PUT
// /admin/market/maintenance (market/market.maintenance.js).

const GRADIENT = 'linear-gradient(135deg,#00B4D8,#0077B6)'
const AMBER = '#B45309'
const lab = { fontSize: 10, color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '.5px', textTransform: 'uppercase', display: 'block', marginBottom: 6 }
const field = { width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 10, border: '1px solid rgba(0,119,182,.18)', background: '#fff', fontSize: 13.5, fontWeight: 600, color: '#03045e', fontFamily: 'inherit', outline: 'none' }
const btn = { padding: '9px 16px', borderRadius: 'var(--radius-sm)', fontSize: 13, fontWeight: 700, border: 'none', display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }

// <input type="datetime-local"> ↔ ISO (heure de Dakar = UTC)
const toLocal = iso => (iso ? new Date(iso).toISOString().slice(0, 16) : '')
const fromLocal = v => (v ? new Date(`${v}:00Z`).toISOString() : null)
const fmt = iso => new Date(iso).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })

/** Bouton de l'en-tête (Super) : ouvre la fenêtre. */
export function MaintenanceButton({ settings, onOpen }) {
  if (!settings) return null
  const on = !!settings.enabled
  return (
    <button type="button" onClick={onOpen}
      style={{ ...btn, background: on ? AMBER : 'rgba(255,255,255,.7)', color: on ? '#fff' : '#0077b6', border: on ? 'none' : '1px solid rgba(0,119,182,.15)' }}>
      <Wrench size={14} /> {on ? 'En maintenance' : 'Maintenance'}
    </button>
  )
}

/** Bandeau sur toutes les pages du Market quand il est en maintenance. */
export function MaintenanceBanner({ settings, onOpen }) {
  if (!settings?.enabled) return null
  return (
    <div role="status" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', margin: '0 0 14px', borderRadius: 14, background: '#FFF4E5', border: '1px solid #F3DDBD', color: '#7A3E00', flexWrap: 'wrap' }}>
      <Wrench size={18} color={AMBER} />
      <span style={{ flex: 1, minWidth: 220, fontSize: 13 }}>
        <strong>dem.sn/market est en maintenance.</strong> Les visiteurs voient la page de maintenance{settings.until ? `, retour prévu ${fmt(settings.until)}` : ''}. Les commandes en cours continuent.
      </span>
      <button type="button" onClick={onOpen} style={{ ...btn, background: AMBER, color: '#fff' }}>Rouvrir ou modifier</button>
    </div>
  )
}

export function MaintenanceDialog({ settings, onClose, onSaved }) {
  const [form, setForm] = useState({ enabled: settings.enabled, title: settings.title, message: settings.message, until: toLocal(settings.until) })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = patch => setForm(f => ({ ...f, ...patch }))
  const ok = form.title.trim().length >= 3 && form.message.trim().length >= 3
  useEffect(() => {
    const k = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])

  async function save(enabled) {
    if (!ok || busy) return
    setBusy(true); setErr('')
    try {
      const r = await api.put('/admin/market/maintenance', { enabled, title: form.title.trim(), message: form.message.trim(), until: fromLocal(form.until) })
      onSaved(r.data.settings)
    } catch (e) {
      setErr(e?.response?.data?.message ?? 'Enregistrement impossible.')
      setBusy(false)
    }
  }

  const wasOn = settings.enabled
  return (
    <div role="dialog" aria-modal="true" aria-label="Mode maintenance du Market" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}
      style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(3,4,94,.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ width: 560, maxWidth: '100%', maxHeight: '92vh', overflowY: 'auto', background: '#fff', borderRadius: 18, boxShadow: '0 30px 60px -20px rgba(3,4,94,.5)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '18px 20px', borderBottom: '1px solid rgba(0,119,182,.10)' }}>
          <span style={{ width: 40, height: 40, borderRadius: 12, background: wasOn ? AMBER : GRADIENT, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><Wrench size={19} color="#fff" /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <strong style={{ fontSize: 15.5, fontWeight: 800, color: '#03045e' }}>Mode maintenance</strong>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{wasOn ? 'Le Market est fermé : les visiteurs voient la page ci-dessous.' : 'Le Market est ouvert.'}</div>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" style={{ border: 'none', background: '#EEF3F8', borderRadius: 99, width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><X size={15} /></button>
        </div>

        <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <label>
            <span style={lab}>Titre</span>
            <input style={field} value={form.title} maxLength={70} onChange={e => set({ title: e.target.value })} />
          </label>
          <label>
            <span style={lab}>Message aux visiteurs</span>
            <textarea style={{ ...field, resize: 'vertical', minHeight: 72, lineHeight: 1.5 }} value={form.message} maxLength={240} onChange={e => set({ message: e.target.value })} />
          </label>
          <label>
            <span style={lab}>Retour prévu (facultatif, heure de Dakar)</span>
            <span style={{ display: 'flex', gap: 8 }}>
              <input type="datetime-local" style={{ ...field, flex: 1 }} value={form.until} onChange={e => set({ until: e.target.value })} />
              {form.until && <button type="button" onClick={() => set({ until: '' })} style={{ ...btn, background: '#EEF3F8', color: 'var(--text-muted)' }}>Effacer</button>}
            </span>
          </label>

          {/* Aperçu de la page */}
          <div style={{ borderRadius: 16, padding: '18px 16px', textAlign: 'center', background: 'radial-gradient(120% 70% at 50% -10%, #DDF3FA 0%, #F5FAFC 60%)', border: '1px solid #E3EAF2' }}>
            <span style={{ ...lab, marginBottom: 8 }}>Aperçu</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 24, padding: '0 10px', borderRadius: 99, background: '#EEF7FB', color: '#0077B6', fontSize: 11, fontWeight: 800 }}>
              <span style={{ width: 7, height: 7, borderRadius: 99, background: '#00B4D8' }} />Maintenance en cours
            </span>
            <div style={{ marginTop: 8, fontSize: 19, fontWeight: 900, fontStyle: 'italic', color: '#03045e', lineHeight: 1.2 }}>{form.title || '—'}</div>
            <div style={{ marginTop: 6, fontSize: 12.5, color: '#5A6480', lineHeight: 1.5 }}>{form.message || '—'}</div>
            {form.until && <div style={{ marginTop: 8, fontSize: 12, fontWeight: 700, color: '#0077B6' }}>Retour prévu {fmt(fromLocal(form.until))}</div>}
          </div>

          <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
            Pendant la maintenance : accueil, recherche, Autour de moi et nouvelles commandes du Market fermés. Le suivi des commandes déjà passées reste ouvert, et les boutiques des Pro (lien de commande) ne sont pas touchées.
          </div>
          {err && <div style={{ color: 'var(--danger)', fontSize: 12.5 }}>{err}</div>}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, padding: '14px 20px', borderTop: '1px solid rgba(0,119,182,.10)', background: 'rgba(245,250,252,.8)', flexWrap: 'wrap' }}>
          <button type="button" onClick={onClose} disabled={busy} style={{ ...btn, background: '#EEF3F8', color: 'var(--text-muted)' }}>Annuler</button>
          {wasOn && <button type="button" onClick={() => save(true)} disabled={!ok || busy} style={{ ...btn, background: '#fff', color: '#0077b6', border: '1px solid rgba(0,119,182,.2)', opacity: ok && !busy ? 1 : 0.5 }}>Enregistrer le texte</button>}
          {wasOn
            ? <button type="button" onClick={() => save(false)} disabled={!ok || busy} style={{ ...btn, background: GRADIENT, color: '#fff', opacity: ok && !busy ? 1 : 0.5 }}>{busy ? 'En cours…' : 'Rouvrir le Market'}</button>
            : <button type="button" onClick={() => save(true)} disabled={!ok || busy} style={{ ...btn, background: AMBER, color: '#fff', opacity: ok && !busy ? 1 : 0.5 }}>{busy ? 'En cours…' : 'Mettre en maintenance'}</button>}
        </div>
      </div>
    </div>
  )
}
