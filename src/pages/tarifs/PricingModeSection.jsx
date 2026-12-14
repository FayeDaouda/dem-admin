import { useEffect, useState } from 'react'
import api from '../../lib/api'
import { C, card, h2, input, btnPrimary, btnSecondary, btnSoft, MODE_INFO, fmtF, errMsg } from './shared'

// ── Tarification en service (maquette lot 40, écrans 1 et 5) ────────────────
// Une seule à la fois : Dakar ville (VF3), Grille 50 zones, Prix à la distance.
// La bascule (Super) passe par une fenêtre de confirmation : avant → après,
// exemples de prix, raison gardée au journal, mot de passe du Super.

const ORDER = ['DAKAR_VILLE', 'ZONES_50', 'DISTANCE']

const badge = (on) => ({
  fontSize: 10.5, fontWeight: 800, letterSpacing: '.06em', padding: '4px 9px', borderRadius: 999,
  ...(on ? { background: '#22c55e', color: '#03250f' } : { background: '#e2e8f0', color: '#475569' }),
})

function sinceLine(since) {
  if (!since?.at) return null
  const d = new Date(since.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
  return `Depuis le ${d}${since.by ? ` · par ${since.by}` : ''}`
}

export default function PricingModeSection({ dv, canEdit }) {
  const [target, setTarget] = useState(null)
  const mode = dv.data?.mode
  if (!dv.data) return null

  return (
    <section aria-labelledby="t-service" style={card}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
        <h2 id="t-service" style={h2}>Tarification en service</h2>
        <span style={{ fontSize: 12, color: C.muted }}>Une seule à la fois · un changement ne touche que les nouvelles courses</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
        {ORDER.map(m => {
          const on = m === mode
          const info = MODE_INFO[m]
          return on ? (
            <div key={m} style={{ borderRadius: 14, padding: 16, background: `linear-gradient(135deg, ${C.navy}, ${C.blue})`, color: '#fff', display: 'flex', flexDirection: 'column', gap: 8, boxShadow: '0 10px 24px -12px rgba(3,4,94,.6)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 15, fontWeight: 800 }}>{info.title}</span>
                <span style={badge(true)}>EN SERVICE</span>
              </div>
              <span style={{ fontSize: 12.5, lineHeight: 1.5, color: C.lighter }}>{info.desc}</span>
              {sinceLine(dv.data.since) && <span style={{ fontSize: 11.5, color: C.light }}>{sinceLine(dv.data.since)}</span>}
            </div>
          ) : (
            <div key={m} style={{ borderRadius: 14, padding: 16, background: 'rgba(255,255,255,.8)', border: '1px solid rgba(0,119,182,.16)', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 15, fontWeight: 800, color: C.text }}>{info.title}</span>
                <span style={badge(false)}>ÉTEINTE</span>
              </div>
              <span style={{ fontSize: 12.5, lineHeight: 1.5, color: C.muted }}>{info.desc}</span>
              {canEdit && <button onClick={() => setTarget(m)} style={{ ...btnSoft, alignSelf: 'flex-start', marginTop: 2 }}>Mettre en service</button>}
            </div>
          )
        })}
      </div>
      {!dv.data.explicit && (
        <span style={{ fontSize: 12, color: C.amber }}>
          Aucune bascule faite depuis l’admin : l’ancienne tarification est restée en service.
        </span>
      )}
      {target && <SwitchModal current={mode} target={target} onClose={() => setTarget(null)} onDone={async () => { setTarget(null); await dv.reload() }} />}
    </section>
  )
}

function SwitchModal({ current, target, onClose, onDone }) {
  const [preview, setPreview] = useState(null)
  const [reason, setReason] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    api.get('/admin/pricing/mode/preview', { params: { mode: target } })
      .then(r => setPreview(r.data))
      .catch(e => setError(errMsg(e, 'Aperçu impossible.')))
  }, [target])

  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function confirm() {
    setBusy(true); setError('')
    try {
      await api.put('/admin/pricing/mode', { mode: target, reason, password })
      await onDone()
    } catch (e) {
      setError(errMsg(e, 'Bascule impossible.'))
    } finally { setBusy(false) }
  }

  const from = MODE_INFO[current]
  const to = MODE_INFO[target]
  const price = v => (v == null ? 'Refusé' : fmtF(v))
  const check = (tone, children) => (
    <li style={{ display: 'flex', gap: 10 }}>
      <span style={{ flex: 'none', width: 22, height: 22, borderRadius: 999, fontWeight: 800, fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', ...(tone === 'ok' ? { background: 'rgba(34,197,94,.14)', color: C.green } : { background: 'rgba(245,158,11,.16)', color: C.amber }) }}>{tone === 'ok' ? '✓' : '!'}</span>
      <span>{children}</span>
    </li>
  )

  return (
    <div role="presentation" onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(3,4,94,.35)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <section role="dialog" aria-modal="true" aria-labelledby="t-bascule" onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 620, maxHeight: '92vh', overflowY: 'auto', background: '#fff', borderRadius: 20, boxShadow: '0 24px 64px rgba(3,4,94,.30)', display: 'flex', flexDirection: 'column' }}>
        <header style={{ padding: '22px 24px 16px', background: `linear-gradient(135deg, ${C.navy}, ${C.blue})`, color: '#fff', display: 'flex', flexDirection: 'column', gap: 6, borderRadius: '20px 20px 0 0' }}>
          <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.08em', color: C.light }}>CHANGER DE TARIFICATION</span>
          <h2 id="t-bascule" style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>Mettre « {to.title.replace(' · 13 zones', '')} » en service ?</h2>
        </header>
        <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16, color: C.text }}>
          <div style={{ display: 'flex', alignItems: 'stretch', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 200px', borderRadius: 14, padding: 14, background: '#f1f7fb', border: '1px solid rgba(0,119,182,.14)', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 11, fontWeight: 800, color: C.muted, letterSpacing: '.06em' }}>AVANT</span>
              <span style={{ fontSize: 15, fontWeight: 800, color: C.navy }}>{from?.title}</span>
              <span style={{ fontSize: 12.5, color: C.muted }}>{from?.short}</span>
            </div>
            <div aria-hidden="true" style={{ alignSelf: 'center', fontSize: 22, fontWeight: 800, color: C.cyan }}>→</div>
            <div style={{ flex: '1 1 200px', borderRadius: 14, padding: 14, background: 'rgba(0,180,216,.10)', border: '1px solid rgba(0,180,216,.45)', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 11, fontWeight: 800, color: C.blue, letterSpacing: '.06em' }}>APRÈS</span>
              <span style={{ fontSize: 15, fontWeight: 800, color: C.navy }}>{to.title}</span>
              <span style={{ fontSize: 12.5, color: C.muted }}>{to.short}</span>
            </div>
          </div>
          <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 9, fontSize: 13.5, lineHeight: 1.45 }}>
            {check('ok', <>Seules les <b>nouvelles courses</b> prennent le nouveau prix.{preview ? ` Les ${preview.activeOrders} courses en cours gardent le leur.` : ''}</>)}
            {check('ok', <>{from?.title.replace(' · 13 zones', '')} est <b>gardée telle quelle</b>, repliée et éteinte. Vous pourrez la remettre en un clic.</>)}
            {target === 'DAKAR_VILLE'
              ? check('warn', <>La banlieue (Pikine, Guédiawaye, Rufisque…) <b>n’est plus livrable</b> dès la confirmation.</>)
              : current === 'DAKAR_VILLE' && check('warn', <>La banlieue (Pikine, Guédiawaye, Rufisque…) <b>redevient livrable</b> dès la confirmation.</>)}
          </ul>
          <div style={{ borderRadius: 12, background: '#f1f7fb', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 800, color: C.navy }}>Exemples avec le nouveau calcul</span>
            {!preview && !error && <span style={{ fontSize: 13, color: C.muted }}>Calcul…</span>}
            {preview?.examples.map(x => (
              <div key={x.trip} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span>{x.trip}</span>
                <span style={{ fontVariantNumeric: 'tabular-nums' }}><s style={{ color: C.muted }}>{price(x.before)}</s>&nbsp; <b>{price(x.after)}</b></span>
              </div>
            ))}
          </div>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700 }}>Raison (gardée dans le journal)
            <input value={reason} onChange={e => setReason(e.target.value)} maxLength={200} placeholder="Ex. : retour sur Dakar ville" style={{ ...input, fontSize: 14, fontWeight: 500 }} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700 }}>Votre mot de passe
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" style={{ ...input, fontSize: 14, fontWeight: 500 }} />
          </label>
          {error && <span role="alert" style={{ fontSize: 12.5, color: C.danger }}>{error}</span>}
        </div>
        <footer style={{ padding: '14px 24px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', borderTop: '1px solid #eef4f8' }}>
          <span style={{ fontSize: 12, color: C.muted }}>Super admin uniquement · mot de passe demandé</span>
          <div style={{ display: 'flex', gap: 10 }}>
            <button onClick={onClose} style={{ ...btnSecondary, fontSize: 13, padding: '11px 18px', minHeight: 44 }}>Annuler</button>
            <button onClick={confirm} disabled={busy || !reason.trim() || !password} style={{ ...btnPrimary, fontSize: 13, fontWeight: 800, padding: '11px 18px', minHeight: 44, opacity: busy || !reason.trim() || !password ? 0.6 : 1 }}>
              {busy ? 'Mise en service…' : 'Mettre en service'}
            </button>
          </div>
        </footer>
      </section>
    </div>
  )
}
