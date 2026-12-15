// Kit visuel de l'Espace chef de flotte (maquette ordinateur validée le 15/12,
// canevas SLyGcgCunS6boRXzQGXFfj) : charte DEM claire, Montserrat, icônes en
// dégradé. Partagé par toutes les pages de /fleet.
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

export const C = {
  bg: '#F3F9FC', card: '#FFFFFF', line: '#E3EEF4', line2: '#EEF4F8',
  navy: '#03045E', text2: '#35506B', muted: '#4A6480',
  primary: '#0077B6', turquoise: '#00B4D8', soft: '#E6F7FB', soft2: '#F0FAFD', chip: '#F1F8FB',
}

export const TONES = {
  green:  { bg: '#E5F6EE', fg: '#0B6B4A', line: '#BFE6D3' },
  blue:   { bg: '#E6F2FB', fg: '#0B5A8F', line: '#B7DCEA' },
  grey:   { bg: '#EEF2F5', fg: '#4A5A6A', line: '#E3EEF4' },
  orange: { bg: '#FFF4E5', fg: '#92400E', line: '#F3DDBD', soft: '#FFF8EE' },
  red:    { bg: '#FDECEC', fg: '#9B1C22', line: '#FCA5A5', soft: '#FFF4F4' },
}

export const GRAD = {
  blue:   'linear-gradient(135deg, #48CAE4 0%, #0077B6 100%)',
  orange: 'linear-gradient(135deg, #FDBA74 0%, #D97706 100%)',
  red:    'linear-gradient(135deg, #FCA5A5 0%, #C0262D 100%)',
  gold:   'linear-gradient(135deg, #FDE68A 0%, #D97706 100%)',
  avatar: 'linear-gradient(135deg, #90E0EF 0%, #00B4D8 100%)',
}

export const ICONS = {
  flotte:  'M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z',
  people:  'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M22 21a7 7 0 0 0-4.5-6.5',
  moto:    'M5 18a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 18a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM5 15h7l3-6h3M12 15 9.5 9H6M15 6h3',
  box:     'M21 8 12 3 3 8v8l9 5 9-5V8zM3 8l9 5 9-5M12 13v8M7.5 5.5l9 5',
  pin:     'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  bell:    'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0',
  ticket:  'M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a2 2 0 0 0 0-4zM14 5v2M14 11v2M14 17v2',
  user:    'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  plus:    'M12 5v14M5 12h14',
  search:  'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  camera:  'M4 8h3l2-3h6l2 3h3v11H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  shield:  'M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6zM12 8v5M12 16v.5',
  doc:     'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M12 12v4M12 18v.5',
  docOk:   'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M9 14l2 2 4-4',
  ban:     'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM5 5l14 14',
  clock:   'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 7v5l3 2',
  info:    'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 11v6M12 7.5v.5',
  chat:    'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
  star:    'm12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  arrow:   'M5 12h14M13 6l6 6-6 6',
  chevron: 'm9 6 6 6-6 6',
  target:  'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 2v4M12 18v4M2 12h4M18 12h4',
  close:   'M6 6l12 12M18 6 6 18',
  menu:    'M4 6h16M4 12h16M4 18h16',
  logout:  'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
}

export function Icon({ d, size = 20, color = 'currentColor', width = 2, style }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color}
      strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, ...style }}>
      <path d={d} />
    </svg>
  )
}

export function IconTile({ d, grad = 'blue', size = 40, radius = 12, iconSize }) {
  return (
    <span style={{ width: size, height: size, borderRadius: radius, background: GRAD[grad], display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      <Icon d={d} size={iconSize ?? Math.round(size / 2)} color="#FFFFFF" />
    </span>
  )
}

export function Pill({ tone = 'grey', children, size = 12, style }) {
  const t = TONES[tone] ?? TONES.grey
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', padding: size > 12 ? '8px 14px' : '5px 10px', borderRadius: 999, background: t.bg, color: t.fg, fontSize: size, fontWeight: 700, whiteSpace: 'nowrap', ...style }}>
      {children}
    </span>
  )
}

export function Card({ children, style, as = 'section', ...rest }) {
  const Tag = as
  return (
    <Tag style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 20, padding: 24, display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0, ...style }} {...rest}>
      {children}
    </Tag>
  )
}

export function Label({ children, style }) {
  return <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', ...style }}>{children}</span>
}

export function PageHeader({ eyebrow, title, children }) {
  return (
    <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {eyebrow && <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.08em', color: C.primary, textTransform: 'uppercase' }}>{eyebrow}</span>}
        <h1 style={{ margin: 0, fontSize: 30, fontWeight: 800 }}>{title}</h1>
      </div>
      {children && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>{children}</div>}
    </header>
  )
}

const BTN = {
  primary: { background: C.primary, color: '#FFFFFF', border: 'none', boxShadow: '0 8px 20px rgba(0,119,182,.25)' },
  plain:   { background: C.primary, color: '#FFFFFF', border: 'none' },
  outline: { background: '#FFFFFF', color: C.navy, border: '1px solid #B7DCEA' },
  ghost:   { background: '#FFFFFF', color: C.text2, border: `1px solid ${C.line}` },
  warn:    { background: '#FFFFFF', color: TONES.orange.fg, border: `1px solid ${TONES.orange.line}` },
  warnFill:{ background: '#D97706', color: '#FFFFFF', border: 'none' },
  danger:  { background: '#FFFFFF', color: TONES.red.fg, border: `1px solid ${TONES.red.line}` },
  sos:     { background: '#C0262D', color: '#FFFFFF', border: 'none' },
}

export function Btn({ variant = 'outline', h = 44, children, style, icon, ...rest }) {
  return (
    <button type="button" {...rest} style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, height: h, padding: '0 18px',
      borderRadius: h >= 48 ? 14 : 12, fontSize: h >= 48 ? 14 : 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap',
      textDecoration: 'none', boxSizing: 'border-box', ...BTN[variant], ...style,
    }}>
      {icon && <Icon d={icon} size={18} width={2.2} />}
      {children}
    </button>
  )
}

export function LinkBtn({ to, href, variant = 'outline', h = 40, children, style, ...rest }) {
  const s = {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, height: h, padding: '0 16px',
    borderRadius: 12, fontSize: 13, fontWeight: 700, textDecoration: 'none', whiteSpace: 'nowrap', boxSizing: 'border-box',
    ...BTN[variant], boxShadow: 'none', ...style,
  }
  if (href) return <a href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" style={s} {...rest}>{children}</a>
  return <Link to={to} style={s} {...rest}>{children}</Link>
}

export function initials(name) {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  return (parts[0][0] + (parts[1]?.[0] ?? '')).toUpperCase()
}

export function Avatar({ name, url, size = 40, tone = 'blue' }) {
  const bg = tone === 'grey' ? TONES.grey.bg : tone === 'orange' ? TONES.orange.bg : tone === 'grad' ? GRAD.avatar : '#CAF0F8'
  const fg = tone === 'grey' ? TONES.grey.fg : tone === 'orange' ? TONES.orange.fg : C.navy
  if (url) {
    return <img src={url} alt="" style={{ width: size, height: size, borderRadius: size / 2, objectFit: 'cover', flexShrink: 0, background: bg }} />
  }
  return (
    <span aria-hidden="true" style={{ width: size, height: size, borderRadius: size / 2, background: bg, color: fg, fontWeight: 800, fontSize: Math.round(size / 3.1), display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      {initials(name)}
    </span>
  )
}

export const fcfa = (v) => `${Math.round(v ?? 0).toLocaleString('fr-FR')} F`

/** « +221770002201 » → « 77 000 22 01 » */
export function localPhone(phone) {
  const digits = String(phone ?? '').replace(/\D/g, '').replace(/^221/, '')
  if (digits.length !== 9) return phone ?? ''
  return `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5, 7)} ${digits.slice(7)}`
}
export const telHref = (phone) => `tel:${String(phone ?? '').replace(/[^\d+]/g, '')}`
export const waHref = (phone) => {
  const digits = String(phone ?? '').replace(/\D/g, '')
  return `https://wa.me/${digits.length === 9 ? `221${digits}` : digits}`
}

export function ago(date) {
  if (!date) return ''
  const min = Math.round((Date.now() - new Date(date).getTime()) / 60000)
  if (min < 1) return 'à l’instant'
  if (min < 60) return `il y a ${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `il y a ${h} h`
  const d = Math.round(h / 24)
  if (d === 1) return 'hier'
  return `il y a ${d} j`
}

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
export function dateFr(date, withTime = false) {
  if (!date) return ''
  const d = new Date(date)
  const base = `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
  if (!withTime) return base
  return `${d.getDate()} ${MONTHS[d.getMonth()]} à ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
export const timeFr = (date) => {
  if (!date) return ''
  const d = new Date(date)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export const errMsg = (e, fallback = 'Une erreur est survenue. Réessayez.') =>
  e?.response?.data?.message ?? (e?.message && !/status code/i.test(e.message) ? e.message : fallback)

/** Statut d'un coursier de la flotte, comme l'app (libellé + couleur). */
export function driverStatus(d) {
  if (!d) return { label: '', tone: 'grey' }
  if (d.chefDeFlotteStatus === 'PENDING') return { label: 'En attente de DEM', tone: 'orange' }
  if (d.chefDeFlotteStatus === 'REJECTED') return { label: 'Refusé', tone: 'red' }
  if (d.isActive === false) return { label: d.suspendedByMe === false ? 'Suspendu par DEM' : 'Suspendu', tone: 'red' }
  if (d.money?.feeBlocked || d.money?.shopBlocked) return { label: 'Bloqué : dette', tone: 'red' }
  if (d.onlineState === 'busy') return { label: 'En course', tone: 'blue' }
  if (d.onlineState === 'available') return { label: 'Disponible', tone: 'green' }
  return { label: 'Hors ligne', tone: 'grey' }
}

/** Chargement simple : { data, error, loading, reload }. */
export function useLoad(fn, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps)
  const reload = useCallback(async (silent = false) => {
    if (!silent) setState(s => ({ ...s, loading: true }))
    try {
      const data = await run()
      setState({ data, error: null, loading: false })
    } catch (e) {
      setState(s => ({ data: s.data, error: errMsg(e, 'Chargement impossible. Vérifiez votre connexion.'), loading: false }))
    }
  }, [run])
  useEffect(() => { reload() }, [reload])
  return { ...state, reload }
}

/** Rechargement à chaque alerte en direct (socket fleet:alert, voir fleetLive.js). */
export function useOnFleetAlert(cb) {
  useEffect(() => {
    window.addEventListener('dem:fleet-alert', cb)
    return () => window.removeEventListener('dem:fleet-alert', cb)
  }, [cb])
}

export function Loading({ label = 'Chargement…' }) {
  return (
    <div role="status" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 32, color: C.muted, fontSize: 14 }}>
      <span style={{ width: 20, height: 20, borderRadius: 10, border: `3px solid ${C.soft}`, borderTopColor: C.turquoise, animation: 'fleet-spin .8s linear infinite' }} />
      {label}
    </div>
  )
}

export function ErrorBox({ children, onRetry }) {
  if (!children) return null
  return (
    <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', borderRadius: 14, background: TONES.red.soft, border: `1px solid ${TONES.red.line}`, color: TONES.red.fg, fontSize: 14, fontWeight: 600 }}>
      <span style={{ flex: 1 }}>{children}</span>
      {onRetry && <Btn variant="danger" h={36} onClick={() => onRetry()}>Réessayer</Btn>}
    </div>
  )
}

export function Empty({ title, text, children }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '40px 16px', textAlign: 'center' }}>
      <span style={{ fontWeight: 800, fontSize: 16 }}>{title}</span>
      {text && <span style={{ fontSize: 14, color: C.muted, maxWidth: 420 }}>{text}</span>}
      {children}
    </div>
  )
}

export function Modal({ title, eyebrow, onClose, children, width = 560 }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose?.() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 400, background: 'rgba(3,4,94,.28)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()} style={{
        width, maxWidth: '100%', maxHeight: '92vh', overflowY: 'auto', boxSizing: 'border-box', background: '#FFFFFF',
        borderRadius: 20, padding: 24, display: 'flex', flexDirection: 'column', gap: 14, boxShadow: '0 24px 60px rgba(3,4,94,.18)',
      }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
            {eyebrow && <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.08em', color: C.primary, textTransform: 'uppercase' }}>{eyebrow}</span>}
            <span style={{ fontSize: 20, fontWeight: 800 }}>{title}</span>
          </div>
          <button type="button" aria-label="Fermer" onClick={onClose} style={{ width: 40, height: 40, borderRadius: 12, border: `1px solid ${C.line}`, background: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.navy }}>
            <Icon d={ICONS.close} size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export const inputStyle = {
  height: 44, borderRadius: 12, border: `1px solid ${C.line}`, padding: '0 12px', fontSize: 14, color: C.navy,
  background: '#FFFFFF', boxSizing: 'border-box', width: '100%',
}

export function Field({ label, children, hint }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 600, color: C.text2 }}>
      {label}
      {children}
      {hint && <span style={{ fontSize: 12, fontWeight: 500, color: C.muted }}>{hint}</span>}
    </label>
  )
}

/** Ligne choisissable (radio / case) au style de la maquette. */
export function ChoiceRow({ type = 'radio', name, checked, onChange, children, right, minHeight = 52, disabled }) {
  return (
    <label style={{
      display: 'flex', alignItems: 'center', gap: 12, minHeight, padding: '0 14px', borderRadius: 14, cursor: disabled ? 'not-allowed' : 'pointer',
      border: checked ? `2px solid ${C.turquoise}` : `1px solid ${C.line}`, background: checked ? C.soft2 : '#FFFFFF',
      fontSize: 14, fontWeight: checked ? 700 : 600, opacity: disabled ? .55 : 1,
    }}>
      <input type={type} name={name} checked={checked} onChange={onChange} disabled={disabled} style={{ accentColor: C.primary, width: 18, height: 18, flexShrink: 0 }} />
      <span style={{ flex: 1, minWidth: 0 }}>{children}</span>
      {right}
    </label>
  )
}

/** Pastilles de filtre (Tous · 5, Disponibles · 2…). */
export function FilterChips({ items, value, onChange, small }) {
  return (
    <div role="group" aria-label="Filtrer" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {items.map(it => {
        const on = it.key === value
        return (
          <button key={it.key} type="button" aria-pressed={on} onClick={() => onChange(it.key)} style={{
            height: small ? 36 : 40, padding: '0 16px', borderRadius: 999, fontSize: 13, fontWeight: on ? 700 : 600, cursor: 'pointer',
            border: `1px solid ${on ? C.primary : C.line}`, background: on ? C.primary : '#FFFFFF', color: on ? '#FFFFFF' : C.navy,
          }}>
            {it.label}{it.count !== undefined ? ` · ${it.count}` : ''}
          </button>
        )
      })}
    </div>
  )
}

/** Sélecteur segmenté (Aujourd’hui / 7 jours / 30 jours). */
export function Segmented({ items, value, onChange, label = 'Période' }) {
  return (
    <div role="group" aria-label={label} style={{ display: 'flex', padding: 4, borderRadius: 14, background: '#FFFFFF', border: `1px solid ${C.line}`, gap: 4 }}>
      {items.map(it => {
        const on = it.key === value
        return (
          <button key={it.key} type="button" aria-pressed={on} onClick={() => onChange(it.key)} style={{
            height: 40, padding: '0 16px', borderRadius: 10, border: 'none', cursor: 'pointer', fontSize: 13,
            background: on ? C.soft : 'transparent', color: on ? C.navy : C.text2, fontWeight: on ? 700 : 600,
          }}>{it.label}</button>
        )
      })}
    </div>
  )
}

/** Petite case chiffre (14 · courses livrées). */
export function StatTile({ value, label, color, border, style }) {
  return (
    <div style={{ background: '#FFFFFF', border: `1px solid ${border ?? C.line}`, borderRadius: 18, padding: 18, display: 'flex', flexDirection: 'column', gap: 4, ...style }}>
      <span style={{ fontSize: 28, fontWeight: 800, color: color ?? C.navy }}>{value}</span>
      <span style={{ fontSize: 13, color: C.muted }}>{label}</span>
    </div>
  )
}
