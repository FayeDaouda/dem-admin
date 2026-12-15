import { useState, useEffect, useCallback, useMemo } from 'react'
import { Tag, Plus, X } from 'lucide-react'
import api from '../../lib/api'
import { glass, glassInput } from '../../lib/glassStyles'
import { formatF, formatCount } from '../../lib/format'
import { planLabel, PLAN_COLORS } from './labels'

// ── Promotions sur le prix des offres DEM Pro ─────────────────────────────────
// Pourcentage (−20 %) ou montant en moins (−1 000 F), sur les offres et
// formules cochées, pour tous les comptes, entre deux dates. Le prix normal
// des offres ne change pas ; deux promos en même temps : le prix le plus bas.
// Lecture : Super + Finance ; création et arrêt : Super.
// Serveur : admin.dem-pro-promos.service.js, application dem_pro.promos.js.

const PLANS = ['STARTER', 'BUSINESS', 'PREMIUM']
const PERIODS = [['WEEK', 'Semaine'], ['MONTH', 'Mois']]
const MIN_PRICE = 100
const STATES = {
  ACTIVE:    { label: 'En cours',    color: 'var(--success)' },
  SCHEDULED: { label: 'Programmée',  color: '#0ea5e9' },
  ENDED:     { label: 'Terminée',    color: 'var(--text-muted)' },
  STOPPED:   { label: 'Arrêtée',     color: 'var(--text-muted)' },
}

const pad = (n) => String(n).padStart(2, '0')
// Valeur d'un <input type="datetime-local"> à l'heure locale
const localInput = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
const shortDate = (v) => new Date(v).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

function applyPromo(list, kind, value) {
  const price = kind === 'PERCENT' ? Math.round(list * (100 - value) / 100) : list - value
  return Math.max(MIN_PRICE, Math.min(list, price))
}

const reductionLabel = (p) => p.kind === 'PERCENT' ? `−${p.value} %` : `−${formatF(p.value)}`

function emptyForm() {
  const end = new Date()
  end.setDate(end.getDate() + 7)
  end.setHours(23, 59, 0, 0)
  return {
    name: '', kind: 'PERCENT', value: 20,
    plans: ['STARTER', 'BUSINESS', 'PREMIUM'], periods: ['WEEK', 'MONTH'],
    startsAt: localInput(new Date()), endsAt: localInput(end),
  }
}

export default function PromosSection({ isSuper }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState(null)        // null = formulaire fermé
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [stopping, setStopping] = useState(null) // id en attente de confirmation

  const load = useCallback(() => {
    api.get('/admin/dem-pro-promos')
      .then(r => { setData(r.data); setError('') })
      .catch(e => setError(e.response?.data?.message ?? 'Erreur de chargement.'))
  }, [])
  useEffect(() => { load() }, [load])

  const prices = useMemo(() => new Map((data?.prices ?? []).map(p => [p.plan, p])), [data])

  const toggle = (key, v) => setForm(f => ({
    ...f, [key]: f[key].includes(v) ? f[key].filter(x => x !== v) : [...f[key], v],
  }))

  const submit = async (e) => {
    e.preventDefault()
    setSaving(true); setFormError('')
    try {
      await api.post('/admin/dem-pro-promos', {
        ...form,
        value: Number(form.value),
        startsAt: new Date(form.startsAt).toISOString(),
        endsAt: new Date(form.endsAt).toISOString(),
      })
      setForm(null)
      load()
    } catch (err) {
      setFormError(err.response?.data?.message ?? 'La promotion n\'a pas pu être créée.')
    } finally { setSaving(false) }
  }

  const stop = async (id) => {
    try {
      await api.post(`/admin/dem-pro-promos/${id}/stop`)
      setStopping(null)
      load()
    } catch (err) {
      setError(err.response?.data?.message ?? 'La promotion n\'a pas pu être arrêtée.')
    }
  }

  const promos = data?.promos ?? []
  const value = Number(form?.value)

  return (
    <div style={{ ...glass, padding: '16px 18px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <Tag size={16} color="var(--primary)" />
        <h3 style={{ fontSize: 14, fontWeight: 700, margin: 0 }}>Promotions sur les offres</h3>
        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          Prix barré et prix promo dans l'app et sur pro.dem.sn, appliqués au paiement. Le prix normal ne change pas.
        </span>
        {isSuper && !form && (
          <button type="button" onClick={() => { setForm(emptyForm()); setFormError('') }} style={{ ...btn(true), marginLeft: 'auto' }}>
            <Plus size={14} /> Nouvelle promotion
          </button>
        )}
      </div>

      {error && <div style={{ color: 'var(--danger)', fontSize: 13, marginBottom: 10 }}>{error}</div>}

      {/* ── Création ── */}
      {form && (
        <form onSubmit={submit} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 14, marginBottom: 14, display: 'grid', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: 13 }}>Nouvelle promotion</strong>
            <button type="button" aria-label="Fermer" onClick={() => setForm(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}><X size={16} /></button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            <Field label="Nom affiché au commerçant">
              <input id="promo-name" value={form.name} maxLength={60} placeholder="Promo de Noël"
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))} style={input} />
            </Field>
            <Field label="Réduction">
              <div style={{ display: 'flex', gap: 6 }}>
                <select id="promo-kind" value={form.kind} onChange={e => setForm(f => ({ ...f, kind: e.target.value }))} style={{ ...input, width: 'auto' }}>
                  <option value="PERCENT">Pourcentage</option>
                  <option value="AMOUNT">Montant en moins</option>
                </select>
                <input id="promo-value" type="number" min={1} max={form.kind === 'PERCENT' ? 90 : undefined} value={form.value}
                  onChange={e => setForm(f => ({ ...f, value: e.target.value }))} style={{ ...input, width: 90, textAlign: 'right' }} />
                <span style={{ alignSelf: 'center', fontSize: 13, fontWeight: 600 }}>{form.kind === 'PERCENT' ? '%' : 'F'}</span>
              </div>
            </Field>
            <Field label="Début">
              <input id="promo-start" type="datetime-local" value={form.startsAt} onChange={e => setForm(f => ({ ...f, startsAt: e.target.value }))} style={input} />
            </Field>
            <Field label="Fin">
              <input id="promo-end" type="datetime-local" value={form.endsAt} onChange={e => setForm(f => ({ ...f, endsAt: e.target.value }))} style={input} />
            </Field>
          </div>

          <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
            <Field label="Offres">
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                {PLANS.map(p => (
                  <Check key={p} id={`promo-plan-${p}`} checked={form.plans.includes(p)} onChange={() => toggle('plans', p)}
                    label={planLabel(p)} color={PLAN_COLORS[p]} />
                ))}
              </div>
            </Field>
            <Field label="Formules">
              <div style={{ display: 'flex', gap: 12 }}>
                {PERIODS.map(([p, label]) => (
                  <Check key={p} id={`promo-period-${p}`} checked={form.periods.includes(p)} onChange={() => toggle('periods', p)} label={label} />
                ))}
              </div>
            </Field>
          </div>

          {/* Aperçu : ce que paiera le commerçant */}
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead><tr><th style={th}>Offre</th><th style={th}>Semaine</th><th style={th}>Mois</th></tr></thead>
              <tbody>
                {PLANS.map(plan => {
                  const l = prices.get(plan)
                  const cell = (period, list) => {
                    if (!(list > 0)) return <span style={{ color: 'var(--text-muted)' }}>non proposé</span>
                    const on = form.plans.includes(plan) && form.periods.includes(period) && value > 0
                    if (!on) return formatF(list)
                    return (
                      <span style={{ whiteSpace: 'nowrap' }}>
                        <s style={{ color: 'var(--text-muted)' }}>{formatF(list)}</s>{' '}
                        <strong style={{ color: 'var(--success)' }}>{formatF(applyPromo(list, form.kind, value))}</strong>
                      </span>
                    )
                  }
                  return (
                    <tr key={plan} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ ...td, fontWeight: 700, color: PLAN_COLORS[plan] }}>{planLabel(plan)}</td>
                      <td style={td}>{cell('WEEK', l?.priceMonthly)}</td>
                      <td style={td}>{cell('MONTH', l?.pricePerMonth)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
              Jamais sous {formatF(MIN_PRICE)}. Si deux promotions se chevauchent, le commerçant paie le prix le plus bas.
            </div>
          </div>

          {formError && <div style={{ color: 'var(--danger)', fontSize: 13 }}>{formError}</div>}
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" onClick={() => setForm(null)} style={btnGhost}>Annuler</button>
            <button type="submit" disabled={saving} style={btn(!saving)}>{saving ? 'Création…' : 'Créer la promotion'}</button>
          </div>
        </form>
      )}

      {/* ── Liste ── */}
      {!data && !error && <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>Chargement…</div>}
      {data && promos.length === 0 && !form && (
        <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>Aucune promotion pour l'instant.</div>
      )}
      {promos.length > 0 && (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr>{['Promotion', 'Réduction', 'Offres', 'Période', 'État', 'Achats', 'Remise accordée', ''].map(h => <th key={h} style={th}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {promos.map(p => {
                const st = STATES[p.state] ?? STATES.ENDED
                const live = p.state === 'ACTIVE' || p.state === 'SCHEDULED'
                return (
                  <tr key={p.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ ...td, fontWeight: 700 }}>{p.name}</td>
                    <td style={{ ...td, whiteSpace: 'nowrap', fontWeight: 700 }}>{reductionLabel(p)}</td>
                    <td style={td}>
                      {p.plans.map(planLabel).join(', ')}
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {p.periods.map(x => x === 'WEEK' ? 'semaine' : 'mois').join(' et ')}
                      </div>
                    </td>
                    <td style={{ ...td, whiteSpace: 'nowrap', fontSize: 12 }}>{shortDate(p.startsAt)} → {shortDate(p.endsAt)}</td>
                    <td style={td}><span style={{ fontSize: 12, fontWeight: 700, color: st.color }}>{st.label}</span></td>
                    <td style={td}>{formatCount(p.paidCount)}</td>
                    <td style={{ ...td, whiteSpace: 'nowrap' }}>{formatF(p.discountTotal)}</td>
                    <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {isSuper && live && (stopping === p.id ? (
                        <>
                          <button type="button" onClick={() => stop(p.id)} style={{ ...btn(true), background: 'var(--danger)', display: 'inline-flex' }}>Confirmer l'arrêt</button>{' '}
                          <button type="button" onClick={() => setStopping(null)} style={btnGhost}>Non</button>
                        </>
                      ) : (
                        <button type="button" onClick={() => setStopping(p.id)} style={btnGhost}>Arrêter</button>
                      ))}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function Field({ label, children }) {
  return (
    <label style={{ display: 'grid', gap: 4, fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>
      {label}
      {children}
    </label>
  )
}

function Check({ id, checked, onChange, label, color }) {
  return (
    <label htmlFor={id} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: color ?? 'var(--text)', cursor: 'pointer' }}>
      <input id={id} type="checkbox" checked={checked} onChange={onChange} />
      {label}
    </label>
  )
}

const input = { ...glassInput, padding: '7px 9px', fontSize: 13, width: '100%', boxSizing: 'border-box' }
const btn = (active) => ({
  display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 8, border: 'none',
  background: active ? 'var(--primary)' : 'rgba(0,0,0,.15)', color: '#fff', fontSize: 13, fontWeight: 600,
  cursor: active ? 'pointer' : 'default', opacity: active ? 1 : 0.6,
})
const btnGhost = {
  padding: '6px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'transparent',
  color: 'var(--text)', fontSize: 12, fontWeight: 600, cursor: 'pointer',
}
const th = { textAlign: 'left', padding: '6px 8px', color: 'var(--text-muted)', fontSize: 11, fontWeight: 600, borderBottom: '1px solid var(--border)' }
const td = { padding: '8px', verticalAlign: 'middle' }
