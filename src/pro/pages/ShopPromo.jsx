// Promotion d'un produit (DEM Market, maquette validée le 13/12 : planches
// ProPromoFiche + ProPromoCatalogue). Prix promo < prix normal jusqu'à une
// date de fin (31 jours au plus) ; serveur : dem_pro.promo.js.
import { useMemo, useState } from 'react'
import { Tag, CalendarDays, Package } from 'lucide-react'
import { fcfa } from '../lib/format'
import { useProAuth } from '../proAuthContext'
import { DURATIONS, PROMO_MAX_DAYS, addDays, isoDay, longDay, promoEnd, promoError, promoPct, startOfDay } from '../lib/promo'

export function PromoEditor({ state, setState, price, name, image }) {
  const { user } = useProAuth()
  const set = patch => setState(s => ({ ...s, ...patch }))
  const v = Number(state.price) || null
  const pct = v && price && v < price ? promoPct(v, price) : null
  const pctLabel = pct == null ? '—' : `−${pct} %`
  const err = promoError(state, price)
  const end = promoEnd(state)
  const today = useMemo(() => startOfDay(new Date()), [])
  const [broken, setBroken] = useState(null) // photo qui n'a pas chargé
  const img = image && image !== broken ? image : null
  const shop = user?.proBusinessName || 'Votre boutique'

  return (
    <div className={`pp-box ${state.on ? 'is-on' : ''}`}>
      <button type="button" role="switch" aria-checked={state.on} className="pp-head" onClick={() => set({ on: !state.on })}>
        <span className="pp-tag"><Tag size={20} aria-hidden /></span>
        <span className="pp-head-txt"><strong>Mettre en promo</strong><span>Prix barré sur votre boutique et le DEM Market</span></span>
        <span className="pp-switch" aria-hidden><span /></span>
      </button>
      {state.on && (
        <div className="pp-body">
          <div className="pp-price-row">
            <label className="pp-field"><span>Prix promo</span>
              <span className="pp-input"><input className="num" inputMode="numeric" value={state.price} autoFocus
                onChange={e => set({ price: e.target.value.replace(/\D/g, '') })}
                placeholder={price ? String(Math.round(price * 0.8)) : 'Ex. 2500'} /><em>F</em></span>
            </label>
            <span className="pp-pct"><small>REMISE</small><strong className="num">{pctLabel}</strong></span>
          </div>
          {price != null && (
            <div className="pp-pills">
              {[10, 20, 30].map(p => {
                const target = Math.round(price * (1 - p / 100) / 50) * 50
                return <button key={p} type="button" className="pp-pill is-grow" aria-pressed={v === target} onClick={() => set({ price: String(target) })}>−{p} %</button>
              })}
            </div>
          )}
          <span className="pp-label">Jusqu’à</span>
          <div className="pp-pills is-wrap">
            {DURATIONS.map(([label], i) => (
              <button key={label} type="button" className="pp-pill" aria-pressed={state.duration === i} onClick={() => set({ duration: i })}>{label}</button>
            ))}
          </div>
          {state.duration === 4 && (
            <label className="field"><span>Date de fin</span>
              <input className="input" type="date" value={state.day} min={isoDay(today)} max={isoDay(addDays(today, PROMO_MAX_DAYS - 1))}
                onChange={e => set({ day: e.target.value })} />
            </label>
          )}
          {!Number.isNaN(end.getTime()) && (
            <span className="pp-end"><CalendarDays size={16} aria-hidden />Se termine le <strong>{longDay(end)}</strong> à 23 h 59</span>
          )}
          {err && <p className="pp-error" role="alert">{err}</p>}
          <span className="pp-label">Ce que voient vos clients</span>
          <div className="pp-preview">
            <span className="pp-preview-pic">
              <span className="pp-preview-img">{img ? <img src={img} alt="" onError={() => setBroken(image)} /> : <Package size={28} aria-hidden />}</span>
              <span className="pp-preview-pct">{pctLabel}</span>
            </span>
            <span className="pp-preview-txt">
              <span>{shop}</span>
              <strong>{name || 'Votre produit'}</strong>
              <span className="pp-preview-price"><b className="num">{fcfa(!err && v ? v : price ?? 0)}</b>{!err && v && price ? <s className="num">{fcfa(price)}</s> : null}</span>
            </span>
          </div>
          <p className="pp-note">Après la date de fin, le prix normal revient tout seul. Une promo dure {PROMO_MAX_DAYS} jours au plus.</p>
        </div>
      )}
    </div>
  )
}
