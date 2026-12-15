import { ExternalLink, Megaphone, LayoutGrid, EyeOff, Users } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { canSee, isSuperRole } from '../lib/droits'
import { useUrlTab } from '../lib/useUrlTab'
import PageHeader from '../components/PageHeader'
import TabBar from '../components/TabBar'
import MarketAds from './MarketAds'
import MarketUniverses from './MarketUniverses'
import MarketHidden from './MarketHidden'
import MarketGroup, { MotoIcon } from './MarketGroup'
import MarketVisitors from './MarketVisitors'
import { MaintenanceBanner, MaintenanceButton, MaintenanceDialog } from './MarketMaintenance'
import { useMarketMaintenance } from '../lib/useMarketMaintenance'

// Admin › DEM Market (dem.sn/market) : Publicités (Commercial, Marketing),
// Univers (Super seul), Masqués (Commercial, Service client), Panier groupé
// (Super seul), Visiteurs (Commercial, Marketing). Le Super voit tout.
const MARKET_URL = 'https://dem.sn/market'
const TABS = [
  { key: 'pubs',    label: 'Publicités', icon: Megaphone,  roles: ['COMMERCIAL', 'MARKETING'], subtitle: 'Espaces publicitaires loués sur dem.sn/market. Les vues et les clics se comptent tout seuls.' },
  { key: 'univers', label: 'Univers',    icon: LayoutGrid, roles: [],                          subtitle: 'Les univers rangent les boutiques en onglets sur dem.sn/market.' },
  { key: 'masques', label: 'Masqués',    icon: EyeOff,     roles: ['COMMERCIAL', 'SERVICE_CLIENT'], subtitle: 'Toutes les boutiques et tous les produits du Market : masquer, réafficher, signalements des visiteurs.' },
  { key: 'groupe',  label: 'Panier groupé', icon: MotoIcon, roles: [],                          subtitle: 'Un seul coursier pour 2 ou 3 boutiques du même panier. Seul le Super change ces réglages.' },
  { key: 'visiteurs', label: 'Visiteurs', icon: Users,    roles: ['COMMERCIAL', 'MARKETING'], subtitle: 'Le vrai nombre de visiteurs du jour, affiché en haut de dem.sn/market quand vous le décidez.' },
]

export default function Market() {
  const { user } = useAuth()
  const tabs = TABS.filter(t => canSee(user?.adminRole, t.roles))
  const [tab, setTab] = useUrlTab(tabs)
  const current = tabs.find(t => t.key === tab)
  // Mode maintenance du Market : Super seul (bouton, bandeau, fenêtre)
  const maintenance = useMarketMaintenance(isSuperRole(user?.adminRole))

  const header = actions => (
    <>
      <PageHeader
        title="DEM Market"
        subtitle={current?.subtitle}
        actions={<>
          <a href={MARKET_URL} target="_blank" rel="noopener noreferrer" style={{ padding: '9px 16px', borderRadius: 'var(--radius-sm)', fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(255,255,255,.7)', color: '#0077b6', border: '1px solid rgba(0,119,182,.15)', textDecoration: 'none' }}>
            <ExternalLink size={14} /> Voir le Market
          </a>
          <MaintenanceButton settings={maintenance.settings} onOpen={() => maintenance.setOpen(true)} />
          {actions}
        </>}
      />
      <MaintenanceBanner settings={maintenance.settings} onOpen={() => maintenance.setOpen(true)} />
      <TabBar tabs={tabs} active={tab} onChange={setTab} />
      {maintenance.open && maintenance.settings && (
        <MaintenanceDialog settings={maintenance.settings} onClose={() => maintenance.setOpen(false)}
          onSaved={s => { maintenance.setSettings(s); maintenance.setOpen(false) }} />
      )}
    </>
  )

  if (tab === 'pubs') return <MarketAds header={header} />
  if (tab === 'univers') return <MarketUniverses header={header} />
  if (tab === 'masques') return <MarketHidden header={header} />
  if (tab === 'groupe') return <MarketGroup header={header} />
  if (tab === 'visiteurs') return <MarketVisitors header={header} />
  return header(null)
}
