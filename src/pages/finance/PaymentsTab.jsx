import { useSearchParams } from 'react-router-dom'
import TabBar from '../../components/TabBar'
import TransactionsTab from './TransactionsTab'
import UnpaidTab from './UnpaidTab'
import SamirpayTab from './SamirpayTab'
import CashDebtsTab from './CashDebtsTab'
import FeeDebtsTab from './FeeDebtsTab'
import { useAuth } from '../../contexts/AuthContext'

// Finance › Paiements — l'écran unique des paiements (plan de refonte,
// étape 3.1). Vue ouverte dans l'adresse (?vue=…) :
//   encaissements : canaux d'encaissement des courses (ancien onglet
//                   « Paiements des courses »)
//   impayes       : impayés et litiges, résolution (ancienne page /payments)
//   en-ligne      : SamirPay, remboursements, retraits à vérifier (ancien
//                   onglet « Paiement en ligne »)
//   especes       : espèces du lien de commande à reverser par les coursiers
//                   (Super / Finance seulement, comme côté serveur)
//   frais         : frais DEM dus par les coursiers — argent reçu, dette
//                   effacée, déblocage temporaire (Super / Finance)
const VIEWS = [
  { key: 'encaissements', label: 'Encaissements',       Component: TransactionsTab },
  { key: 'impayes',       label: 'Impayés et litiges',  Component: UnpaidTab },
  { key: 'en-ligne',      label: 'Paiement en ligne',   Component: SamirpayTab },
  { key: 'especes',       label: 'Espèces à reverser',  Component: CashDebtsTab, roles: ['SUPER', 'FINANCE'] },
  { key: 'frais',         label: 'Frais DEM des coursiers', Component: FeeDebtsTab, roles: ['SUPER', 'FINANCE'] },
]

export default function PaymentsTab() {
  const [params, setParams] = useSearchParams()
  const { user } = useAuth()
  const role = user?.adminRole || 'SUPER'
  const views = VIEWS.filter(v => !v.roles || v.roles.includes(role))
  const view = views.find(v => v.key === params.get('vue')) ?? views[0]

  function setView(key) {
    setParams(prev => {
      const next = new URLSearchParams(prev)
      next.set('vue', key)
      return next
    }, { replace: true })
  }

  const Active = view.Component
  return (
    <div>
      <TabBar tabs={views} active={view.key} onChange={setView} />
      <Active />
    </div>
  )
}
