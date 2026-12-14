import { useEffect, useState } from 'react'
import { fcfa } from '../lib/format'
import { MotoIcon } from './MotoIcon'

// Commande DEM Market groupée, côté boutique (maquette validée le 14/12,
// planche « Pro ») : le client a pris des articles dans 2 ou 3 boutiques, un
// seul coursier DEM passe chez chacune. La boutique accepte ou refuse avant
// l'heure limite ; elle ne lance jamais la livraison elle-même.

const hhmm = (d) => d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
const PAY = { WAVE: 'par Wave', ORANGE_MONEY: 'par Orange Money', FREE_MONEY: 'par Free Money' }

function useNow(on) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!on) return undefined
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [on])
  return now
}

// Compte à rebours (nouvelle commande seulement)
export function GroupCountdown({ r }) {
  const g = r.marketGroup
  const now = useNow(true)
  const created = new Date(r.createdAt).getTime() || now
  const deadline = new Date(g.deadlineAt).getTime() || created + 20 * 60_000
  const left = Math.max(0, deadline - now)
  const window = Math.max(1, deadline - created)
  const minutes = Math.ceil(left / 60_000)
  const C = 2 * Math.PI * 34
  return (
    <div className="mg-pro-hero">
      <svg className="mg-pro-grid" viewBox="0 0 390 320" preserveAspectRatio="xMidYMid slice" fill="none" aria-hidden="true">
        <path d="M-10 70 L400 105 M-10 205 L400 175 M-10 290 L400 320 M95 -10 L70 420 M220 -10 L240 420 M330 -10 L300 420" stroke="rgba(255,255,255,0.06)" strokeWidth="14" />
        <path d="M-10 140 L400 150 M160 -10 L150 420 M-10 30 L400 10 M270 -10 L285 420" stroke="rgba(255,255,255,0.035)" strokeWidth="6" />
      </svg>
      <span className="mg-pro-eyebrow">NOUVELLE COMMANDE · DEM MARKET</span>
      <div className="mg-pro-timer" role="timer" aria-label={`${minutes} minutes pour répondre`}>
        <span className="mg-pro-ring">
          <svg width="76" height="76" viewBox="0 0 80 80" aria-hidden="true">
            <circle cx="40" cy="40" r="34" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="6" />
            {left > 0 && <circle cx="40" cy="40" r="34" fill="none" stroke="#48CAE4" strokeWidth="6" strokeLinecap="round"
              strokeDasharray={C} strokeDashoffset={C * (1 - left / window)} />}
          </svg>
          <span className="mg-pro-min"><strong className="num">{minutes}</strong><span>min</span></span>
        </span>
        <span className="mg-pro-text"><strong>Répondez avant {hhmm(new Date(deadline))}.</strong> Sans réponse, le client est livré sans votre part.</span>
      </div>
    </div>
  )
}

// Votre part, passage du coursier, paiement
export function GroupInfo({ r }) {
  const g = r.marketGroup
  const now = useNow(false)
  const rank = Number(g.rank) || 1
  const deadline = new Date(g.deadlineAt).getTime()
  // Le coursier part à l'heure limite au plus tard (plus tôt si toutes les
  // boutiques ont répondu) : ~10 min pour la 1re boutique, +5 par arrêt
  const start = g.status === 'WAITING' && deadline > now ? deadline : now
  const visit = new Date(start + (10 + 5 * (rank - 1)) * 60_000)
  const part = fcfa(r.total ?? 0)
  const method = r.customerPaymentMethod ?? 'CASH'
  return (
    <div className="mg-pro-infos">
      <div><span className="mg-pro-badge num">{rank}</span>Le coursier passe chez vous en {rank === 1 ? '1er' : `${rank}e`}, vers {hhmm(visit)}.</div>
      <div><span className="mg-pro-badge"><MotoIcon size={15} stroke="#0077B6" /></span>
        {method === 'CASH'
          ? <>Le client paie à la livraison ; le coursier vous reverse {part}.</>
          : <>Le client paie {PAY[method] ?? ''} à la livraison ; vos {part} vous reviennent comme pour vos autres commandes.</>}
      </div>
    </div>
  )
}
