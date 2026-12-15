import { useState, useEffect, useCallback } from 'react'
import api from '../../lib/api'
import { glassInput } from '../../lib/glassStyles'

// Fiche coursier › Passe : coursier DEM (pas de passe) ou externe (passe en
// cours, historique, jours offerts). Serveur : GET /admin/drivers/:id/pass,
// PATCH /admin/drivers/:id/dem-courier, POST /admin/drivers/:id/gift-forfait.

const PLAN_LABELS = { DAY: 'Passe 1 jour', TEN_DAYS: 'Passe 10 jours', MONTH: 'Passe 1 mois', GIFT: 'Offert' }
const METHOD_LABELS = { WALLET: 'Portefeuille', WAVE: 'Wave', ORANGE_MONEY: 'Orange Money', GIFT: 'Offert' }
const F = n => `${Math.round(Number(n) || 0).toLocaleString('fr-FR').replace(/\u202f/g, ' ')} F`
const day = v => new Date(v).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })
const until = v => {
  const d = new Date(v)
  const now = new Date()
  const tomorrow = new Date(now); tomorrow.setDate(now.getDate() + 1)
  const h = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ')
  if (d.toDateString() === now.toDateString()) return `aujourd’hui ${h}`
  if (d.toDateString() === tomorrow.toDateString()) return `demain ${h}`
  return `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} · ${h}`
}
const left = v => {
  const ms = new Date(v) - Date.now()
  if (ms <= 0) return 'terminé'
  const h = Math.floor(ms / 3600000)
  return h >= 48 ? `${Math.floor(h / 24)} jours restants` : h >= 1 ? `${h} h ${String(Math.floor((ms % 3600000) / 60000)).padStart(2, '0')} restantes` : `${Math.ceil(ms / 60000)} min restantes`
}
const errText = e => e?.response?.data?.message ?? 'Erreur, réessayez.'

const chip = on => ({ padding: '5px 11px', borderRadius: 9, fontSize: 12, fontWeight: 700, cursor: 'pointer', border: `1px solid ${on ? '#00B4D8' : 'var(--border)'}`, background: on ? '#E0F7FB' : 'transparent', color: on ? '#065A70' : 'inherit' })
const action = { padding: '6px 12px', borderRadius: 9, fontSize: 12, fontWeight: 700, cursor: 'pointer', border: '1px solid var(--border)', background: 'transparent', color: 'inherit' }
const primary = { ...action, border: 'none', background: 'linear-gradient(135deg,#22D3EE,#00B4D8 55%,#0EA5C6)', color: '#101828' }

export default function DriverPassSection(props) {
  const { driver, Section, canGift, canDem, onAction } = props
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(null) // 'gift' | 'dem'
  const [days, setDays] = useState(1)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [localError, setLocalError] = useState('')
  const first = String(driver.name ?? '').trim().split(/\s+/)[0] || 'ce coursier'

  const load = useCallback(() => {
    api.get(`/admin/drivers/${driver.id}/pass`)
      .then(r => { setData(r.data); setError('') })
      .catch(e => setError(errText(e)))
  }, [driver.id])
  useEffect(() => { load() }, [load])

  function toggle(k) { setOpen(o => (o === k ? null : k)); setReason(''); setLocalError('') }

  async function confirm() {
    const why = reason.trim()
    if (open === 'gift' && !why) { setLocalError('Le motif est obligatoire : le coursier le lit.'); return }
    setBusy(true); setLocalError('')
    const ok = open === 'gift'
      ? await onAction(() => api.post(`/admin/drivers/${driver.id}/gift-forfait`, { days, reason: why }), `${days} jour${days > 1 ? 's' : ''} offert${days > 1 ? 's' : ''} à ${first}.`)
      : await onAction(() => api.patch(`/admin/drivers/${driver.id}/dem-courier`, { enabled: data.exemptReason !== 'DEM_COURIER', reason: why || undefined }),
        data.exemptReason === 'DEM_COURIER' ? `${first} est maintenant coursier externe.` : `${first} est maintenant coursier DEM.`)
    setBusy(false)
    if (ok) { setOpen(null); setReason(''); load() }
  }

  if (!data) {
    return <Section title="Passe"><span style={{ fontSize: 13, color: error ? '#dc2626' : 'var(--text-muted)' }}>{error || 'Chargement…'}</span></Section>
  }

  const dem = data.type === 'DEM'
  const pass = data.pass
  const typeChip = (
    <span style={{ fontSize: 11, padding: '2px 9px', borderRadius: 8, fontWeight: 800, background: dem ? 'linear-gradient(135deg,#E0F7FB,#CFF4FA)' : 'rgba(245,158,11,.12)', color: dem ? '#065A70' : '#B45309' }}>
      {dem ? 'Coursier DEM' : 'Externe'}
    </span>
  )

  return (
    <Section title="Passe">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
        <div>{typeChip}</div>

        {dem ? (
          <div style={{ borderRadius: 12, background: 'rgba(0,180,216,.07)', padding: '10px 12px', lineHeight: 1.5 }}>
            {data.exemptReason === 'DEM_FLEET'
              ? <>Passe inclus : {first} fait partie de la flotte DEM <strong>{data.fleetName ?? ''}</strong>. Pour changer, retirez la flotte des flottes DEM (Tarifs et zones › Pass coursiers), ou sortez {first} de la flotte.</>
              : <>Passe inclus : {first} est désigné coursier DEM.</>}
          </div>
        ) : (
          <div style={{ borderRadius: 12, padding: '10px 12px', background: pass ? 'rgba(34,197,94,.08)' : 'rgba(239,68,68,.06)' }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.5px', color: pass ? '#15803d' : '#dc2626' }}>{pass ? (pass.gift ? 'JOURS OFFERTS' : 'PASSE VALIDE') : 'PAS DE PASSE'}</div>
            {pass ? (<>
              <div style={{ fontSize: 15, fontWeight: 800 }}>Jusqu’à {until(pass.expiresAt)}</div>
              <div style={{ color: 'var(--text-muted)' }}>{left(pass.expiresAt)} · {PLAN_LABELS[pass.plan] ?? 'Passe'}{pass.method ? ` · ${METHOD_LABELS[pass.method] ?? pass.method}` : ''}</div>
            </>) : (
              <div style={{ color: 'var(--text-muted)' }}>
                {data.lastPass ? `Dernier passe terminé le ${day(data.lastPass.endedAt)} · ${data.lastPass.courses} course${data.lastPass.courses > 1 ? 's' : ''} pendant ce passe.` : 'Aucun passe acheté.'}
              </div>
            )}
            {!data.required && <div style={{ marginTop: 4, fontSize: 12, color: '#B45309' }}>Passe obligatoire éteint : reçoit des courses sans passe.</div>}
          </div>
        )}

        {!dem && (
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--text-muted)' }}>Passes ce mois</span>
            <strong>{data.month.count} · {F(data.month.amount)}</strong>
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {canGift && !dem && <button type="button" style={action} onClick={() => toggle('gift')}>Offrir des jours</button>}
          {canDem && data.exemptReason !== 'DEM_FLEET' && (
            <button type="button" style={action} onClick={() => toggle('dem')}>{dem ? 'Repasser en externe' : 'Désigner coursier DEM'}</button>
          )}
        </div>

        {open && (
          <div style={{ background: 'var(--surface2)', borderRadius: 10, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontWeight: 700 }}>
              {open === 'gift' ? `Offrir des jours à ${first}`
                : dem ? `Repasser ${first} en externe ? Il lui faudra un passe pour recevoir des courses.`
                : `Désigner ${first} coursier DEM ? Il ne paiera plus de passe, dès maintenant.`}
            </div>
            {open === 'gift' && (
              <div style={{ display: 'flex', gap: 6 }}>
                {[1, 3, 7].map(v => <button type="button" key={v} style={chip(days === v)} onClick={() => setDays(v)}>{v} jour{v > 1 ? 's' : ''}</button>)}
              </div>
            )}
            <input value={reason} maxLength={160} onChange={e => { setReason(e.target.value); setLocalError('') }}
              placeholder={open === 'gift' ? 'Motif (obligatoire), lu par le coursier' : 'Motif (gardé dans le journal)'} style={glassInput} />
            {open === 'gift' && <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Les jours s’ajoutent après le passe en cours. {first} reçoit une notification.</div>}
            {localError && <div style={{ fontSize: 12, color: '#dc2626', fontWeight: 600 }}>{localError}</div>}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" style={action} onClick={() => toggle(open)} disabled={busy}>Retour</button>
              <button type="button" style={primary} onClick={confirm} disabled={busy}>
                {busy ? 'En cours…' : open === 'gift' ? `Offrir ${days} jour${days > 1 ? 's' : ''}` : 'Confirmer'}
              </button>
            </div>
          </div>
        )}

        {!dem && data.history?.length > 0 && (
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '.5px', textTransform: 'uppercase', margin: '4px 0 6px' }}>Historique</div>
            {data.history.map(h => (
              <div key={h.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '5px 0', borderTop: '1px solid var(--border)' }}>
                <span>
                  {day(h.startsAt ?? h.activatedAt)}{(h.days ?? 1) > 1 ? ` → ${day(h.expiresAt)}` : ''} · {h.plan === 'GIFT' ? `Offert${h.giftReason ? ` (${h.giftReason})` : ''}` : `${PLAN_LABELS[h.plan ?? 'DAY']} · ${METHOD_LABELS[h.method] ?? 'Portefeuille'}`}
                </span>
                <strong>{F(h.amount)}</strong>
              </div>
            ))}
          </div>
        )}
      </div>
    </Section>
  )
}
