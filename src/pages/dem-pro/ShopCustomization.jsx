import { useState, useRef } from 'react'
import { X, ImagePlus, ImageOff, Star, Lock, Clock, Copy, Pencil, Trash2, Store, Tags, Globe, EyeOff } from 'lucide-react'
import api from '../../lib/api'
import { glassSolid, glassInput } from '../../lib/glassStyles'
import { formatCount } from '../../lib/format'

// ── Boutique du commerçant modifiée par le support (onglet Boutique) ─────────
// Tout ce que le commerçant règle lui-même dans son app, mêmes règles d'offre
// (admin.dem-pro-shop.service.js côté serveur) :
//   - Vitrine : logo (toutes offres), bannière et message (Business et
//     Premium) — POST/DELETE /admin/dem-pro/:id/storefront/{logo,banner},
//     PATCH /admin/dem-pro/:id/storefront ;
//   - Réglages de la boutique : PATCH /admin/dem-pro/:id/shop ;
//   - En ligne / hors ligne : PATCH /admin/dem-pro/:id/shop/online (motif
//     obligatoire hors ligne, le commerçant est prévenu) ;
//   - Catalogues : POST /admin/dem-pro/:id/catalogues (créer / ranger),
//     PATCH et DELETE /admin/dem-pro/:id/catalogues/:name.
// Lecture seule sans le droit d'édition : mêmes champs, désactivés.

// Palette fermée, mêmes clés que le serveur (dem_pro.shop.js) et mêmes
// couleurs que la boutique publique
const ACCENTS = {
  dem: ['DEM', '#0086C8'], ocean: ['Océan', '#1D4ED8'], emerald: ['Émeraude', '#047857'],
  terracotta: ['Terracotta', '#C2410C'], gold: ['Or', '#A16207'], rose: ['Rose', '#BE185D'],
  violet: ['Violet', '#6D28D9'], charcoal: ['Anthracite', '#111827'],
}
const DAYS = [['mon', 'Lundi'], ['tue', 'Mardi'], ['wed', 'Mercredi'], ['thu', 'Jeudi'], ['fri', 'Vendredi'], ['sat', 'Samedi'], ['sun', 'Dimanche']]
const TEXT_LIMITS = { description: 280, area: 60, announcement: 100, pauseMessage: 120 }
const EDITABLE = ['description', 'area', 'accent', 'layout', 'hours', 'open', 'pauseMessage', 'announcement', 'whatsapp', 'whatsappEnabled', 'instagram', 'tiktok', 'facebook']
const MAX_IMAGE_BYTES = 5 * 1024 * 1024 // même limite que le serveur

const errMsg = (e) => e?.response?.data?.message ?? e?.message ?? 'Erreur.'
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
const toDraft = (s) => Object.fromEntries(EDITABLE.map(k => [k, s?.[k] ?? (
  k === 'open' ? true : k === 'accent' ? 'dem' : k === 'layout' ? 'grid' : k === 'whatsappEnabled' ? false : k === 'hours' ? null : ''
)]))

function checkImage(file) {
  if (!file.type.startsWith('image/')) return 'Choisissez une image (JPG, PNG…).'
  if (file.size > MAX_IMAGE_BYTES) return "L'image dépasse 5 Mo."
  return null
}

// ── Boutique en ligne / hors ligne ──────────────────────────────────────────
// Hors ligne par l'équipe : motif montré au commerçant, qui ne peut plus la
// remettre lui-même. Hors ligne par le commerçant : l'équipe peut la remettre
// (à sa demande) ou la verrouiller avec un motif.
const OFFLINE_REASONS = [
  'Produits non autorisés sur DEM',
  'Informations de la boutique à corriger',
  'Plaintes répétées de clients',
  'Vérification du compte en cours',
  'À la demande du commerçant',
]
const REASON_MAX = 200

const fmtDay = (d) => (d ? new Date(d).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null)

export function ShopOnlinePanel({ accountId, settings, editable, onChanged }) {
  const [asking, setAsking] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const online = settings.online !== false
  const off = settings.offline
  const byDem = !online && off?.by === 'DEM'

  async function send(value, why) {
    setBusy(true); setError('')
    try {
      await api.patch(`/admin/dem-pro/${accountId}/shop/online`, value ? { online: true } : { online: false, reason: why })
      setAsking(false)
      onChanged(value ? 'Boutique remise en ligne : le commerçant est prévenu.' : 'Boutique mise hors ligne : le commerçant est prévenu.')
    } catch (e) {
      setError(errMsg(e))
    } finally { setBusy(false) }
  }

  const status = online
    ? { color: 'var(--success)', bg: 'rgba(16,185,129,.10)', Icon: Globe, title: 'En ligne', text: 'Visible sur son lien de commande et sur DEM Market.' }
    : byDem
      ? { color: 'var(--danger)', bg: 'rgba(239,68,68,.08)', Icon: Lock, title: 'Hors ligne · par l\'équipe DEM', text: `${off?.reason ? `Motif : ${off.reason}. ` : ''}Le commerçant ne peut pas la remettre en ligne lui-même.` }
      : { color: '#64748b', bg: 'rgba(100,116,139,.10)', Icon: EyeOff, title: 'Hors ligne · par le commerçant', text: 'Il peut la remettre en ligne depuis son app ou pro.dem.sn.' }
  const Icon = status.Icon
  const reasonOk = reason.trim().length >= 3

  return (
    <div style={{ ...onlineRow, background: status.bg, borderLeft: `3px solid ${status.color}` }}>
      <Icon size={18} style={{ color: status.color, flexShrink: 0 }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: status.color }}>
          {status.title}
          {!online && fmtDay(off?.at) && <span style={{ fontWeight: 500, color: 'var(--text-muted)' }}> · depuis le {fmtDay(off.at)}</span>}
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{status.text}</div>
        {online && settings.onlineSalesAllowed === false && (
          <div style={{ fontSize: 12, color: '#b45309', marginTop: 4 }}>Son offre ne comprend pas la vente en ligne : la boutique n'est pas publiée tant qu'il n'a pas une offre qui l'inclut.</div>
        )}
        {error && !asking && <div style={errorStyle}>{error}</div>}
      </div>
      {editable && (
        <div style={{ display: 'flex', gap: 6, flexShrink: 0, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {!online && <button onClick={() => send(true)} disabled={busy} style={btnPrimarySm}>{busy ? 'Envoi…' : 'Remettre en ligne'}</button>}
          {(online || !byDem) && (
            <button onClick={() => { setReason(''); setError(''); setAsking(true) }} disabled={busy} style={{ ...btnOutlineSm, color: 'var(--danger)', borderColor: 'rgba(239,68,68,.35)' }}>
              <EyeOff size={13} /> {online ? 'Mettre hors ligne' : 'Verrouiller hors ligne'}
            </button>
          )}
          {byDem && <button onClick={() => { setReason(off?.reason ?? ''); setError(''); setAsking(true) }} disabled={busy} style={btnOutlineSm}><Pencil size={13} /> Modifier le motif</button>}
        </div>
      )}

      {asking && (
        <div style={overlay} onClick={() => !busy && setAsking(false)}>
          <div style={box} onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Mettre la boutique hors ligne">
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: 6 }}>
              <div style={{ fontSize: 16, fontWeight: 700 }}>{byDem ? 'Modifier le motif' : 'Mettre la boutique hors ligne'}</div>
              <button onClick={() => setAsking(false)} disabled={busy} style={{ ...btnIcon, marginLeft: 'auto' }} aria-label="Fermer"><X size={16} /></button>
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.55, marginBottom: 14 }}>
              Sa boutique disparaît de son lien de commande et de DEM Market. Les commandes déjà reçues continuent.
              Le commerçant reçoit une notification avec ce motif et ne pourra pas la remettre en ligne lui-même.
            </div>
            <div style={label}>Motif (montré au commerçant)</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
              {OFFLINE_REASONS.map(r => (
                <button key={r} type="button" onClick={() => setReason(r)} style={{ ...segBtn, ...(reason === r && segOn), fontSize: 11.5, padding: '4px 10px' }}>{r}</button>
              ))}
            </div>
            <textarea rows={3} value={reason} maxLength={REASON_MAX} onChange={e => setReason(e.target.value)}
              placeholder="Choisissez un motif ou écrivez-le" style={{ ...glassInput, resize: 'vertical' }} autoFocus />
            <div style={{ ...hintStyle, textAlign: 'right' }}>{reason.length}/{REASON_MAX}</div>
            {error && <div style={errorStyle}>{error}</div>}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
              <button onClick={() => setAsking(false)} disabled={busy} style={btnOutlineSm}>Annuler</button>
              <button onClick={() => send(false, reason.trim())} disabled={busy || !reasonOk} style={{ ...btnDangerSm, ...((!reasonOk || busy) && disabledStyle) }}>
                {busy ? 'Envoi…' : byDem ? 'Enregistrer le motif' : 'Mettre hors ligne'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Vitrine : logo, bannière, message, produits à la une ─────────────────────
export function StorefrontPanel({ accountId, storefront: sf, options, products, editable, onChanged }) {
  const allowed = !!sf.brandingAllowed
  const textMax = options?.bannerTextMax ?? sf.bannerTextMax ?? 60
  const maxFeatured = options?.maxFeatured ?? sf.maxFeatured ?? 2
  const [text, setText] = useState(sf.bannerText ?? '')
  const [busy, setBusy] = useState(null) // 'logo' | 'banner' | 'text'
  const [error, setError] = useState('')
  const logoInput = useRef(null)
  const bannerInput = useRef(null)
  const base = `/admin/dem-pro/${accountId}/storefront`
  const byId = new Map(products.map(p => [p.id, p]))
  const featured = (sf.featuredProductIds ?? []).map(id => byId.get(id)?.name ?? 'Produit')

  async function run(kind, request, message) {
    setBusy(kind); setError('')
    try {
      await request()
      onChanged(message)
    } catch (e) {
      setError(errMsg(e))
    } finally { setBusy(null) }
  }

  function pick(kind, e) {
    const file = e.target.files?.[0]
    e.target.value = '' // permet de re-choisir le même fichier
    if (!file) return
    const problem = checkImage(file)
    if (problem) { setError(problem); return }
    const fd = new FormData()
    fd.append('file', file)
    run(kind, () => api.post(`${base}/${kind}`, fd, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 60000 }),
      kind === 'logo' ? 'Logo enregistré.' : 'Bannière enregistrée.')
  }

  const textDirty = text.trim() !== (sf.bannerText ?? '')

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {!allowed && (
        <div style={note}>
          <Lock size={13} /> Bannière, message et produits à la une : offres Business et Premium seulement.
          Ce compte n'en a pas dans son offre{sf.banner || sf.bannerText ? ' (ses réglages restent enregistrés mais ne sont pas affichés)' : ''}.
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 18, alignItems: 'start' }}>
        {/* Logo */}
        <div>
          <div style={label}>Logo</div>
          <div style={{ ...logoBox, ...(sf.displayedLogo && { backgroundImage: `url(${sf.displayedLogo})` }) }} title={sf.logo ? 'Logo de la boutique' : sf.displayedLogo ? 'Photo du compte, utilisée tant qu\'il n\'y a pas de logo' : 'Aucun logo'}>
            {!sf.displayedLogo && <Store size={26} />}
          </div>
          {!sf.logo && sf.displayedLogo && <div style={{ ...hintStyle, maxWidth: 96 }}>Photo du compte</div>}
          {editable && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
              <button onClick={() => logoInput.current?.click()} disabled={!!busy} style={btnOutlineSm}>
                <ImagePlus size={13} /> {busy === 'logo' ? 'Envoi…' : sf.logo ? 'Remplacer' : 'Envoyer'}
              </button>
              {sf.logo && (
                <button onClick={() => run('logo', () => api.delete(`${base}/logo`), 'Logo retiré.')} disabled={!!busy} style={{ ...btnOutlineSm, color: 'var(--danger)' }}>
                  <ImageOff size={13} /> Retirer
                </button>
              )}
              <input ref={logoInput} type="file" accept="image/*" hidden onChange={e => pick('logo', e)} />
            </div>
          )}
        </div>

        {/* Bannière */}
        <div style={{ minWidth: 0 }}>
          <div style={label}>Bannière</div>
          <div style={{ ...bannerBox, ...(sf.banner && { backgroundImage: `url(${sf.banner})` }), ...(!allowed && sf.banner && { opacity: 0.5 }) }}>
            {!sf.banner && (
              <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, fontSize: 12 }}>
                <ImagePlus size={20} /> Aucune bannière
              </span>
            )}
            {sf.banner && allowed && sf.bannerText && <span style={bannerCaption}>{sf.bannerText}</span>}
          </div>
          <div style={hintStyle}>Photo horizontale, JPG ou PNG, 5 Mo maximum. En haut de la boutique en ligne.</div>
          {editable && (
            <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
              <button
                onClick={() => bannerInput.current?.click()}
                disabled={!!busy || !allowed}
                title={allowed ? undefined : "Ce compte n'a pas la bannière dans son offre (Business et Premium)."}
                style={{ ...btnOutlineSm, ...(!allowed && disabledStyle) }}
              ><ImagePlus size={13} /> {busy === 'banner' ? 'Envoi…' : sf.banner ? 'Remplacer' : 'Envoyer'}</button>
              {sf.banner && (
                <button onClick={() => run('banner', () => api.delete(`${base}/banner`), 'Bannière retirée.')} disabled={!!busy} style={{ ...btnOutlineSm, color: 'var(--danger)' }}>
                  <ImageOff size={13} /> Retirer
                </button>
              )}
              <input ref={bannerInput} type="file" accept="image/*" hidden onChange={e => pick('banner', e)} />
            </div>
          )}
        </div>
      </div>

      {/* Message de bannière */}
      <div>
        <div style={{ ...label, display: 'flex', justifyContent: 'space-between' }}>
          <span>Message de la bannière</span><span>{text.length}/{textMax}</span>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            value={text}
            maxLength={textMax}
            disabled={!editable || (!allowed && !text)}
            onChange={e => setText(e.target.value)}
            placeholder={allowed ? 'Ex : La mode wax livrée chez vous' : 'Non inclus dans son offre'}
            style={{ ...glassInput, ...((!editable || (!allowed && !text)) && disabledStyle) }}
          />
          {editable && textDirty && (
            <>
              <button onClick={() => setText(sf.bannerText ?? '')} disabled={!!busy} style={btnOutlineSm}>Annuler</button>
              <button
                onClick={() => run('text', () => api.patch(base, { bannerText: text.trim() }), text.trim() ? 'Message de bannière enregistré.' : 'Message de bannière retiré.')}
                disabled={!!busy}
                style={btnPrimarySm}
              >{busy === 'text' ? 'Enregistrement…' : 'Enregistrer'}</button>
            </>
          )}
        </div>
      </div>

      {/* Produits à la une */}
      <div>
        <div style={label}>Produits à la une · {featured.length}/{maxFeatured}</div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {featured.length === 0
            ? <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Aucun.{editable && allowed ? " Utilisez l'étoile dans la liste des produits ci-dessous." : ''}</span>
            : featured.map((name, i) => (
              <span key={i} style={featuredChip}><Star size={12} fill="#f59e0b" color="#f59e0b" /> {name}</span>
            ))}
        </div>
      </div>

      {error && <div style={errorStyle}>{error}</div>}
    </div>
  )
}

// ── Réglages de la boutique (description, statut, couleur, horaires…) ────────
export function ShopSettingsPanel({ accountId, settings, editable, onChanged }) {
  const [initial] = useState(() => toDraft(settings))
  const [draft, setDraft] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (k, v) => setDraft(d => ({ ...d, [k]: v }))
  const dirty = !same(draft, initial)
  const disabled = !editable || saving

  async function save() {
    const body = Object.fromEntries(EDITABLE.filter(k => !same(draft[k], initial[k])).map(k => [k, draft[k] === '' ? null : draft[k]]))
    if (draft.whatsappEnabled && !String(draft.whatsapp ?? '').trim()) { setError("Renseignez le numéro WhatsApp de la boutique avant de l'afficher."); return }
    setSaving(true); setError('')
    try {
      await api.patch(`/admin/dem-pro/${accountId}/shop`, body)
      onChanged('Réglages de la boutique enregistrés.')
    } catch (e) {
      setError(errMsg(e))
    } finally { setSaving(false) }
  }

  const text = (k, labelText, placeholder, multiline = false) => {
    const v = draft[k] ?? ''
    const props = { value: v, maxLength: TEXT_LIMITS[k], disabled, placeholder, onChange: e => set(k, e.target.value), style: { ...glassInput, ...(disabled && disabledStyle), ...(multiline && { resize: 'vertical' }) } }
    return (
      <div>
        <div style={{ ...label, display: 'flex', justifyContent: 'space-between' }}><span>{labelText}</span><span>{v.length}/{TEXT_LIMITS[k]}</span></div>
        {multiline ? <textarea rows={3} {...props} /> : <input {...props} />}
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={grid2}>
        {/* Statut */}
        <div style={card}>
          <div style={cardTitle}>Statut</div>
          <Toggle checked={!!draft.open} disabled={disabled} onChange={v => set('open', v)} label={draft.open ? 'Ouverte aux commandes' : 'En pause : la page reste visible, les commandes sont refusées'} />
          {!draft.open && <div style={{ marginTop: 10 }}>{text('pauseMessage', 'Message affiché pendant la pause', 'Ex : Fermé pour Tabaski, retour lundi')}</div>}
        </div>

        {/* Affichage */}
        <div style={card}>
          <div style={cardTitle}>Couleur et affichage</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }} role="radiogroup" aria-label="Couleur de la boutique">
            {Object.entries(ACCENTS).map(([k, [name, hex]]) => (
              <button
                key={k} type="button" role="radio" aria-checked={draft.accent === k} title={name}
                disabled={disabled} onClick={() => set('accent', k)}
                style={{ ...swatch, background: hex, outline: draft.accent === k ? `2px solid ${hex}` : 'none', outlineOffset: 2, cursor: disabled ? 'default' : 'pointer' }}
              />
            ))}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', margin: '6px 0 12px' }}>Couleur : {ACCENTS[draft.accent]?.[0] ?? draft.accent}</div>
          <div style={{ display: 'flex', gap: 6 }}>
            {[['grid', 'Grille'], ['list', 'Liste']].map(([k, name]) => (
              <button key={k} type="button" disabled={disabled} onClick={() => set('layout', k)} style={{ ...segBtn, ...(draft.layout === k && segOn), ...(disabled && { cursor: 'default' }) }}>{name}</button>
            ))}
          </div>
        </div>
      </div>

      <div style={grid2}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {text('description', 'Description', 'Présentation de la boutique en quelques phrases.', true)}
          {text('area', 'Quartier affiché', 'Ex : Médina, Dakar')}
          {text('announcement', 'Annonce (bandeau en haut de la boutique)', 'Ex : Nouvelle collection disponible')}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <div style={label}>WhatsApp de la boutique</div>
            <input value={draft.whatsapp ?? ''} disabled={disabled} inputMode="tel" placeholder="77 123 45 67" onChange={e => set('whatsapp', e.target.value)} style={{ ...glassInput, ...(disabled && disabledStyle) }} />
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, marginTop: 6, color: 'var(--text-muted)', cursor: disabled ? 'default' : 'pointer' }}>
              <input type="checkbox" checked={!!draft.whatsappEnabled} disabled={disabled} onChange={e => set('whatsappEnabled', e.target.checked)} />
              Afficher le bouton WhatsApp sur la boutique
            </label>
          </div>
          {[['instagram', 'Instagram', '@maboutique'], ['tiktok', 'TikTok', '@maboutique'], ['facebook', 'Facebook', 'Nom de la page']].map(([k, name, ph]) => (
            <div key={k}>
              <div style={{ ...label, display: 'flex', alignItems: 'center', gap: 6 }}>
                <span>{name}</span>
                {(settings.socialHidden ?? []).includes(k) && <span style={maskedChip}><EyeOff size={11} /> Masqué sur sa boutique</span>}
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <input value={draft[k] ?? ''} disabled={disabled} placeholder={ph} onChange={e => set(k, e.target.value)} style={{ ...glassInput, ...(disabled && disabledStyle), flex: 1 }} />
                {editable && (settings[k] || (settings.socialHidden ?? []).includes(k)) && (
                  <SocialMaskButton accountId={accountId} network={k} name={name} hidden={(settings.socialHidden ?? []).includes(k)} onChanged={onChanged} />
                )}
              </div>
            </div>
          ))}
          {(settings.socialHidden ?? []).length > 0 && settings.socialHiddenReason && (
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Motif montré au commerçant : {settings.socialHiddenReason}</div>
          )}
        </div>
      </div>

      <div style={card}>
        <div style={cardTitle}>Horaires d'ouverture <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>· informatifs, ne bloquent pas les commandes</span></div>
        <HoursEditor hours={draft.hours} disabled={disabled} onChange={v => set('hours', v)} />
      </div>

      {error && <div style={errorStyle}>{error}</div>}
      {editable && dirty && (
        <div style={saveBar}>
          <span style={{ fontSize: 12, fontWeight: 600 }}>Modifications non enregistrées</span>
          <div style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
            <button onClick={() => { setDraft(initial); setError('') }} disabled={saving} style={btnOutlineSm}>Annuler</button>
            <button onClick={save} disabled={saving} style={btnPrimarySm}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
          </div>
        </div>
      )}
    </div>
  )
}

// Masquer / ré-afficher un réseau sur la boutique publique (PATCH
// /admin/dem-pro/:id/shop/social) : motif obligatoire pour masquer
const SOCIAL_REASONS = [
  'Compte qui n\'appartient pas à la boutique',
  'Contenu non conforme',
  'Redirige les clients hors de DEM',
  'Lien invalide ou inactif',
]

function SocialMaskButton({ accountId, network, name, hidden, onChanged }) {
  const [asking, setAsking] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const reasonOk = reason.trim().length >= 3

  async function send(hide) {
    setBusy(true); setError('')
    try {
      await api.patch(`/admin/dem-pro/${accountId}/shop/social`, hide ? { network, hidden: true, reason: reason.trim() } : { network, hidden: false })
      setAsking(false)
      onChanged(hide ? `${name} masqué sur sa boutique : le commerçant est prévenu.` : `${name} de nouveau affiché sur sa boutique.`)
    } catch (e) {
      setError(errMsg(e))
    } finally { setBusy(false) }
  }

  return (
    <>
      {hidden
        ? <button type="button" onClick={() => send(false)} disabled={busy} style={btnOutlineSm} title={`Afficher à nouveau ${name} sur sa boutique`}><Globe size={13} /> {busy ? '…' : 'Ré-afficher'}</button>
        : <button type="button" onClick={() => { setReason(''); setError(''); setAsking(true) }} disabled={busy} style={{ ...btnOutlineSm, color: 'var(--danger)', borderColor: 'rgba(239,68,68,.35)' }} title={`Ne plus afficher ${name} sur sa boutique`}><EyeOff size={13} /> Masquer</button>}
      {error && !asking && <span role="alert" style={{ ...errorStyle, marginTop: 0, alignSelf: 'center' }}>{error}</span>}
      {asking && (
        <div style={overlay} onClick={() => !busy && setAsking(false)}>
          <div style={box} onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={`Masquer ${name}`}>
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: 6 }}>
              <div style={{ fontSize: 16, fontWeight: 700 }}>Masquer {name} sur sa boutique</div>
              <button onClick={() => setAsking(false)} disabled={busy} style={{ ...btnIcon, marginLeft: 'auto' }} aria-label="Fermer"><X size={16} /></button>
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.55, marginBottom: 14 }}>
              Le lien {name} n'est plus affiché à ses clients, même s'il change l'identifiant. Il reste enregistré sur son compte.
              Le commerçant reçoit une notification avec ce motif ; seule l'équipe peut le ré-afficher.
            </div>
            <div style={label}>Motif (montré au commerçant)</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
              {SOCIAL_REASONS.map(r => (
                <button key={r} type="button" onClick={() => setReason(r)} style={{ ...segBtn, ...(reason === r && segOn), fontSize: 11.5, padding: '4px 10px' }}>{r}</button>
              ))}
            </div>
            <textarea rows={3} value={reason} maxLength={REASON_MAX} onChange={e => setReason(e.target.value)}
              placeholder="Choisissez un motif ou écrivez-le" style={{ ...glassInput, resize: 'vertical' }} autoFocus />
            <div style={{ ...hintStyle, textAlign: 'right' }}>{reason.length}/{REASON_MAX}</div>
            {error && <div style={errorStyle}>{error}</div>}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
              <button onClick={() => setAsking(false)} disabled={busy} style={btnOutlineSm}>Annuler</button>
              <button onClick={() => send(true)} disabled={busy || !reasonOk} style={{ ...btnDangerSm, ...((!reasonOk || busy) && disabledStyle) }}>
                {busy ? 'Envoi…' : `Masquer ${name}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function Toggle({ checked, onChange, label: text, disabled }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <button
        type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}
        style={{
          width: 38, height: 22, borderRadius: 11, border: 'none', padding: 2, flexShrink: 0,
          background: checked ? 'var(--success)' : '#cbd5e1', cursor: disabled ? 'default' : 'pointer',
          display: 'flex', justifyContent: checked ? 'flex-end' : 'flex-start', opacity: disabled ? 0.7 : 1,
        }}
      ><span style={{ width: 18, height: 18, borderRadius: '50%', background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,.2)' }} /></button>
      <span style={{ fontSize: 13, fontWeight: 600 }}>{text}</span>
    </div>
  )
}

// Un créneau par jour (comme l'espace du commerçant sur ordinateur)
function HoursEditor({ hours, disabled, onChange }) {
  if (!hours) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: 'var(--text-muted)' }}>
        Aucun horaire affiché.
        {!disabled && (
          <button onClick={() => onChange(Object.fromEntries(DAYS.map(([d]) => [d, d === 'sun' ? [] : [['09:00', '19:00']]])))} style={btnOutlineSm}>
            <Clock size={13} /> Ajouter des horaires
          </button>
        )}
      </div>
    )
  }
  const get = d => hours?.[d]?.[0] ?? null
  const setDay = (d, slot) => onChange({ ...hours, [d]: slot ? [slot] : [] })
  const copyAll = () => { const s = get('mon') ?? ['09:00', '19:00']; onChange(Object.fromEntries(DAYS.map(([d]) => [d, [s]]))) }
  const timeStyle = { ...glassInput, width: 110, padding: '5px 8px', fontSize: 13, ...(disabled && disabledStyle) }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {DAYS.map(([d, name]) => {
        const slot = get(d)
        return (
          <div key={d} style={{ display: 'grid', gridTemplateColumns: '140px 1fr', alignItems: 'center', gap: 10 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: disabled ? 'default' : 'pointer' }}>
              <input type="checkbox" checked={!!slot} disabled={disabled} onChange={e => setDay(d, e.target.checked ? ['09:00', '19:00'] : null)} />
              {name}
            </label>
            {slot ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input type="time" value={slot[0]} disabled={disabled} aria-label={`${name}, ouverture`} onChange={e => setDay(d, [e.target.value, slot[1]])} style={timeStyle} />
                <span style={{ color: 'var(--text-muted)' }}>–</span>
                <input type="time" value={slot[1]} disabled={disabled} aria-label={`${name}, fermeture`} onChange={e => setDay(d, [slot[0], e.target.value])} style={timeStyle} />
                {hours[d]?.length > 1 && <span style={hintStyle}>+ {hours[d].length - 1} autre{hours[d].length > 2 ? 's' : ''} créneau{hours[d].length > 2 ? 'x' : ''} (remplacé{hours[d].length > 2 ? 's' : ''} si vous modifiez ce jour)</span>}
              </div>
            ) : <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Fermé</span>}
          </div>
        )
      })}
      {!disabled && (
        <div style={{ display: 'flex', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
          <button onClick={copyAll} style={btnOutlineSm}><Copy size={13} /> Copier le lundi sur tous les jours</button>
          <button onClick={() => onChange(null)} style={btnOutlineSm}><X size={13} /> Ne pas afficher d'horaires</button>
        </div>
      )}
    </div>
  )
}

// ── Catalogues : créer (ranger des produits), renommer, supprimer ────────────
// Un catalogue = un nom partagé par des produits : il existe tant qu'il range
// au moins un produit. Le supprimer ne supprime pas ses produits.
export function CataloguesModal({ accountId, categories, products, limits, onClose, onChanged }) {
  const [renaming, setRenaming] = useState(null) // { from, name }
  const [deleting, setDeleting] = useState(null) // nom
  const [newName, setNewName] = useState('')
  const [selected, setSelected] = useState(() => new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const base = `/admin/dem-pro/${accountId}/catalogues`
  const allowed = !!limits?.cataloguesAllowed
  const max = limits?.maxCatalogues ?? null

  const typed = newName.trim()
  const existing = categories.find(c => c.name.toLowerCase() === typed.toLowerCase())
  // Catalogues qui resteront après le déplacement (un catalogue vidé par ce
  // déplacement ne compte plus)
  const remaining = categories.filter(c => {
    const moved = products.filter(p => selected.has(p.id) && (p.category?.trim() || null) === c.name).length
    return c.products - moved > 0
  }).length
  const atMax = !existing && typed !== '' && max != null && remaining >= max

  async function run(request, message, reset) {
    setBusy(true); setError(''); setDone('')
    try {
      const { data } = await request()
      reset?.()
      setDone(data?.message ?? message)
      onChanged(data?.message ?? message)
    } catch (e) {
      setError(errMsg(e))
    } finally { setBusy(false) }
  }

  const toggle = id => setSelected(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  return (
    <div style={overlay} onClick={onClose}>
      <div style={{ ...box, width: 560 }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
          <h2 style={{ fontSize: 17, fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}><Tags size={17} /> Catalogues du commerçant</h2>
          <button onClick={onClose} style={btnIcon} title="Fermer"><X size={16} /></button>
        </div>
        <div style={{ ...hintStyle, marginBottom: 14 }}>
          {!allowed
            ? "Ce compte n'a pas les catalogues dans son offre : vous pouvez seulement supprimer ceux qui restent (leurs produits sont gardés, sans catalogue)."
            : `Un catalogue regroupe des produits dans l'app du commerçant et sur sa boutique en ligne.${max != null ? ` Maximum de son offre : ${formatCount(max)} catalogue${max > 1 ? 's' : ''}.` : ''}`}
        </div>

        {/* Catalogues existants */}
        {categories.length === 0 ? (
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 14 }}>Aucun catalogue pour l'instant.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 16 }}>
            {categories.map(c => (
              <div key={c.name} style={row}>
                {renaming?.from === c.name ? (
                  <>
                    <input value={renaming.name} maxLength={40} autoFocus onChange={e => setRenaming({ ...renaming, name: e.target.value })} style={{ ...glassInput, padding: '5px 8px', fontSize: 13 }} />
                    <button onClick={() => setRenaming(null)} disabled={busy} style={btnOutlineSm}>Annuler</button>
                    <button
                      onClick={() => run(() => api.patch(`${base}/${encodeURIComponent(c.name)}`, { name: renaming.name.trim() }), 'Catalogue renommé.', () => setRenaming(null))}
                      disabled={busy || !renaming.name.trim() || renaming.name.trim() === c.name}
                      style={btnPrimarySm}
                    >Renommer</button>
                  </>
                ) : deleting === c.name ? (
                  <>
                    <span style={{ fontSize: 12, flex: 1 }}>Supprimer « {c.name} » ? Ses {formatCount(c.products)} produit{c.products > 1 ? 's' : ''} passent « Sans catalogue ».</span>
                    <button onClick={() => setDeleting(null)} disabled={busy} style={btnOutlineSm}>Annuler</button>
                    <button onClick={() => run(() => api.delete(`${base}/${encodeURIComponent(c.name)}`), 'Catalogue supprimé.', () => setDeleting(null))} disabled={busy} style={btnDangerSm}>Supprimer</button>
                  </>
                ) : (
                  <>
                    <span style={{ fontSize: 13, fontWeight: 600, flex: 1 }}>{c.name} <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>· {formatCount(c.products)} produit{c.products > 1 ? 's' : ''}</span></span>
                    <button onClick={() => { setDeleting(null); setDone(''); setRenaming({ from: c.name, name: c.name }) }} disabled={busy || !allowed} title={allowed ? 'Renommer (un nom déjà utilisé fusionne les deux catalogues)' : "Ce compte n'a pas les catalogues dans son offre."} style={{ ...btnIcon, ...(!allowed && disabledStyle) }}><Pencil size={14} /></button>
                    <button onClick={() => { setRenaming(null); setDone(''); setDeleting(c.name) }} disabled={busy} title="Supprimer le catalogue (les produits sont gardés)" style={{ ...btnIcon, color: 'var(--danger)' }}><Trash2 size={14} /></button>
                  </>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Nouveau catalogue / ranger des produits */}
        {allowed && (
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Nouveau catalogue</div>
            <input value={newName} maxLength={40} onChange={e => setNewName(e.target.value)} placeholder="Ex : Boissons, Plats" style={glassInput} />
            <div style={{ ...hintStyle, color: atMax ? 'var(--danger)' : existing ? 'var(--primary)' : hintStyle.color }}>
              {atMax
                ? `Ce compte a déjà ${formatCount(remaining)} catalogue${remaining > 1 ? 's' : ''}, le maximum de son offre.`
                : existing
                  ? `« ${existing.name} » existe déjà : les produits choisis y seront rangés.`
                  : 'Choisissez au moins un produit à y ranger : un catalogue existe tant qu\'il contient un produit.'}
            </div>
            <div style={{ maxHeight: 220, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 8, marginTop: 10 }}>
              {products.length === 0
                ? <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: 10 }}>Aucun produit : ajoutez d'abord un produit.</div>
                : products.map(p => (
                  <label key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', fontSize: 13, cursor: 'pointer', borderBottom: '1px solid var(--border)' }}>
                    <input type="checkbox" checked={selected.has(p.id)} onChange={() => toggle(p.id)} />
                    <span style={{ flex: 1 }}>{p.name}</span>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{p.category?.trim() || 'Sans catalogue'}</span>
                  </label>
                ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}>
              <button
                onClick={() => run(() => api.post(base, { name: typed, productIds: [...selected] }), 'Catalogue créé.', () => { setNewName(''); setSelected(new Set()) })}
                disabled={busy || !typed || selected.size === 0 || atMax}
                style={{ ...btnPrimarySm, ...((busy || !typed || selected.size === 0 || atMax) && disabledStyle) }}
              >{existing ? `Ranger ${formatCount(selected.size)} produit${selected.size > 1 ? 's' : ''} dans « ${existing.name} »` : `Créer avec ${formatCount(selected.size)} produit${selected.size > 1 ? 's' : ''}`}</button>
            </div>
          </div>
        )}

        {error && <div style={errorStyle}>{error}</div>}
        {done && !error && <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--success)', marginTop: 8 }}>{done}</div>}
      </div>
    </div>
  )
}

// Au-dessus de la fiche commerçant (zIndex 300) ; fond opaque pour rester lisible
const overlay      = { position: 'fixed', inset: 0, background: 'rgba(0,40,80,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 310 }
const box          = { ...glassSolid, width: 480, maxWidth: '92vw', maxHeight: '90vh', overflowY: 'auto', borderRadius: 16, padding: 24 }
const label        = { fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }
const hintStyle    = { fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }
const note         = { display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#b45309', background: 'rgba(245,158,11,.10)', borderRadius: 8, padding: '7px 10px', flexWrap: 'wrap' }
const logoBox      = { width: 96, height: 96, borderRadius: 16, background: 'var(--surface2) center/cover no-repeat', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }
const bannerBox    = { position: 'relative', width: '100%', aspectRatio: '16 / 5', minHeight: 96, borderRadius: 12, background: 'var(--surface2) center/cover no-repeat', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', overflow: 'hidden' }
const bannerCaption = { position: 'absolute', left: 10, bottom: 8, right: 10, color: '#fff', fontSize: 13, fontWeight: 700, textShadow: '0 1px 4px rgba(0,0,0,.6)' }
const featuredChip = { display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600, background: 'rgba(245,158,11,.12)', color: '#92400e' }
const card         = { background: 'var(--surface2)', borderRadius: 10, padding: '12px 14px' }
const cardTitle    = { fontSize: 12, fontWeight: 700, marginBottom: 10 }
const grid2        = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }
const swatch       = { width: 26, height: 26, borderRadius: '50%', border: '2px solid #fff', padding: 0 }
const segBtn       = { padding: '5px 14px', borderRadius: 20, fontSize: 12, fontWeight: 600, cursor: 'pointer', border: '1px solid var(--border)', background: 'transparent', color: 'var(--text-muted)' }
const segOn        = { border: '1px solid var(--primary)', background: 'var(--primary)', color: '#fff' }
const saveBar      = { position: 'sticky', bottom: 0, display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 10, background: '#fff', border: '1px solid rgba(0,119,182,0.25)', boxShadow: '0 -4px 16px rgba(0,40,80,.08)' }
const maskedChip   = { display: 'inline-flex', alignItems: 'center', gap: 3, padding: '1px 7px', borderRadius: 10, fontSize: 10.5, fontWeight: 600, color: 'var(--danger)', background: 'rgba(239,68,68,.10)' }
const onlineRow    = { display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 10, marginBottom: 12, flexWrap: 'wrap' }
const row          = { display: 'flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 8, background: 'var(--surface2)' }
const disabledStyle = { opacity: 0.6, cursor: 'not-allowed' }
const btnOutlineSm = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5, padding: '5px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(0,119,182,0.25)', background: 'rgba(255,255,255,0.5)', color: 'var(--text-muted)', fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap' }
const btnPrimarySm = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5, padding: '5px 12px', borderRadius: 'var(--radius-sm)', border: 'none', background: 'var(--primary)', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }
const btnDangerSm  = { ...btnPrimarySm, background: 'var(--danger)' }
const btnIcon      = { background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'inline-flex', padding: 5, borderRadius: 6 }
const errorStyle   = { fontSize: 12, color: 'var(--danger)', background: 'rgba(239,68,68,.08)', borderRadius: 6, padding: '7px 10px', marginTop: 4 }
