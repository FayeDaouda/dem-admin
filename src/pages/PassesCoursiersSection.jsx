import { useState, useEffect, useCallback } from 'react'
import api from '../lib/api'

// Passes des coursiers externes (maquette v2 « C · Admin — passes, parrainage,
// jours offerts », validée le 15/12). Remplace les anciens réglages « montant
// journalier » : le prix du passe 1 jour est celui du catalogue.
// Serveur : admin.passes.js (GET /admin/passes, PUT /passes/plans|required|referral,
// GET /passes/fleets, PATCH /chefs-de-flotte/:id/dem-fleet) et les cadeaux
// (POST /admin/drivers/:id/gift-forfait, /drivers/gift-forfait-bulk).

const C = {
  ink: '#101828', text: '#3B4A63', muted: '#52627A', line: '#E1EAF1', soft: '#EDF2F6',
  field: '#CBD8E3', link: '#0077B6', grad: 'linear-gradient(135deg,#22D3EE,#0891B2)',
}
const card = { background: '#fff', border: `1px solid ${C.line}`, borderRadius: 18, padding: '22px 24px', boxSizing: 'border-box' }
const lbl = { fontSize: 11, fontWeight: 700, letterSpacing: '.6px', textTransform: 'uppercase', color: C.muted }
const inp = { border: `1px solid ${C.field}`, borderRadius: 10, padding: '10px 12px', font: `600 15px Montserrat,sans-serif`, color: C.ink, background: '#fff', width: '100%', boxSizing: 'border-box' }
const btn = { padding: '11px 18px', borderRadius: 12, border: 'none', background: 'linear-gradient(135deg,#22D3EE,#00B4D8 55%,#0EA5C6)', color: C.ink, boxShadow: '0 8px 20px -8px rgba(0,180,216,.7)', font: '700 14px Montserrat,sans-serif', cursor: 'pointer' }
const btnGhost = { ...btn, background: '#fff', color: C.ink, border: `1px solid ${C.field}`, boxShadow: 'none' }
const linkBtn = { background: 'none', border: 'none', padding: 0, font: '700 13px Montserrat,sans-serif', color: C.link, cursor: 'pointer', textAlign: 'left' }
const chipBase = { padding: '8px 12px', borderRadius: 10, fontSize: 13, fontWeight: 700, background: '#fff', border: `1px solid ${C.field}`, cursor: 'pointer', fontFamily: 'Montserrat,sans-serif', color: C.ink }
const chipOn = { ...chipBase, background: '#E0F7FB', color: '#065A70', borderColor: '#00B4D8' }

const F = n => `${Math.round(Number(n) || 0).toLocaleString('fr-FR').replace(/\u202f/g, ' ')} F`
const errText = e => e?.response?.data?.message ?? 'Erreur, réessayez.'

function Switch({ on, onClick, label, disabled }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} aria-pressed={on}
      style={{ width: 46, height: 26, borderRadius: 13, border: 'none', position: 'relative', cursor: disabled ? 'default' : 'pointer', flex: 'none', background: on ? C.grad : C.field, opacity: disabled ? 0.6 : 1 }}>
      <span style={{ position: 'absolute', top: 3, width: 20, height: 20, borderRadius: 10, background: '#fff', ...(on ? { right: 3 } : { left: 3 }), transition: 'all .2s' }} />
    </button>
  )
}

// Icônes premium en dégradé (mêmes tracés que la maquette)
const ICONS = {
  DAY:      { bg: 'linear-gradient(135deg,#22D3EE,#0891B2)', glow: 'rgba(8,145,178,.7)', path: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></> },
  TEN_DAYS: { bg: 'linear-gradient(135deg,#FCD34D,#F59E0B)', glow: 'rgba(245,158,11,.7)', path: <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" /> },
  MONTH:    { bg: 'linear-gradient(135deg,#A78BFA,#7C3AED)', glow: 'rgba(124,58,237,.6)', path: <><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M4 10h16M9 3v4M15 3v4" /></> },
}
function PlanIcon({ code, off }) {
  const i = ICONS[code] ?? ICONS.MONTH
  return (
    <span style={{ width: 40, height: 40, borderRadius: 13, background: off ? 'linear-gradient(135deg,#CBD5DC,#98A2B3)' : i.bg, display: 'grid', placeItems: 'center', boxShadow: `0 10px 18px -8px ${off ? 'rgba(16,24,40,.3)' : i.glow}` }}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{i.path}</svg>
    </span>
  )
}

function Notice({ msg }) {
  if (!msg) return null
  return (
    <div style={{ fontSize: 13, fontWeight: 600, padding: '10px 14px', borderRadius: 12, background: msg.ok ? '#ECFDF3' : '#FEF3F2', color: msg.ok ? '#027A48' : '#B42318' }}>
      {msg.text}
    </div>
  )
}

export default function PassesCoursiersSection({ canEdit, canGift, canDem }) {
  const [data, setData] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const notify = (text, ok = true) => setMsg({ text, ok })

  const load = useCallback(() => {
    api.get('/admin/passes')
      .then(r => { setData(r.data); setLoadError('') })
      .catch(e => setLoadError(errText(e)))
  }, [])
  useEffect(() => { load() }, [load])

  async function run(fn, ok) {
    setBusy(true); setMsg(null)
    try { const r = await fn(); if (ok) notify(ok); load(); return r ?? true }
    catch (e) { notify(errText(e), false); return false }
    finally { setBusy(false) }
  }

  if (!data) {
    return <div style={{ fontFamily: 'Montserrat,sans-serif', color: loadError ? '#B42318' : C.muted, padding: 20 }}>{loadError || 'Chargement…'}</div>
  }

  const plans = data.plans ?? []
  const dayPlan = plans.find(p => p.code === 'DAY')
  const s = data.stats ?? {}

  return (
    <div style={{ fontFamily: 'Montserrat,sans-serif', color: C.ink, display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 1280 }}>
      <div>
        <div style={{ fontSize: 13, color: C.muted }}>Tarifs et zones › Passes coursiers</div>
        <h1 style={{ margin: '4px 0 0', fontSize: 30, fontWeight: 900 }}>Passes des coursiers externes</h1>
        <p style={{ margin: '6px 0 0', fontSize: 15, color: C.text }}>Ce que voit le coursier sur sa page des passes. Un passe déjà acheté garde son prix si vous changez le tarif.</p>
      </div>

      <Notice msg={msg} />

      <RequiredBar data={data} stats={s} canEdit={canEdit} busy={busy}
        onToggle={() => run(() => api.put('/admin/passes/required', { required: !data.required }),
          data.required ? 'Passe désactivé : tous les coursiers reçoivent des courses.' : 'Passe obligatoire activé pour les coursiers externes.')} />

      <PlansBlock plans={plans} dayPlan={dayPlan} canEdit={canEdit} busy={busy}
        onSave={(list, ok) => run(() => api.put('/admin/passes/plans', { plans: list }), ok)} />

      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <ReferralCard key={RULES.map(r => data.referral?.[r.k]).join('-')} settings={data.referral} canEdit={canEdit} canDecide={canEdit || canDem}
          busy={busy} run={run} onSave={(body, ok) => run(() => api.put('/admin/passes/referral', body), ok)} />
        <DemCard dem={data.dem} canDem={canDem} busy={busy}
          onSet={(chef, enabled, reason) => run(() => api.patch(`/admin/chefs-de-flotte/${chef.id}/dem-fleet`, { enabled, reason }),
            enabled ? `${chef.name} est maintenant une flotte DEM.` : `${chef.name} n’est plus une flotte DEM.`)}
          onCourier={(c) => run(() => api.patch(`/admin/drivers/${c.id}/dem-courier`, { enabled: false }), `${c.firstName} est maintenant coursier externe.`)} />
      </div>

      {canGift && <GiftCard noPass={s.externalsWithoutPass ?? 0} busy={busy} run={run} />}
    </div>
  )
}

// ── Passe obligatoire + chiffres du jour ─────────────────────────────────────
function RequiredBar({ data, stats, canEdit, busy, onToggle }) {
  const items = [
    ['Externes', stats.externals],
    ['En ligne', stats.externalsOnline],
    ['Passe valide', stats.validNow],
    ['Sans passe', stats.externalsWithoutPass],
    ['Jours offerts · 7 j', stats.gifts7d],
    ['Coursiers DEM', data.dem?.total],
  ]
  return (
    <div style={{ ...card, display: 'flex', gap: 24, alignItems: 'center', flexWrap: 'wrap' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: '1 1 320px' }}>
        <Switch on={data.required} onClick={onToggle} disabled={!canEdit || busy} label="Passe obligatoire" />
        <div>
          <div style={{ fontSize: 18, fontWeight: 900 }}>Passe obligatoire</div>
          <div style={{ fontSize: 13, color: C.text }}>
            {data.required
              ? 'Un coursier externe sans passe reste sur la page des passes et ne reçoit pas de courses.'
              : 'Éteint : tous les coursiers reçoivent des courses sans passe.'}
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap' }}>
        {items.map(([k, v]) => (
          <div key={k}>
            <div style={lbl}>{k}</div>
            <div style={{ fontSize: 22, fontWeight: 900 }}>{v ?? 0}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Cartes des passes + modification ─────────────────────────────────────────
function PlansBlock({ plans, dayPlan, canEdit, busy, onSave }) {
  const [editing, setEditing] = useState(null)
  const plan = plans.find(p => p.code === editing)

  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.max(plans.length, 1)}, minmax(0, 1fr))`, gap: 16 }}>
        {plans.map(p => {
          const off = !p.active
          const sub = off
            ? `${p.days} jours · éteint : affiché « Bientôt » aux coursiers`
            : p.days === 1 ? '24 h à partir du paiement'
            : `${F(p.perDay)} par jour${p.savings > 0 ? ` · −${F(p.savings)}, calculé tout seul` : ''}`
          return (
            <div key={p.code} style={{
              ...card, display: 'flex', flexDirection: 'column', gap: 10, position: 'relative',
              ...(p.featured ? { border: '2px solid #00B4D8' } : {}),
              ...(off ? { background: '#FAFCFD', borderStyle: 'dashed' } : {}),
            }}>
              {p.featured && (
                <span style={{ position: 'absolute', top: -11, left: 20, padding: '4px 10px', borderRadius: 999, background: 'linear-gradient(135deg,#FFE08A,#F5B942)', color: '#3D2500', fontSize: 11, fontWeight: 900 }}>
                  ★ Mis en avant{p.savings > 0 ? ' · Le plus avantageux' : ''}
                </span>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 12 }}>
                  <PlanIcon code={p.code} off={off} />
                  <span style={{ fontSize: 18, fontWeight: 900 }}>{p.label}</span>
                </span>
                <Switch on={p.active} label={`Passe ${p.label} visible`} disabled={!canEdit || busy || (!p.price && !p.active)}
                  onClick={() => onSave([{ code: p.code, active: !p.active }], p.active ? `Passe ${p.label} retiré de la vente.` : `Passe ${p.label} en vente.`)} />
              </div>
              <div style={{ fontSize: 28, fontWeight: 900, color: p.price ? C.ink : C.muted }}>{p.price ? F(p.price) : 'Prix à fixer'}</div>
              <div style={{ fontSize: 13, color: C.text }}>{sub}</div>
              {off ? (
                <div style={{ fontSize: 12, color: C.muted, borderTop: `1px solid ${C.soft}`, paddingTop: 10 }}>
                  {p.price ? 'Hors vente : rallumez-le pour le proposer.' : 'S’allume dès que vous fixez son prix.'}
                </div>
              ) : (
                <div style={{ display: 'flex', gap: 8, fontSize: 12, color: C.text, borderTop: `1px solid ${C.soft}`, paddingTop: 10 }}>
                  <span><strong style={{ color: C.ink }}>{p.sold7d?.count ?? 0}</strong> vendus · 7 j</span><span>·</span>
                  <span><strong style={{ color: C.ink }}>{F(p.sold7d?.revenue)}</strong></span>
                </div>
              )}
              {canEdit && (
                <button type="button" style={linkBtn} onClick={() => setEditing(e => (e === p.code ? null : p.code))}>
                  {p.price ? 'Modifier' : 'Fixer le prix'}
                </button>
              )}
            </div>
          )
        })}
      </div>
      {!canEdit && <div style={{ fontSize: 12, color: C.muted }}>Prix et réglages des passes : réservés au Super Admin.</div>}
      {plan && <PlanEditor key={plan.code} plan={plan} plans={plans} dayPlan={dayPlan} busy={busy}
        onCancel={() => setEditing(null)}
        onSave={async body => { if (await onSave([body], `Passe ${body.label} enregistré.`)) setEditing(null) }} />}
    </>
  )
}

function PlanEditor({ plan, plans, dayPlan, busy, onCancel, onSave }) {
  const [label, setLabel] = useState(plan.label)
  const [days, setDays] = useState(String(plan.days))
  const [price, setPrice] = useState(plan.price ? String(plan.price) : '')
  const [order, setOrder] = useState(plan.order ?? 1)
  const [featured, setFeatured] = useState(!!plan.featured)
  const [error, setError] = useState('')

  const nDays = plan.code === 'DAY' ? 1 : Number.parseInt(days, 10)
  const nPrice = Number.parseInt(String(price).replace(/[^\d]/g, ''), 10)
  const base = plan.code === 'DAY' ? nPrice : dayPlan?.price
  const perDay = nPrice > 0 && nDays > 0 ? Math.round(nPrice / nDays) : null
  const saving = base > 0 && nDays > 1 && nPrice > 0 ? base * nDays - nPrice : 0

  function save() {
    if (!label.trim()) { setError('Donnez un nom au passe.'); return }
    if (plan.code !== 'DAY' && !(nDays >= 2)) { setError('Durée : au moins 2 jours.'); return }
    if (!(nPrice > 0)) { setError('Indiquez un prix.'); return }
    setError('')
    onSave({
      code: plan.code, label: label.trim(), price: nPrice, order: Number(order), featured,
      ...(plan.code !== 'DAY' ? { days: nDays } : {}),
      // Fixer le prix d'un passe éteint le met en vente (« S’allume dès que vous fixez son prix »)
      ...(!plan.price ? { active: true } : {}),
    })
  }

  return (
    <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 720 }}>
      <div style={{ fontSize: 18, fontWeight: 900 }}>Modifier · {plan.label}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 14 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={lbl}>Nom affiché</span>
          <input style={inp} value={label} maxLength={30} onChange={e => setLabel(e.target.value)} /></label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={lbl}>Durée (jours)</span>
          <input style={{ ...inp, ...(plan.code === 'DAY' ? { background: '#F6F9FB', color: C.muted } : {}) }} inputMode="numeric" value={plan.code === 'DAY' ? '1' : days} disabled={plan.code === 'DAY'} onChange={e => setDays(e.target.value.replace(/[^\d]/g, ''))} /></label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={lbl}>Prix (F)</span>
          <input style={inp} inputMode="numeric" value={price} onChange={e => setPrice(e.target.value.replace(/[^\d]/g, ''))} placeholder="Ex. 13900" /></label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={lbl}>Ordre sur la page</span>
          <select style={inp} value={order} onChange={e => setOrder(e.target.value)}>
            {plans.map((_, i) => <option key={i} value={i + 1}>{i === 0 ? '1er' : `${i + 1}e`}</option>)}
          </select></label>
      </div>
      <div style={{ borderRadius: 12, background: '#F2FBFD', padding: '12px 14px', fontSize: 13, color: C.text }}>
        Aperçu coursier : <strong style={{ color: C.ink }}>{perDay ? `${F(perDay)} par jour` : '—'}{saving > 0 ? ` · −${F(saving)}` : ''}</strong>
        {saving > 0 && nDays > 1 ? ` par rapport à ${nDays} passes de 1 jour.` : ''}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 14, fontWeight: 700 }}>
        <Switch on={featured} onClick={() => setFeatured(f => !f)} label="Mettre en avant" />
        Mettre en avant{saving > 0 ? ' « Le plus avantageux »' : ''}
      </div>
      {error && <div style={{ fontSize: 13, fontWeight: 600, color: '#B42318' }}>{error}</div>}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
        <button type="button" style={btnGhost} onClick={onCancel} disabled={busy}>Annuler</button>
        <button type="button" style={btn} onClick={save} disabled={busy}>{busy ? 'En cours…' : 'Enregistrer'}</button>
      </div>
      <div style={{ fontSize: 12, color: C.muted }}>Réservé au Super. Un seul passe est mis en avant à la fois.</div>
    </div>
  )
}

// ── Parrainage des indépendants (dossier MAJ Décembre VF, partie 04) ─────────
// Seul un coursier interne DEM parraine, avec un code que DEM lui accorde.
const RULES = [
  { k: 'minSeniorityDays', label: 'Ancienneté minimum', unit: 'jours', dec: false },
  { k: 'weeklyCourses',    label: 'Courses par semaine', unit: 'courses', dec: false },
  { k: 'weeks',            label: 'Semaines d’affilée', unit: 'semaines', dec: false },
  { k: 'minRating',        label: 'Note minimum', unit: '/ 5', dec: true },
]
function ReferralCard({ settings, canEdit, canDecide, busy, onSave, run }) {
  const [vals, setVals] = useState(() => Object.fromEntries(RULES.map(r => [r.k, String(settings?.[r.k] ?? '')])))
  const num = (r, v) => (r.dec ? Number.parseFloat(String(v).replace(',', '.')) : Number.parseInt(v || '0', 10))
  const dirty = RULES.some(r => num(r, vals[r.k]) !== settings?.[r.k])
  const small = { ...inp, width: 72, padding: '6px 8px', textAlign: 'center' }

  return (
    <div style={{ ...card, flex: '1 1 460px', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Switch on={!!settings?.required} disabled={!canEdit || busy} label="Parrainage obligatoire"
          onClick={() => onSave({ required: !settings?.required }, settings?.required ? 'Parrainage facultatif.' : 'Parrainage obligatoire activé.')} />
        <div style={{ fontSize: 18, fontWeight: 900 }}>Parrainage obligatoire</div>
      </div>
      <p style={{ margin: 0, fontSize: 14, color: C.text, lineHeight: 1.5 }}>
        Un coursier indépendant s’inscrit avec le code d’un coursier interne DEM. Le coursier interne demande son code depuis l’app ; DEM l’accorde au vu des critères.
      </p>
      <div style={{ ...lbl, marginTop: 4 }}>Critères pour accorder un code</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14 }}>
        {RULES.map(r => (
          <div key={r.k} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ flex: 1 }}>{r.label}</span>
            <input style={small} inputMode={r.dec ? 'decimal' : 'numeric'} value={vals[r.k]} disabled={!canEdit} aria-label={r.label}
              onChange={e => setVals(v => ({ ...v, [r.k]: e.target.value.replace(r.dec ? /[^\d.,]/g : /[^\d]/g, '') }))} />
            <span style={{ width: 70, color: C.muted, fontSize: 13 }}>{r.unit}</span>
          </div>
        ))}
        <div>✓ aucune sanction en cours</div>
        <div>✓ versements à jour</div>
      </div>
      {canEdit && dirty && (
        <button type="button" style={{ ...btn, alignSelf: 'flex-end' }} disabled={busy}
          onClick={() => onSave(Object.fromEntries(RULES.map(r => [r.k, num(r, vals[r.k])])), 'Critères du parrainage enregistrés.')}>
          Enregistrer
        </button>
      )}
      <div style={{ borderRadius: 12, background: '#F6F9FB', padding: '12px 14px', fontSize: 13, color: C.text, lineHeight: 1.5 }}>
        Sans code : les coursiers d’un chef de flotte, ajoutés et validés par DEM. Un chef de flotte ne parraine pas.
      </div>
      <ReferralRequests count={settings?.requests ?? 0} canDecide={canDecide} busy={busy} run={run} />
    </div>
  )
}

function ReferralRequests({ count, canDecide, busy, run }) {
  const [rows, setRows] = useState(null)
  const [refusing, setRefusing] = useState(null)
  const [why, setWhy] = useState('')
  const load = useCallback(() => {
    api.get('/admin/passes/referral-requests').then(r => setRows(r.data?.requests ?? r.data ?? [])).catch(() => setRows([]))
  }, [])
  useEffect(() => { if (count > 0) load() }, [count, load])

  if (!count) return <div style={{ fontSize: 13, color: C.muted }}>Aucune demande de code en attente.</div>
  async function decide(d, approve) {
    const ok = await run(() => api.patch(`/admin/drivers/${d.id}/referral-request`, { approve, note: approve ? undefined : why }),
      approve ? `Code accordé à ${d.firstName}.` : `Demande de ${d.firstName} refusée.`)
    if (ok) { setRefusing(null); setWhy(''); load() }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
      <div style={lbl}>Demandes de code · {count}</div>
      {(rows ?? []).map(d => (
        <div key={d.id} style={{ border: `1px solid ${C.line}`, borderRadius: 14, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <strong style={{ fontSize: 15 }}>{d.name}</strong>
            <span style={{ fontSize: 12, color: C.muted }}>{d.fleetName ? `Flotte ${d.fleetName}` : 'Coursier DEM'}</span>
            <span style={{ marginLeft: 'auto', fontSize: 12, fontWeight: 700, color: d.allOk ? '#027A48' : '#B54708' }}>{d.allOk ? 'Tous les critères' : 'Critères incomplets'}</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '4px 12px', fontSize: 13 }}>
            {d.criteria.map(c => (
              <div key={c.key} style={{ display: 'contents' }}>
                <span style={{ color: C.text }}>{c.ok ? '✓' : '✗'} {c.label} <span style={{ color: C.muted }}>(objectif {c.target})</span></span>
                <span style={{ fontWeight: 700, color: c.ok ? '#027A48' : '#B42318', textAlign: 'right' }}>{c.value}</span>
              </div>
            ))}
          </div>
          {canDecide && (refusing === d.id ? (
            <div style={{ display: 'flex', gap: 8 }}>
              <input style={inp} value={why} onChange={e => setWhy(e.target.value)} placeholder="Motif (vu par le coursier)" maxLength={200} />
              <button type="button" style={btnGhost} onClick={() => { setRefusing(null); setWhy('') }}>Annuler</button>
              <button type="button" style={btn} disabled={busy || !why.trim()} onClick={() => decide(d, false)}>Refuser</button>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" style={btnGhost} disabled={busy} onClick={() => setRefusing(d.id)}>Refuser</button>
              <button type="button" style={btn} disabled={busy} onClick={() => decide(d, true)}>Accorder le code</button>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

// ── Coursiers et flottes DEM (pas de passe) ──────────────────────────────────
function DemCard({ dem, canDem, busy, onSet, onCourier }) {
  const [picking, setPicking] = useState(false)
  const [q, setQ] = useState('')
  const [fleets, setFleets] = useState([])
  const [chosen, setChosen] = useState(null) // { chef, enabled }
  const [reason, setReason] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    if (!picking) return undefined
    const h = setTimeout(() => {
      api.get('/admin/passes/fleets', { params: { q: q.trim() || undefined } })
        .then(r => { setFleets(r.data ?? []); setErr('') })
        .catch(e => setErr(errText(e)))
    }, 250)
    return () => clearTimeout(h)
  }, [picking, q])

  async function confirm() {
    const ok = await onSet(chosen.chef, chosen.enabled, reason.trim())
    if (ok) { setChosen(null); setReason(''); setPicking(false) }
  }

  const row = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '10px 0', borderTop: `1px solid ${C.soft}`, fontSize: 14 }

  return (
    <div style={{ ...card, flex: '1 1 460px', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 18, fontWeight: 900 }}>Coursiers DEM · sans passe</div>
        {canDem && !picking && <button type="button" style={linkBtn} onClick={() => setPicking(true)}>+ Choisir une flotte DEM</button>}
      </div>
      <p style={{ margin: 0, fontSize: 14, color: C.text, lineHeight: 1.5 }}>
        Tous les coursiers d’une flotte DEM sont dispensés du passe, y compris ceux qui la rejoignent plus tard. Un coursier seul se désigne depuis sa fiche.
      </p>

      {chosen ? (
        <div style={{ borderRadius: 14, background: '#F2FBFD', border: '1px solid #B9ECF5', padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 16, fontWeight: 900 }}>
            {chosen.enabled ? `Faire de ${chosen.chef.name} une flotte DEM ?` : `Retirer ${chosen.chef.name} des flottes DEM ?`}
          </div>
          <div style={{ fontSize: 13, color: C.text, lineHeight: 1.55 }}>
            {chosen.enabled
              ? <><strong>{chosen.chef.drivers} coursier{chosen.chef.drivers > 1 ? 's' : ''}</strong> ne paieront plus le passe, dès maintenant. Un passe en cours n’est pas remboursé.</>
              : <>Ses <strong>{chosen.chef.drivers} coursier{chosen.chef.drivers > 1 ? 's' : ''}</strong> redeviennent externes : il leur faudra un passe pour recevoir des courses.</>}
            <br />Les coursiers et le chef de flotte reçoivent une notification.
          </div>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={lbl}>Motif (gardé dans le journal)</span>
            <input style={inp} value={reason} maxLength={160} onChange={e => setReason(e.target.value)} /></label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" style={btnGhost} onClick={() => setChosen(null)} disabled={busy}>Retour</button>
            <button type="button" style={btn} onClick={confirm} disabled={busy}>{busy ? 'En cours…' : chosen.enabled ? 'Confirmer la flotte DEM' : 'Retirer la flotte'}</button>
          </div>
        </div>
      ) : picking ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <input style={inp} autoFocus placeholder="Nom de la flotte ou du chef" value={q} onChange={e => setQ(e.target.value)} />
          {err && <div style={{ fontSize: 13, color: '#B42318' }}>{err}</div>}
          {fleets.map(f => (
            <div key={f.id} style={row}>
              <div>
                <div style={{ fontWeight: 800 }}>{f.name}</div>
                <div style={{ fontSize: 12, color: C.muted }}>{f.validated ? `${f.drivers} coursier${f.drivers > 1 ? 's' : ''}` : 'Chef de flotte non validé : impossible pour l’instant'}</div>
              </div>
              {f.isDemFleet
                ? <span style={{ fontSize: 12, fontWeight: 800, color: '#027A48' }}>Flotte DEM</span>
                : <button type="button" style={{ ...chipBase, opacity: f.validated ? 1 : 0.5 }} disabled={!f.validated} onClick={() => setChosen({ chef: f, enabled: true })}>Choisir</button>}
            </div>
          ))}
          <button type="button" style={{ ...linkBtn, marginTop: 6 }} onClick={() => { setPicking(false); setQ('') }}>Fermer</button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {(dem?.fleets ?? []).map(f => (
            <div key={f.id} style={row}>
              <span><strong>{f.name}</strong> <span style={{ color: C.muted, fontSize: 12 }}>· flotte · {f.drivers} coursier{f.drivers > 1 ? 's' : ''}</span></span>
              {canDem && <button type="button" style={linkBtn} onClick={() => setChosen({ chef: f, enabled: false })}>Retirer</button>}
            </div>
          ))}
          {(dem?.couriers ?? []).map(c => (
            <div key={c.id} style={row}>
              <span><strong>{c.firstName}</strong> <span style={{ color: C.muted, fontSize: 12 }}>· coursier désigné{c.fleetName ? ` · ${c.fleetName}` : ''}</span></span>
              {canDem && <button type="button" style={linkBtn} disabled={busy} onClick={() => onCourier(c)}>Retirer</button>}
            </div>
          ))}
          {!(dem?.fleets?.length || dem?.couriers?.length) && (
            <div style={{ fontSize: 13, color: C.muted, padding: '10px 0', borderTop: `1px solid ${C.soft}` }}>Aucune flotte ni coursier DEM pour l’instant : tous paient le passe.</div>
          )}
        </div>
      )}
    </div>
  )
}

// ── Offrir des jours (récompense) ────────────────────────────────────────────
const DAY_CHOICES = [1, 2, 3, 7]

function GiftCard({ noPass, busy, run }) {
  const [selected, setSelected] = useState([])
  const [allNoPass, setAllNoPass] = useState(false)
  const [adding, setAdding] = useState(false)
  const [q, setQ] = useState('')
  const [results, setResults] = useState([])
  const [days, setDays] = useState(1)
  const [other, setOther] = useState(false)
  const [otherDays, setOtherDays] = useState('')
  const [reason, setReason] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    const term = q.trim()
    if (!adding || term.length < 2) return undefined
    const h = setTimeout(() => {
      api.get('/admin/drivers', { params: { search: term, type: 'external', limit: 8 } })
        .then(r => setResults(r.data.drivers ?? []))
        .catch(() => setResults([]))
    }, 300)
    return () => clearTimeout(h)
  }, [adding, q])

  const n = other ? Number.parseInt(otherDays || '0', 10) : days
  const count = allNoPass ? noPass : selected.length
  const first = name => String(name ?? '').trim().split(/\s+/)[0] || 'Coursier'
  const daysTxt = `${n} jour${n > 1 ? 's' : ''}`
  const why = reason.trim()

  async function send() {
    if (!count) { setErr('Choisissez au moins un coursier.'); return }
    if (!(n >= 1 && n <= 90)) { setErr('Entre 1 et 90 jours.'); return }
    if (!why) { setErr('Le motif est obligatoire : le coursier le lit.'); return }
    if (allNoPass && !confirming) { setConfirming(true); return }
    setErr('')
    const r = await run(async () => {
      if (allNoPass) return (await api.post('/admin/drivers/gift-forfait-bulk', { target: 'EXTERNAL_NO_PASS', days: n, reason: why })).data
      if (selected.length === 1) return (await api.post(`/admin/drivers/${selected[0].id}/gift-forfait`, { days: n, reason: why })).data
      return (await api.post('/admin/drivers/gift-forfait-bulk', { driverIds: selected.map(d => d.id), days: n, reason: why })).data
    }, `Cadeau envoyé : ${daysTxt} à ${count} coursier${count > 1 ? 's' : ''}.`)
    setConfirming(false)
    if (r) {
      const failed = r.failed ?? 0
      const done = r.succeeded ?? 1
      setErr(failed ? `${done} cadeau${done > 1 ? 'x' : ''} envoyé${done > 1 ? 's' : ''}, ${failed} en échec.` : '')
      if (!failed) { setSelected([]); setAllNoPass(false); setReason(''); setQ(''); setAdding(false) }
    }
  }

  return (
    <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ fontSize: 18, fontWeight: 900 }}>Offrir des jours (récompense)</div>
      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 440px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={lbl}>À qui</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {!allNoPass && selected.map(d => (
              <button type="button" key={d.id} style={chipOn} onClick={() => setSelected(l => l.filter(x => x.id !== d.id))}>{first(d.name)} ✕</button>
            ))}
            {!allNoPass && <button type="button" style={{ ...chipBase, color: C.link, borderStyle: 'dashed' }} onClick={() => setAdding(a => !a)}>+ Ajouter un coursier</button>}
            <button type="button" style={allNoPass ? chipOn : chipBase} onClick={() => { setAllNoPass(a => !a); setConfirming(false) }}>
              Tous les externes sans passe · {noPass}{allNoPass ? ' ✕' : ''}
            </button>
          </div>
          {adding && !allNoPass && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <input style={inp} autoFocus placeholder="Nom ou téléphone du coursier externe" value={q} onChange={e => setQ(e.target.value)} />
              {(q.trim().length >= 2 ? results : []).filter(d => !selected.some(x => x.id === d.id)).map(d => (
                <button type="button" key={d.id} style={{ ...chipBase, textAlign: 'left' }}
                  onClick={() => { setSelected(l => [...l, d]); setQ(''); setResults([]) }}>
                  {d.name?.trim() || 'Coursier'} <span style={{ color: C.muted, fontWeight: 600 }}>· {d.managedBy ? 'en flotte' : 'indépendant'}</span>
                </button>
              ))}
            </div>
          )}
          <div style={{ ...lbl, marginTop: 4 }}>Combien de jours</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {DAY_CHOICES.map(v => (
              <button type="button" key={v} style={!other && days === v ? chipOn : chipBase} onClick={() => { setOther(false); setDays(v) }}>{v} jour{v > 1 ? 's' : ''}</button>
            ))}
            <button type="button" style={other ? chipOn : chipBase} onClick={() => setOther(true)}>Autre</button>
            {other && <input style={{ ...inp, width: 80, padding: '7px 10px' }} autoFocus inputMode="numeric" placeholder="jours" value={otherDays} onChange={e => setOtherDays(e.target.value.replace(/[^\d]/g, '').slice(0, 2))} />}
          </div>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}><span style={lbl}>Motif (obligatoire)</span>
            <input style={inp} value={reason} maxLength={160} placeholder="Merci pour vos 100 livraisons" onChange={e => setReason(e.target.value)} /></label>
        </div>
        <div style={{ flex: '1 1 320px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={lbl}>Ce que reçoit le coursier</div>
          <div style={{ borderRadius: 18, background: 'radial-gradient(circle at 80% 0%, #FFF4D6, #FFFFFF 70%)', border: '1px solid #FCD98A', color: C.ink, padding: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: '#B45309', letterSpacing: '.6px' }}>CADEAU DE DEM</div>
            <div style={{ fontSize: 22, fontWeight: 900 }}>{n >= 1 ? daysTxt : '— jour'} offert{n > 1 ? 's' : ''}</div>
            <div style={{ fontSize: 13, color: '#475467', lineHeight: 1.45 }}>
              {why ? `${why.replace(/[.!\s]+$/, '')}. ` : ''}Roulez sans passe pendant {n >= 1 ? daysTxt : '…'}.
            </div>
          </div>
          <div style={{ fontSize: 12, color: C.muted }}>Les jours commencent tout de suite, ou après le passe en cours.</div>
          {err && <div style={{ fontSize: 13, fontWeight: 600, color: '#B42318' }}>{err}</div>}
          {confirming && <div style={{ fontSize: 13, fontWeight: 700, color: '#B45309' }}>Confirmez : {noPass} coursier{noPass > 1 ? 's' : ''} recevront {daysTxt}.</div>}
          <button type="button" style={{ ...btn, alignSelf: 'flex-end' }} disabled={busy} onClick={send}>
            {busy ? 'En cours…' : confirming ? 'Confirmer le cadeau' : `Offrir ${n >= 1 ? daysTxt : 'des jours'} à ${count} coursier${count > 1 ? 's' : ''}`}
          </button>
        </div>
      </div>
    </div>
  )
}
