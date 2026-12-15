import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { lazy, Suspense } from 'react'
import { homeRouteForRole } from './lib/roleHome'
import { pageHidden } from './lib/droits'
import Layout      from './components/Layout'
import Login       from './pages/Login'
import ChangePasswordRequired from './pages/ChangePasswordRequired'
import Dashboard   from './pages/Dashboard'
import Orders      from './pages/Orders'
import Drivers     from './pages/Drivers'
import Clients     from './pages/Clients'
import Config      from './pages/Config'
import AppVersion from './pages/AppVersion'
import Lieux from './pages/Lieux'
import CodesAcces from './pages/CodesAcces'
import Relances from './pages/Relances'
import Rewards from './pages/Rewards'
import Validation    from './pages/Validation'
import Incidents    from './pages/Incidents'
import Audit        from './pages/Audit'
import ChefsDeFlotte from './pages/ChefsDeFlotte'
import ChefDetailPage from './pages/ChefDetailPage'
import DemPro from './pages/DemPro'
import ServiceClient from './pages/service-client'
import Marketing from './pages/marketing'
import Finance from './pages/finance'
import Equipes from './pages/Equipes'
import Maintenance from './pages/Maintenance'
import BadgesPage from './pages/Badges'
import Parrainage from './pages/Parrainage'
import Market from './pages/Market'
import AmbassadeursPage from './pages/ambassadeurs/AmbassadeursPage'
import Notifications from './pages/Notifications'
import ProBase from './pages/ProBase'
import ClientBase from './pages/ClientBase'

const LiveMap     = lazy(() => import('./pages/LiveMap'))
const FleetSection = lazy(() => import('./pages/fleet/FleetSection'))
// Espace web DEM Pro : pro.dem.sn, ou /pro sur l'admin (développement, aperçus)
const ProApp = lazy(() => import('./pro/ProApp'))
const PRO_HOST = /^pro\./.test(window.location.hostname)
const isProPath = (p) => p === '/pro' || p.startsWith('/pro/')
// En production, l'espace DEM Pro vit sur pro.dem.sn, jamais sur l'origine de
// l'admin (même stockage du navigateur : une faille d'un côté exposerait la
// session de l'autre). /pro reste ouvert en local et sur les préversions.
if (window.location.hostname === 'admin.dem.sn' && isProPath(window.location.pathname)) {
  const rest = window.location.pathname.replace(/^\/pro/, '') || '/'
  window.location.replace(`https://pro.dem.sn${rest}${window.location.search}${window.location.hash}`)
}
// Onglet « DEM Pro » dès le premier affichage (index.html dit « DEM Admin »)
if (PRO_HOST || isProPath(window.location.pathname)) document.title = 'DEM Pro'

// Premier affichage de l'espace DEM Pro (avant le chargement de son code) :
// ses couleurs et son titre, pas ceux de l'admin
const ProBootLoader = () => (
  <div style={{ minHeight: '100vh', background: '#F6F8FB', display: 'grid', placeItems: 'center', fontFamily: "'DM Sans', system-ui, sans-serif" }}>
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
      <div style={{ font: '700 13px/1 system-ui, sans-serif', letterSpacing: '.14em', textTransform: 'uppercase', color: '#021520' }}>
        DEM <span style={{ color: '#0086C8' }}>Pro</span>
      </div>
      <div style={{ width: 120, height: 2, background: '#E2E8F0', overflow: 'hidden' }}>
        <div style={{ width: '40%', height: '100%', background: '#00D2FF' }} />
      </div>
    </div>
  </div>
)

const PageLoader = () => (
  <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
    Chargement…
  </div>
)

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth()
  const { pathname } = useLocation()
  if (loading) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
      Chargement…
    </div>
  )
  if (!user) return <Navigate to="/login" replace />
  if (user.mustChangePassword) return <Navigate to="/change-password" replace />
  // Page décochée pour ce rôle (Équipes › Rôles) : retour à sa page d'accueil
  if (pageHidden(user.adminRole, pathname)) {
    const home = homeRouteForRole(user.adminRole)
    if (home !== pathname) return <Navigate to={home} replace />
  }
  return <Layout>{children}</Layout>
}

// Comme ProtectedRoute, mais réservée aux routes dont TOUTES les données
// viennent d'endpoints strictement SUPER côté backend (voir admin.routes.js
// — `onlySuper`) : gestion des comptes admin, approbation des demandes de
// reset de mot de passe. Aucun autre rôle n'a le moindre accès légitime en
// lecture ici (contrairement à la plupart des pages, où le backend autorise
// déjà une lecture partagée à plusieurs rôles — les restreindre ici casserait
// un accès réel, voir diagnostic pré-prod). Même règle de bypass que
// `requireAdminRole()` côté backend : pas d'adminRole (vieux compte) ou SUPER.
function SuperOnlyRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
      Chargement…
    </div>
  )
  if (!user) return <Navigate to="/login" replace />
  if (user.mustChangePassword) return <Navigate to="/change-password" replace />
  if (user.adminRole && user.adminRole !== 'SUPER') {
    return <Navigate to={homeRouteForRole(user.adminRole)} replace />
  }
  return <Layout>{children}</Layout>
}

// Accessible dès qu'une session existe, même si mustChangePassword est vrai
// (sinon ProtectedRoute ci-dessus bouclerait indéfiniment vers cette page).
function ChangePasswordRoute() {
  const { user, loading } = useAuth()
  if (loading) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
      Chargement…
    </div>
  )
  if (!user) return <Navigate to="/login" replace />
  return <ChangePasswordRequired />
}

function AppRoutes() {
  const { user } = useAuth()
  return (
    <Routes>
      <Route path="/login" element={
        user
          ? <Navigate to={user.mustChangePassword ? '/change-password' : homeRouteForRole(user.adminRole)} replace />
          : <Login />
      } />
      <Route path="/change-password" element={<ChangePasswordRoute />} />
      <Route path="/" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
      <Route path="/service-client" element={<ProtectedRoute><ServiceClient /></ProtectedRoute>} />
      <Route path="/marketing" element={<ProtectedRoute><Marketing /></ProtectedRoute>} />
      <Route path="/finance" element={<ProtectedRoute><Finance /></ProtectedRoute>} />
      <Route path="/map" element={<ProtectedRoute><LiveMap /></ProtectedRoute>} />
      <Route path="/payments" element={<Navigate to="/finance?tab=paiements&vue=impayes" replace />} />
      <Route path="/orders"   element={<ProtectedRoute><Orders /></ProtectedRoute>} />
      <Route path="/drivers"  element={<ProtectedRoute><Drivers /></ProtectedRoute>} />
      <Route path="/clients"  element={<ProtectedRoute><Clients /></ProtectedRoute>} />
      <Route path="/tarifs" element={<ProtectedRoute><Config /></ProtectedRoute>} />
      <Route path="/config" element={<Navigate to="/tarifs" replace />} />
      <Route path="/version-app" element={<ProtectedRoute><AppVersion /></ProtectedRoute>} />
      <Route path="/lieux" element={<ProtectedRoute><Lieux /></ProtectedRoute>} />
      <Route path="/codes-acces" element={<ProtectedRoute><CodesAcces /></ProtectedRoute>} />
      <Route path="/acquisition" element={<Navigate to="/marketing?tab=acquisition" replace />} />
      {/* Anciennes adresses — redirigées sans échéance (plan de refonte, étape 1) */}
      <Route path="/acquisition-overview" element={<Navigate to="/marketing?tab=acquisition" replace />} />
      <Route path="/promotions" element={<Navigate to="/marketing?tab=promotions" replace />} />
      <Route path="/recompenses" element={<ProtectedRoute><Rewards /></ProtectedRoute>} />
      <Route path="/nouveaux-profils" element={<Navigate to="/relances?tab=inscrits" replace />} />
      <Route path="/tableau" element={<Navigate to="/relances?tab=appels" replace />} />
      <Route path="/base-pro" element={<ProtectedRoute><ProBase /></ProtectedRoute>} />
      <Route path="/base-clients" element={<ProtectedRoute><ClientBase /></ProtectedRoute>} />
      <Route path="/relances" element={<ProtectedRoute><Relances /></ProtectedRoute>} />
      <Route path="/badges" element={<ProtectedRoute><BadgesPage /></ProtectedRoute>} />
      <Route path="/badges/clients" element={<Navigate to="/badges?tab=clients" replace />} />
      <Route path="/badges/drivers" element={<Navigate to="/badges?tab=coursiers" replace />} />
      <Route path="/parrainage" element={<ProtectedRoute><Parrainage /></ProtectedRoute>} />
      <Route path="/market" element={<ProtectedRoute><Market /></ProtectedRoute>} />
      <Route path="/ambassadeurs" element={<ProtectedRoute><AmbassadeursPage /></ProtectedRoute>} />
      <Route path="/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
      <Route path="/broadcast" element={<Navigate to="/notifications" replace />} />
      <Route path="/incidents"   element={<ProtectedRoute><Incidents /></ProtectedRoute>} />
      <Route path="/audit"       element={<ProtectedRoute><Audit /></ProtectedRoute>} />
      <Route path="/validation"      element={<ProtectedRoute><Validation /></ProtectedRoute>} />
      <Route path="/equipes"         element={<SuperOnlyRoute><Equipes /></SuperOnlyRoute>} />
      <Route path="/maintenance"     element={<SuperOnlyRoute><Maintenance /></SuperOnlyRoute>} />
      <Route path="/dem-pro"          element={<ProtectedRoute><DemPro /></ProtectedRoute>} />
      <Route path="/chefs-de-flotte" element={<ProtectedRoute><ChefsDeFlotte /></ProtectedRoute>} />
      <Route path="/chefs-de-flotte/:id" element={<ProtectedRoute><ChefDetailPage /></ProtectedRoute>} />
      {/* Espace chef de flotte : sa propre connexion (/fleet/login) et ses propres
          gardes (FleetSection). La garde admin renvoyait le chef vers /login. */}
      <Route path="/fleet/*" element={<FleetSection />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  if (PRO_HOST || isProPath(window.location.pathname)) {
    return (
      <Suspense fallback={<ProBootLoader />}>
        <ProApp basename={PRO_HOST ? '' : '/pro'} />
      </Suspense>
    )
  }
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<PageLoader />}>
          <AppRoutes />
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  )
}
