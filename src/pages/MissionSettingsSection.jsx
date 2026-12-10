import { useState, useEffect, useCallback } from 'react'
import { ShoppingBag, Save } from 'lucide-react'
import api from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { glass, glassInput } from '../lib/glassStyles'

// Mission « On récupère pour vous » (page Tarifs) — le coursier récupère au
// nom du client une commande déjà payée chez un tiers (resto, fleuriste,
// mairie…) puis la livre. Forfait ajouté au prix de la course et supplément
// d'attente pour les documents (au-delà de 10 min, jusqu'à 30 min) : les deux
// reviennent au coursier, figurent dans le prix garanti avant de commander.
// Endpoints /admin/mission-settings (lecture SUPER/FINANCE/AE, réglage SUPER),
// voir dem-backend orders/mission.js.
export default function MissionSettingsSection() {
  const { user } = useAuth()
  const isSuper = !user?.adminRole || user.adminRole === 'SUPER'

  const [data, setData] = useState(null)
  const [draft, setDraft] = useState({ enabled: true, fee: '500', extraWaitFee: '500', roundTripDiscountPct: '15' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [confirming, setConfirming] = useState(false)

  const apply = d => { setData(d); setDraft({ enabled: d.enabled, fee: String(d.fee), extraWaitFee: String(d.extraWaitFee), roundTripDiscountPct: String(d.roundTripDiscountPct ?? 15) }) }
  const load = useCallback(async () => {
    try { apply((await api.get('/admin/mission-settings')).data) } catch (e) {
      if (e.response?.status !== 404) setError(e.response?.data?.message ?? 'Erreur.')
    }
  }, [])
  useEffect(() => { load() }, [load])

  if (!data) return error ? <p style={{ color: '#dc2626', fontSize: 12 }}>{error}</p> : null

  const fee = Number(draft.fee)
  const extra = Number(draft.extraWaitFee)
  const ok = n => Number.isInteger(n) && n >= 0 && n <= 10000
  const pct = Number(draft.roundTripDiscountPct)
  const pctOk = Number.isInteger(pct) && pct >= 0 && pct <= 50
  const valid = ok(fee) && ok(extra) && pctOk
  const changed = draft.enabled !== data.enabled || fee !== data.fee || extra !== data.extraWaitFee || pct !== (data.roundTripDiscountPct ?? 15)

  async function save() {
    setBusy(true); setError(''); setSaved(false)
    try {
      apply((await api.put('/admin/mission-settings', { enabled: draft.enabled, fee, extraWaitFee: extra, roundTripDiscountPct: pct })).data)
      setSaved(true); setConfirming(false)
    } catch (e) { setError(e.response?.data?.message ?? 'Erreur.') }
    finally { setBusy(false) }
  }

  const field = (key, label, help, { unit = 'F', prefix = '+', max = 10000, step = 50 } = {}) => (
    <label style={{ fontSize: 12, fontWeight: 600 }}>
      {label}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
        {prefix && <span style={{ color: 'var(--text-muted)' }}>{prefix}</span>}
        <input
          type="number" min={0} max={max} step={step} value={draft[key]} disabled={!isSuper || busy}
          onChange={e => { setDraft(d => ({ ...d, [key]: e.target.value })); setSaved(false) }}
          aria-label={unit === '%' ? `${label} en pourcentage` : `${label} en francs CFA`}
          style={{ ...glassInput, width: 110, fontSize: 14, fontWeight: 600 }}
        />
        <span style={{ color: 'var(--text-muted)' }}>{unit}</span>
      </div>
      <span style={{ display: 'block', color: 'var(--text-muted)', fontWeight: 500, fontSize: 11, marginTop: 4 }}>{help}</span>
    </label>
  )

  return (
    <div style={{ ...glass, padding: '18px 20px', marginBottom: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 6 }}>
        <h2 style={{ fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
          <ShoppingBag size={16} /> Mission · on récupère pour vous
        </h2>
        <span style={{ fontSize: 11, fontWeight: 700, padding: '4px 10px', borderRadius: 999, background: data.enabled ? 'rgba(22,163,74,.12)' : 'rgba(100,116,139,.12)', color: data.enabled ? '#16a34a' : '#64748b' }}>
          {data.enabled ? 'OUVERTE AUX CLIENTS' : 'FERMÉE'}
        </span>
      </div>
      <p style={{ color: 'var(--text-muted)', fontSize: 12, marginBottom: 14, maxWidth: 720 }}>
        Le coursier récupère au nom du client une commande <b>déjà payée</b> (repas, fleurs, documents…) puis la livre.
        Le forfait s'ajoute au prix de la course et <b>revient entièrement au coursier</b>, comme le supplément d'attente
        des documents (au-delà des {data.freeWaitMin} min offertes, jusqu'à 30 min). <b>Aller-retour</b> : le coursier
        dépose, fait signer ou attend à une étape puis revient ; prix aller + retour moins la remise. Les deux figurent dans le prix garanti
        avant de commander. Un changement ne touche que les nouvelles missions.
      </p>

      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <label style={{ fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8, marginTop: 18 }}>
          <input type="checkbox" checked={draft.enabled} disabled={!isSuper || busy}
            onChange={e => { setDraft(d => ({ ...d, enabled: e.target.checked })); setSaved(false) }} />
          Mission ouverte dans l'app client
        </label>
        {field('fee', 'Forfait Mission', 'Ajouté à chaque mission')}
        {field('extraWaitFee', 'Attente jusqu’à 30 min', 'Documents et étape d’un aller-retour : au-delà de 10 min')}
        {field('roundTripDiscountPct', 'Remise aller-retour', 'Sur la somme aller + retour', { unit: '%', prefix: '−', max: 50, step: 1 })}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 14 }}>
        {isSuper && changed && !confirming && (
          <button onClick={() => setConfirming(true)} disabled={busy || !valid} style={{ ...btn('var(--primary)', busy || !valid), marginLeft: 'auto' }}>
            <Save size={14} /> Enregistrer
          </button>
        )}
        {saved && !changed && <span style={{ color: 'var(--success, #16a34a)', fontSize: 12, marginLeft: 'auto' }}>Enregistré.</span>}
      </div>

      {confirming && changed && (
        <div style={{ marginTop: 12, background: 'var(--surface2)', borderRadius: 10, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 13, fontWeight: 600, flex: 1 }}>
            {draft.enabled ? 'Mission ouverte' : 'Mission fermée'} · forfait +{(fee || 0).toLocaleString('fr-FR')} F · attente longue +{(extra || 0).toLocaleString('fr-FR')} F · aller-retour −{pct || 0} % ?
          </span>
          <button onClick={() => setConfirming(false)} disabled={busy} style={{ ...btn('transparent', busy), color: 'var(--text-muted)', border: '1px solid rgba(0,119,182,.25)' }}>Retour</button>
          <button onClick={save} disabled={busy || !valid} style={btn('var(--primary)', busy || !valid)}>{busy ? '…' : 'Confirmer'}</button>
        </div>
      )}
      {!isSuper && <p style={{ color: 'var(--text-muted)', fontSize: 11.5, marginTop: 10 }}>Seul le super admin peut modifier ces réglages.</p>}
      {!valid && <p style={{ color: '#dc2626', fontSize: 12, marginTop: 8 }}>Chaque montant : un nombre entier entre 0 et 10 000 F ; la remise : entre 0 et 50 %.</p>}
      {error && <p style={{ color: '#dc2626', fontSize: 12, marginTop: 8 }}>{error}</p>}
    </div>
  )
}

function btn(color, disabled) {
  return {
    display: 'flex', alignItems: 'center', gap: 6, padding: '9px 16px', borderRadius: 10, border: 'none',
    background: color, color: '#fff', fontWeight: 600, fontSize: 13,
    cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.55 : 1,
  }
}
