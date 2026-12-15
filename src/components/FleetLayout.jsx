import { useEffect, useState } from 'react'
import { NavLink, Link, useNavigate, useLocation } from 'react-router-dom'
import { useFleetAuth } from '../contexts/FleetAuthContext'
import { useResponsive } from '../lib/useResponsive'
import { useFleetLive } from '../pages/fleet/fleetLive'
import { C, GRAD, ICONS, Icon, Avatar, Btn, LinkBtn, telHref, waHref } from '../pages/fleet/fleetUi'

// Menu de l'Espace flotte (maquette ordinateur validée le 15/12) : mêmes
// onglets que l'app (Flotte, Courses, Carte, Alertes, Compte) + Coursiers,
// Motos et Passes, qui ont chacun leur écran sur ordinateur.
const NAV = [
  { to: '/fleet',           label: 'Ma flotte', d: ICONS.flotte },
  { to: '/fleet/drivers',   label: 'Coursiers', d: ICONS.people },
  { to: '/fleet/motos',     label: 'Motos',     d: ICONS.moto },
  { to: '/fleet/courses',   label: 'Courses',   d: ICONS.box },
  { to: '/fleet/map',       label: 'Carte',     d: ICONS.pin },
  { to: '/fleet/alerts',    label: 'Alertes',   d: ICONS.bell, badge: 'alerts' },
  { to: '/fleet/passes',    label: 'Passes',    d: ICONS.ticket },
  { to: '/fleet/account',   label: 'Compte',    d: ICONS.user },
]

function Badge({ n }) {
  if (!n) return null
  return (
    <span aria-label={`${n} alerte${n > 1 ? 's' : ''}`} style={{ minWidth: 22, height: 22, padding: '0 6px', boxSizing: 'border-box', borderRadius: 11, background: '#C0262D', color: '#FFFFFF', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {n > 99 ? '99+' : n}
    </span>
  )
}

function Sidebar({ onLogout }) {
  const { fleetUser } = useFleetAuth()
  const { alertsCount, stats } = useFleetLive()
  return (
    <nav aria-label="Espace flotte" style={{ width: '100%', boxSizing: 'border-box', padding: '24px 16px', display: 'flex', flexDirection: 'column', gap: 28, minHeight: '100%' }}>
      <Link to="/fleet" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '0 8px', textDecoration: 'none', color: C.navy }}>
        <span style={{ width: 44, height: 44, borderRadius: 14, background: GRAD.blue, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF', fontWeight: 800, fontSize: 14, letterSpacing: '.04em', boxShadow: '0 6px 16px rgba(0,119,182,.25)' }}>DEM</span>
        <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontWeight: 800, fontSize: 16 }}>Espace flotte</span>
          <span style={{ fontSize: 12, color: C.muted }}>Chef de flotte</span>
        </span>
      </Link>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {NAV.map(item => (
          <NavLink key={item.to} to={item.to} end={item.to === '/fleet'} style={({ isActive }) => ({
            display: 'flex', alignItems: 'center', gap: 12, minHeight: 48, padding: '0 12px', borderRadius: 14,
            background: isActive ? C.soft : 'transparent', color: isActive ? C.navy : C.text2,
            fontWeight: isActive ? 700 : 500, fontSize: 14, textDecoration: 'none',
          })}>
            {({ isActive }) => (
              <>
                <span style={{ width: 32, height: 32, borderRadius: 10, background: isActive ? GRAD.blue : C.chip, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Icon d={item.d} size={18} color={isActive ? '#FFFFFF' : C.primary} width={isActive ? 2 : 1.8} />
                </span>
                <span style={{ flex: 1 }}>{item.label}</span>
                {item.badge === 'alerts' && <Badge n={alertsCount} />}
              </>
            )}
          </NavLink>
        ))}
      </div>

      <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <Link to="/fleet/account" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, background: C.bg, border: `1px solid ${C.line}`, textDecoration: 'none', color: C.navy }}>
          <Avatar name={fleetUser?.name} size={40} tone="grad" />
          <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
            <span style={{ fontWeight: 700, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{fleetUser?.name?.trim() || fleetUser?.phone}</span>
            <span style={{ fontSize: 12, color: C.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{fleetUser?.companyName || (stats ? `${stats.fleetSize} coursier${stats.fleetSize > 1 ? 's' : ''}` : 'Chef de flotte')}</span>
          </span>
        </Link>
        <button type="button" onClick={onLogout} style={{ display: 'flex', alignItems: 'center', gap: 10, height: 44, padding: '0 14px', borderRadius: 12, border: 'none', background: 'transparent', color: C.muted, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
          <Icon d={ICONS.logout} size={18} /> Se déconnecter
        </button>
      </div>
    </nav>
  )
}

/** Bandeau SOS sur toutes les pages (la page Alertes affiche la carte complète). */
function SosStrip() {
  const { sos } = useFleetLive()
  const { pathname } = useLocation()
  if (!sos.length || pathname.startsWith('/fleet/alerts')) return null
  const d = sos[0]
  return (
    <div role="alert" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 14, padding: '14px 18px', borderRadius: 18, background: 'linear-gradient(120deg, #FFF1F1 0%, #FFFFFF 80%)', border: '2px solid #F87171', boxShadow: '0 10px 28px rgba(192,38,45,.14)' }}>
      <span style={{ width: 44, height: 44, borderRadius: 22, background: GRAD.red, color: '#FFFFFF', fontWeight: 800, fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', animation: 'fleet-pulse 1.6s ease-out infinite', flexShrink: 0 }}>SOS</span>
      <span style={{ flex: '1 1 220px', fontSize: 15, fontWeight: 800 }}>
        {d.name ?? 'Un coursier'} demande de l’aide{sos.length > 1 ? ` (+${sos.length - 1})` : ''}
      </span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {d.phone && <LinkBtn href={telHref(d.phone)} variant="sos">Appeler</LinkBtn>}
        {d.phone && <LinkBtn href={waHref(d.phone)} variant="danger">WhatsApp</LinkBtn>}
        <LinkBtn to="/fleet/alerts" variant="danger">Voir l’alerte</LinkBtn>
      </div>
    </div>
  )
}

export default function FleetLayout({ children }) {
  const { logout } = useFleetAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const { isMobile, isTablet } = useResponsive()
  const narrow = isMobile || isTablet
  const [open, setOpen] = useState(false)

  useEffect(() => { setOpen(false) }, [location.pathname])

  function handleLogout() {
    logout()
    navigate('/fleet/login')
  }

  return (
    <div className="fleet-root" style={{ display: 'flex', alignItems: 'stretch' }}>
      {narrow && open && (
        <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(3,4,94,.25)', zIndex: 299 }} />
      )}
      <aside style={narrow ? {
        position: 'fixed', top: 0, bottom: 0, left: open ? 0 : -280, width: 264, zIndex: 300, overflowY: 'auto',
        background: '#FFFFFF', borderRight: `1px solid ${C.line}`, transition: 'left .25s ease', boxShadow: open ? '0 0 40px rgba(3,4,94,.18)' : 'none',
      } : {
        width: 248, flexShrink: 0, position: 'sticky', top: 0, height: '100vh', overflowY: 'auto',
        background: '#FFFFFF', borderRight: `1px solid ${C.line}`,
      }}>
        <Sidebar onLogout={handleLogout} />
      </aside>

      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        {narrow && (
          <div style={{ position: 'sticky', top: 0, zIndex: 100, display: 'flex', alignItems: 'center', gap: 12, padding: '10px 16px', background: '#FFFFFF', borderBottom: `1px solid ${C.line}` }}>
            <Btn variant="ghost" h={44} aria-label={open ? 'Fermer le menu' : 'Ouvrir le menu'} onClick={() => setOpen(v => !v)} style={{ padding: 0, width: 44 }}>
              <Icon d={open ? ICONS.close : ICONS.menu} size={20} />
            </Btn>
            <span style={{ fontWeight: 800, fontSize: 16 }}>Espace flotte</span>
          </div>
        )}
        <main style={{ flex: 1, minWidth: 0, boxSizing: 'border-box', padding: isMobile ? '20px 16px 40px' : narrow ? '24px 24px 48px' : '32px 40px 48px', display: 'flex', flexDirection: 'column', gap: 24 }}>
          <SosStrip />
          {children}
        </main>
      </div>
    </div>
  )
}
