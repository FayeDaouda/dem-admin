// Promotion d'un produit : règles partagées (mêmes que le serveur,
// dem_pro.promo.js) — prix promo < prix normal, fin à venir, 31 jours au plus.
import { fcfa } from './format'

export const PROMO_MAX_DAYS = 31
export const DURATIONS = [['Aujourd’hui', 0], ['3 jours', 3], ['7 jours', 7], ['14 jours', 14], ['Autre date', null]]
const DAYS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.']
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']

export function promoActive(p, now = new Date()) {
  return p?.promoPrice != null && p.defaultPrice != null && p.promoEndsAt
    && p.promoPrice < p.defaultPrice && new Date(p.promoEndsAt) > now
}
export const promoPct = (promo, price) => Math.round((1 - promo / price) * 100)
export const shortDate = d => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
export const longDay = d => `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`
export const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate())
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
export const isoDay = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// État initial depuis le produit : promo en cours → reprise (date exacte)
export function initialPromo(product) {
  if (promoActive(product)) {
    return { on: true, price: String(Math.round(product.promoPrice)), duration: 4, day: isoDay(new Date(product.promoEndsAt)) }
  }
  return { on: false, price: '', duration: 2, day: isoDay(addDays(new Date(), 7)) }
}

export function promoEnd(state) {
  const today = startOfDay(new Date())
  const d = state.duration < 4 ? addDays(today, DURATIONS[state.duration][1]) : new Date(`${state.day}T00:00:00`)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59)
}

export function promoError(state, price) {
  if (!state.on) return null
  if (price == null) return 'Indiquez d’abord le prix normal du produit.'
  const v = Number(state.price)
  if (!state.price || !v) return 'Indiquez le prix promo.'
  if (v >= price) return `Le prix promo doit être inférieur à ${fcfa(price)}.`
  const end = promoEnd(state)
  if (Number.isNaN(end.getTime()) || end <= new Date()) return 'Choisissez une date de fin à venir.'
  return null
}

// Champs envoyés au serveur (rien si la promo n'a pas bougé et est éteinte)
export function promoBody(state, product) {
  if (state.on) return { promoPrice: Number(state.price), promoEndsAt: promoEnd(state).toISOString() }
  return product?.promoPrice != null ? { promoPrice: null } : {}
}
