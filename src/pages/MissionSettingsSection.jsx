import { useState, useEffect, useCallback } from 'react'
import { ShoppingBag, Save } from 'lucide-react'
import api from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { glass, glassInput } from '../lib/glassStyles'

// Mission « On récupère pour vous » (page Tarifs) — le coursier récupère au
// nom du client une commande déjà payée chez un tiers (resto, fleuriste,
// mairie…) puis la livre ; ou fait un aller-retour avec une étape.
// Tout est réglé ici par le SUPER : ouverture (générale et par type),
// forfaits (par défaut et par type), attente offerte / maximum et son
// supplément, remise et code de l'aller-retour, petit mot (vocal, lien,
// longueur), programmation. Les défauts du serveur = le fonctionnement
// d'origine. Endpoints /admin/mission-settings (lecture SUPER/FINANCE/AE,
// réglage SUPER), voir dem-backend orders/mission.js (DEFAULTS, LIMITS).

const KIND_LABELS = { FOOD: 'Repas', GIFT: 'Fleurs ou cadeau', DOCUMENTS: 'Documents', OTHER: 'Autre chose', ROUND_TRIP: 'Aller-retour' }
const KIND_KEYS = Object.keys(KIND_LABELS)

// Bornes de repli (le serveur envoie les siennes dans `limits`)
const LIMITS = {
  fee: [0, 10000], extraWaitFee: [0, 10000], kindFee: [0, 10000], roundTripDiscountPct: [0, 50],
  freeWaitMin: [0, 30], maxWaitMin: [5, 60], stopCodeMaxTries: [3, 10],
  voiceMaxSec: [10, 60], voiceTtlDays: [1, 90], messageMaxLen: [40, 200],
  scheduleAfterMin: [15, 180], scheduleLeadMin: [0, 60],
}
const DEFAULTS = {
  fee: 500, extraWaitFee: 500, roundTripDiscountPct: 15, freeWaitMin: 10, maxWaitMin: 30, stopCodeMaxTries: 5,
  voiceMaxSec: 30, voiceTtlDays: 30, messageMaxLen: 200, scheduleAfterMin: 30, scheduleLeadMin: 10,
}
const NUM_KEYS = Object.keys(DEFAULTS)

// Libellés du résumé avant enregistrement
const LABELS = {
  fee: ['Forfait par défaut', 'F'], extraWaitFee: ['Supplément d’attente', 'F'], roundTripDiscountPct: ['Remise aller-retour', '%'],
  freeWaitMin: ['Attente offerte', 'min'], maxWaitMin: ['Attente maximum', 'min'], stopCodeMaxTries: ['Essais du code de l’étape', ''],
  voiceMaxSec: ['Durée du vocal', 's'], voiceTtlDays: ['Lien d’écoute valable', 'j'], messageMaxLen: ['Longueur du petit mot', 'car.'],
  scheduleAfterMin: ['Programmée si prête dans plus de', 'min'], scheduleLeadMin: ['Départ du coursier avant l’heure', 'min'],
}

const fromData = d => ({
  enabled: d.switchOn ?? d.enabled,
  ...Object.fromEntries(NUM_KEYS.map(k => [k, String(d[k] ?? DEFAULTS[k])])),
  kindsEnabled: Object.fromEntries(KIND_KEYS.map(k => [k, d.kindsEnabled?.[k] !== false])),
  kindFees: Object.fromEntries(KIND_KEYS.map(k => [k, d.kindFees?.[k] == null ? '' : String(d.kindFees[k])])),
})

const fmt = (v, unit) => unit === 'F' ? `${Number(v).toLocaleString('fr-FR')} F` : unit ? `${v} ${unit}` : String(v)

export default function MissionSettingsSection() {
  const { user } = useAuth()
  const isSuper = !user?.adminRole || user.adminRole === 'SUPER'

  const [data, setData] = useState(null)
  const [draft, setDraft] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [confirming, setConfirming] = useState(false)

  const apply = d => { setData(d); setDraft(fromData(d)) }
  const load = useCallback(async () => {
    try { apply((await api.get('/admin/mission-settings')).data) } catch (e) {
      if (e.response?.status !== 404) setError(e.response?.data?.message ?? 'Erreur.')
    }
  }, [])
  useEffect(() => { load() }, [load])

  if (!data || !draft) return error ? <p style={{ color: '#dc2626', fontSize: 12 }}>{error}</p> : null

  const limits = { ...LIMITS, ...(data.limits ?? {}) }
  const initial = fromData(data)
  const num = k => Number(draft[k])
  const inRange = (v, [min, max]) => Number.isInteger(v) && v >= min && v <= max

  // ── Contrôles (les mêmes que le serveur) ─────────────────────────────────
  const problems = []
  for (const k of NUM_KEYS) {
    if (draft[k] === '' || !inRange(num(k), limits[k])) {
      const [min, max] = limits[k]
      problems.push(`${LABELS[k][0]} : un nombre entier entre ${fmt(min, LABELS[k][1])} et ${fmt(max, LABELS[k][1])}.`)
    }
  }
  for (const k of KIND_KEYS) {
    if (draft.kindFees[k] !== '' && !inRange(Number(draft.kindFees[k]), limits.kindFee)) {
      problems.push(`Forfait ${KIND_LABELS[k]} : vide ou un nombre entier entre 0 et 10 000 F.`)
    }
  }
  if (inRange(num('freeWaitMin'), limits.freeWaitMin) && inRange(num('maxWaitMin'), limits.maxWaitMin) && num('maxWaitMin') <= num('freeWaitMin')) {
    problems.push('L’attente maximum doit dépasser l’attente offerte.')
  }
  if (inRange(num('scheduleLeadMin'), limits.scheduleLeadMin) && inRange(num('scheduleAfterMin'), limits.scheduleAfterMin) && num('scheduleLeadMin') >= num('scheduleAfterMin')) {
    problems.push('Le départ du coursier doit être plus court que le délai de programmation.')
  }
  const valid = problems.length === 0

  // ── Ce qui change (résumé avant d'enregistrer) ───────────────────────────
  const changes = []
  if (draft.enabled !== initial.enabled) changes.push(`Mission ${draft.enabled ? 'ouverte' : 'fermée'}`)
  for (const k of KIND_KEYS) {
    if (draft.kindsEnabled[k] !== initial.kindsEnabled[k]) changes.push(`${KIND_LABELS[k]} : ${draft.kindsEnabled[k] ? 'ouvert' : 'fermé'}`)
  }
  for (const k of NUM_KEYS) {
    if (num(k) !== Number(initial[k])) changes.push(`${LABELS[k][0]} : ${fmt(initial[k], LABELS[k][1])} → ${fmt(draft[k] || 0, LABELS[k][1])}`)
  }
  for (const k of KIND_KEYS) {
    if (draft.kindFees[k] !== initial.kindFees[k]) {
      const show = v => v === '' ? 'forfait par défaut' : fmt(v, 'F')
      changes.push(`Forfait ${KIND_LABELS[k]} : ${show(initial.kindFees[k])} → ${show(draft.kindFees[k])}`)
    }
  }
  const changed = changes.length > 0

  const set = patch => { setDraft(d => ({ ...d, ...patch })); setSaved(false) }

  async function save() {
    setBusy(true); setError(''); setSaved(false)
    try {
      const body = {
        enabled: draft.enabled,
        ...Object.fromEntries(NUM_KEYS.map(k => [k, num(k)])),
        kindsEnabled: draft.kindsEnabled,
        kindFees: Object.fromEntries(KIND_KEYS.map(k => [k, draft.kindFees[k] === '' ? null : Number(draft.kindFees[k])])),
      }
      apply((await api.put('/admin/mission-settings', body)).data)
      setSaved(true); setConfirming(false)
    } catch (e) { setError(e.response?.data?.message ?? 'Erreur.') }
    finally { setBusy(false) }
  }

  const locked = !isSuper || busy

  const numberInput = (value, onChange, { label, unit, min, max, step, placeholder, width = 110 }) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
      <input
        type="number" min={min} max={max} step={step} value={value} disabled={locked} placeholder={placeholder}
        onChange={e => onChange(e.target.value)}
        aria-label={label}
        style={{ ...glassInput, width, fontSize: 14, fontWeight: 600 }}
      />
      {unit && <span style={{ color: 'var(--text-muted)' }}>{unit}</span>}
    </div>
  )

  const field = (key, label, help, { unit = 'F', step = 1, aria } = {}) => {
    const [min, max] = limits[key]
    return (
      <label style={{ fontSize: 12, fontWeight: 600 }}>
        {label}
        {numberInput(draft[key], v => set({ [key]: v }), { label: aria ?? label, unit, min, max, step })}
        <span style={{ display: 'block', color: 'var(--text-muted)', fontWeight: 500, fontSize: 11, marginTop: 4, maxWidth: 220 }}>
          {help} <span style={{ opacity: 0.8 }}>({fmt(min, unit)} à {fmt(max, unit)})</span>
        </span>
      </label>
    )
  }

  const checkbox = (checked, onChange, label) => (
    <label style={{ fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
      <input type="checkbox" checked={checked} disabled={locked} onChange={e => onChange(e.target.checked)} />
      {label}
    </label>
  )

  const group = (title, sub, children) => (
    <section style={{ borderTop: '1px solid rgba(0,119,182,.12)', paddingTop: 12, marginTop: 12 }}>
      <h3 style={{ fontSize: 12.5, fontWeight: 800, letterSpacing: '.04em', textTransform: 'uppercase', color: 'var(--primary)', marginBottom: 2 }}>{title}</h3>
      {sub && <p style={{ color: 'var(--text-muted)', fontSize: 11.5, marginBottom: 10, maxWidth: 720 }}>{sub}</p>}
      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'flex-start' }}>{children}</div>
    </section>
  )

  const open = data.enabled

  return (
    <div id="mission-settings" style={{ ...glass, padding: '18px 20px', marginBottom: 16, scrollMarginTop: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 6 }}>
        <h2 style={{ fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
          <ShoppingBag size={16} /> Mission · on récupère pour vous
        </h2>
        <span style={{ fontSize: 11, fontWeight: 700, padding: '4px 10px', borderRadius: 999, background: open ? 'rgba(22,163,74,.12)' : 'rgba(100,116,139,.12)', color: open ? '#16a34a' : '#64748b' }}>
          {open ? 'OUVERTE AUX CLIENTS' : 'FERMÉE'}
        </span>
      </div>
      <p style={{ color: 'var(--text-muted)', fontSize: 12, marginBottom: 4, maxWidth: 720 }}>
        Le coursier récupère au nom du client une commande <b>déjà payée</b> (repas, fleurs, documents…) puis la livre,
        ou fait un <b>aller-retour</b> avec une étape. Le forfait et le supplément d'attente <b>reviennent entièrement au coursier</b> et
        figurent dans le prix garanti avant de commander. Un changement ne touche que les nouvelles missions.
      </p>

      {/* Petite explication du service, repliée par défaut */}
      <details style={{ background: 'rgba(0,180,216,.06)', border: '1px solid rgba(0,119,182,.15)', borderRadius: 12, padding: '10px 14px', margin: '10px 0 4px', maxWidth: 760 }}>
        <summary style={{ cursor: 'pointer', fontSize: 12.5, fontWeight: 700, color: 'var(--primary)' }}>Comment marche Mission ?</summary>
        <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.55, marginTop: 8, display: 'grid', gap: 8 }}>
          <p><b>1. Le client commande</b> depuis la tuile Mission de l’accueil, en 3 étapes : où récupérer (lieu, nom de la commande,
            référence ou photo du bon, quand c’est prêt), à qui livrer (lui-même ou une autre personne, avec un petit mot écrit
            ou vocal), puis le résumé avec le prix garanti. La commande doit être <b>déjà payée</b> au commerçant : le coursier n’avance jamais d’argent.</p>
          <p><b>2. Le coursier récupère</b> au nom du client, prend une photo de ce qu’il récupère, puis livre comme une course normale.
            S’il y a un souci au retrait (pas prête, introuvable, on lui demande de payer), il le signale et le client est prévenu.</p>
          <p><b>3. Après la remise</b>, le destinataire reçoit le petit mot par SMS : le texte, ou un lien pour écouter le vocal.
            Pas de SMS si le client se livre à lui-même. En mode surprise, le destinataire n’est pas prévenu du départ.</p>
          <p><b>Aller-retour</b> : le coursier part du départ, va à une étape (remettre, faire signer, récupérer, attendre), puis revient.
            À l’étape, la personne donne le code reçu par SMS ; une photo est exigée pour « faire signer » et « récupérer ».
            Prix : aller + retour, moins la remise.</p>
          <p><b>Argent</b> : le forfait et le supplément d’attente s’ajoutent au prix de la course et reviennent entièrement au coursier.</p>
        </div>
      </details>

      {group('Général', 'Les types fermés disparaissent de l’app ; sans aucun type ouvert, la tuile Mission est cachée.', <>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {checkbox(draft.enabled, v => set({ enabled: v }), 'Mission ouverte dans l’app client')}
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', paddingLeft: 4, opacity: draft.enabled ? 1 : 0.55 }}>
            {KIND_KEYS.map(k => (
              <span key={k}>{checkbox(draft.kindsEnabled[k], v => set({ kindsEnabled: { ...draft.kindsEnabled, [k]: v } }), KIND_LABELS[k])}</span>
            ))}
          </div>
        </div>
        {field('scheduleAfterMin', 'Course programmée si prête dans plus de', 'Commande prête plus tard : au-delà, la course est programmée', { unit: 'min' })}
        {field('scheduleLeadMin', 'Départ du coursier', 'Avant l’heure où la commande est prête', { unit: 'min' })}
      </>)}

      {group('Prix', 'Le forfait s’ajoute au prix de la course. Laissez vide un type pour qu’il suive le forfait par défaut.', <>
        {field('fee', 'Forfait par défaut', 'Ajouté à chaque mission', { step: 50 })}
        {KIND_KEYS.map(k => (
          <label key={k} style={{ fontSize: 12, fontWeight: 600 }}>
            Forfait {KIND_LABELS[k]}
            {numberInput(draft.kindFees[k], v => set({ kindFees: { ...draft.kindFees, [k]: v } }), {
              label: `Forfait ${KIND_LABELS[k]} en francs CFA`, unit: 'F', min: 0, max: 10000, step: 50,
              placeholder: String(num('fee') || 0), width: 100,
            })}
            <span style={{ display: 'block', color: 'var(--text-muted)', fontWeight: 500, fontSize: 11, marginTop: 4 }}>
              {draft.kindFees[k] === '' ? 'Forfait par défaut' : 'Montant propre'}
            </span>
          </label>
        ))}
      </>)}

      {group('Attente', 'Documents (au retrait) et étape d’un aller-retour. Le client choisit : déjà prêt, l’attente offerte, ou l’attente maximum avec supplément.', <>
        {field('freeWaitMin', 'Attente offerte', 'Comprise dans le prix', { unit: 'min' })}
        {field('maxWaitMin', 'Attente maximum', 'Au-delà de l’offerte, avec supplément', { unit: 'min' })}
        {field('extraWaitFee', 'Supplément d’attente', `Jusqu’à ${draft.maxWaitMin || '…'} min`, { step: 50 })}
      </>)}

      {group('Aller-retour', 'La remise s’applique sur la somme aller + retour. Le code de l’étape part par SMS à la personne sur place quand le coursier récupère au départ.', <>
        {field('roundTripDiscountPct', 'Remise aller-retour', 'Sur la somme aller + retour', { unit: '%' })}
        {field('stopCodeMaxTries', 'Essais du code de l’étape', 'Ensuite, le coursier appelle ou signale un problème', { unit: '', aria: 'Nombre d’essais du code de l’étape' })}
      </>)}

      {group('Petit mot', 'Mot écrit ou vocal envoyé par SMS au destinataire une fois livré.', <>
        {field('voiceMaxSec', 'Durée du vocal', 'Enregistrement le plus long', { unit: 's' })}
        {field('voiceTtlDays', 'Lien d’écoute valable', 'Après la livraison', { unit: 'j', aria: 'Validité du lien d’écoute en jours' })}
        {field('messageMaxLen', 'Longueur du mot écrit', 'Le SMS reste d’un seul message (environ 130 caractères gardés)', { unit: 'car.', aria: 'Longueur du mot écrit en caractères' })}
      </>)}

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
          <div style={{ flex: 1, minWidth: 240 }}>
            <span style={{ fontSize: 13, fontWeight: 700 }}>Enregistrer ces changements ?</span>
            <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 12.5, fontWeight: 600 }}>
              {changes.map(c => <li key={c}>{c}</li>)}
            </ul>
          </div>
          <button onClick={() => setConfirming(false)} disabled={busy} style={{ ...btn('transparent', busy), color: 'var(--text-muted)', border: '1px solid rgba(0,119,182,.25)' }}>Retour</button>
          <button onClick={save} disabled={busy || !valid} style={btn('var(--primary)', busy || !valid)}>{busy ? '…' : 'Confirmer'}</button>
        </div>
      )}
      {!isSuper && <p style={{ color: 'var(--text-muted)', fontSize: 11.5, marginTop: 10 }}>Seul le super admin peut modifier ces réglages.</p>}
      {!valid && (
        <ul style={{ color: '#dc2626', fontSize: 12, marginTop: 8, paddingLeft: 18 }}>
          {problems.map(p => <li key={p}>{p}</li>)}
        </ul>
      )}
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
