// Ma flotte — accueil de l'Espace flotte (maquette « Ma flotte (accueil) »).
import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import fleetApi from '../../lib/fleetApi'
import { useFleetAuth } from '../../contexts/FleetAuthContext'
import { useFleetLive } from './fleetLive'
import { alertView, bySeverity } from './fleetAlertsKit'
import {
  C, TONES, ICONS, Icon, IconTile, Pill, Card, Label, PageHeader, LinkBtn, Avatar, Loading, ErrorBox, Empty,
  fcfa, ago, driverStatus, useLoad, useOnFleetAlert, telHref,
} from './fleetUi'

const get = (url, params) => fleetApi.get(url, { params }).then(r => r.data)
const soft = (p, fallback) => p.catch(() => fallback) // écran utile même si un bloc échoue (chef pas encore validé : 403)

async function loadDashboard() {
  const [stats, drivers, live, incidents, today] = await Promise.all([
    get('/chefs-de-flotte/me/stats'),
    get('/chefs-de-flotte/me/drivers'),
    soft(get('/chefs-de-flotte/me/drivers/live'), []),
    soft(get('/chefs-de-flotte/me/incidents'), []),
    soft(get('/chefs-de-flotte/me/orders', { period: 'today', status: 'DONE', limit: 50 }), { orders: [] }),
  ])
  const coursesToday = new Map()
  for (const o of today.orders ?? []) if (o.driver?.id) coursesToday.set(o.driver.id, (coursesToday.get(o.driver.id) ?? 0) + 1)
  return { stats, drivers, live: new Map(live.map(d => [d.id, d])), incidents, coursesToday }
}

function papersOf(d) {
  if (d.chefDeFlotteStatus === 'PENDING') return { text: 'En vérification', color: C.muted }
  if (d.docsMissing?.length) return { text: `${d.docsMissing.length} pièce${d.docsMissing.length > 1 ? 's' : ''} manquante${d.docsMissing.length > 1 ? 's' : ''}`, color: TONES.orange.fg }
  if (d.insuranceDaysLeft != null && d.insuranceDaysLeft < 0) return { text: 'Assurance expirée', color: TONES.red.fg }
  if (d.insuranceDaysLeft != null && d.insuranceDaysLeft <= 30) return { text: `Assurance J-${d.insuranceDaysLeft}`, color: TONES.orange.fg }
  return { text: 'En ordre', color: TONES.green.fg }
}

function todoItems(drivers, incidents) {
  const items = []
  for (const d of drivers) {
    if (d.pendingAvatar) items.push({ key: `photo-${d.id}`, sev: 1, title: 'Photo à valider', detail: `${d.name ?? 'Un coursier'} a envoyé une nouvelle photo`, tone: 'blue', grad: 'blue', d: ICONS.camera, action: { label: 'Voir', to: `/fleet/drivers?d=${d.id}` } })
  }
  const rejectedFor = new Set(incidents.filter(a => a.type === 'DOC_REJECTED').map(a => a.driverId))
  for (const d of drivers) {
    if (d.chefDeFlotteStatus === 'REJECTED' || rejectedFor.has(d.id) || !d.docsMissing?.length) continue
    const n = d.docsMissing.length
    items.push({ key: `docs-${d.id}`, sev: 2, title: `Dossier incomplet (${n} pièce${n > 1 ? 's' : ''})`, detail: `${d.name ?? 'Un coursier'} · à compléter`, tone: 'orange', grad: 'orange', d: ICONS.doc, action: { label: 'Compléter', to: `/fleet/drivers?d=${d.id}` } })
  }
  const open = incidents.filter(a => a.type !== 'SOS' && a.status !== 'RESOLVED').sort(bySeverity)
  for (const a of open) {
    const v = alertView(a)
    items.push({ key: a.id, sev: a.severity === 'critical' ? 0 : a.severity === 'high' ? 1 : 3, ...v })
  }
  return items.sort((a, b) => a.sev - b.sev)
}

function TodoRow({ it }) {
  const t = TONES[it.tone] ?? TONES.blue
  const bg = it.tone === 'blue' || it.tone === 'grey' ? C.bg : t.soft ?? t.bg
  const variant = it.tone === 'red' ? 'danger' : it.tone === 'orange' ? 'warn' : 'outline'
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 14, borderRadius: 16, background: bg }}>
      <IconTile d={it.d} grad={it.grad} />
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span style={{ fontWeight: 700, fontSize: 14 }}>{it.title}</span>
        <span style={{ fontSize: 13, color: C.muted }}>{it.detail}</span>
      </div>
      {it.action?.phone
        ? <LinkBtn href={telHref(it.action.phone)} variant={variant}>{it.action.label}</LinkBtn>
        : <LinkBtn to={it.action?.to ?? '/fleet/alerts'} variant={variant}>{it.action?.label ?? 'Voir'}</LinkBtn>}
    </div>
  )
}

const ORDER = { busy: 0, available: 1, offline: 2 }

export default function FleetDashboard() {
  const { fleetUser } = useFleetAuth()
  const { alertsCount } = useFleetLive()
  const { data, error, loading, reload } = useLoad(loadDashboard, [])
  useOnFleetAlert(useCallback(() => reload(true), [reload]))

  const firstName = (fleetUser?.name ?? '').trim().split(/\s+/)[0]
  const header = (
    <PageHeader eyebrow={fleetUser?.companyName || 'Chef de flotte'} title={firstName ? `Bonjour ${firstName}` : 'Ma flotte'}>
      <Link to="/fleet/alerts" aria-label={alertsCount ? `Alertes : ${alertsCount} à traiter` : 'Alertes'} style={{ position: 'relative', width: 48, height: 48, borderRadius: 14, background: '#FFFFFF', border: `1px solid ${C.line}`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.navy }}>
        <Icon d={ICONS.bell} size={22} width={1.8} />
        {alertsCount > 0 && <span style={{ position: 'absolute', top: 10, right: 11, width: 9, height: 9, borderRadius: 5, background: '#C0262D', border: '2px solid #FFFFFF' }} />}
      </Link>
      <LinkBtn to="/fleet/drivers?add=1" variant="primary" h={48} style={{ padding: '0 20px', fontSize: 14, boxShadow: '0 8px 20px rgba(0,119,182,.25)' }}>
        <Icon d={ICONS.plus} size={18} width={2.2} /> Ajouter un coursier
      </LinkBtn>
    </PageHeader>
  )

  if (loading && !data) return <>{header}<Loading /></>
  if (!data) return <>{header}<ErrorBox onRetry={reload}>{error}</ErrorBox></>

  const { stats, drivers, live, incidents, coursesToday } = data
  const today = stats.statsByPeriod?.today ?? {}
  const counts = { available: 0, busy: 0, offline: 0 }
  for (const d of drivers) if (d.onlineState) counts[d.onlineState]++
  const rolling = drivers.filter(d => d.onlineState).sort((a, b) => ORDER[a.onlineState] - ORDER[b.onlineState]).slice(0, 5)
  const todo = todoItems(drivers, incidents)
  const missing = Math.max(0, (stats.fleetMin ?? 0) - (stats.activeCount ?? 0))

  return (
    <>
      {header}
      {error && <ErrorBox onRetry={reload}>{error}</ErrorBox>}
      {!stats.isFleetReady && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 18px', borderRadius: 16, background: TONES.orange.soft, border: `1px solid ${TONES.orange.line}`, fontSize: 14 }}>
          <Icon d={ICONS.info} size={20} color={TONES.orange.fg} />
          <span>{missing > 0 ? `Encore ${missing} coursier${missing > 1 ? 's' : ''} validé${missing > 1 ? 's' : ''} pour être opérationnel.` : 'Votre flotte est en cours de vérification par DEM.'}</span>
        </div>
      )}

      <section aria-label="Argent du jour" style={{ borderRadius: 24, padding: '28px 32px', background: 'linear-gradient(120deg, #E6F7FB 0%, #FFFFFF 55%, #F0FBFF 100%)', border: '1px solid #D5EEF6', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))', gap: 24, alignItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.08em', color: C.primary }}>GAGNÉ PAR VOS COURSIERS · AUJOURD’HUI</span>
          <span style={{ fontSize: 44, fontWeight: 800, letterSpacing: '-.02em' }}>{fcfa(stats.driversEarnings?.today ?? stats.earningsToday)}</span>
          <span style={{ fontSize: 14, color: C.muted }}>Frais DEM payés par les clients : <strong style={{ color: C.navy }}>{fcfa(stats.demFees?.today)}</strong></span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap: 12 }}>
          {[
            [today.courses ?? 0, `course${(today.courses ?? 0) > 1 ? 's' : ''} livrée${(today.courses ?? 0) > 1 ? 's' : ''}`],
            [<>{stats.activeCount} <span style={{ fontSize: 15, fontWeight: 600, color: C.muted }}>/ {stats.fleetMax}</span></>, 'coursiers actifs'],
            [stats.motosCount ?? 0, `moto${(stats.motosCount ?? 0) > 1 ? 's' : ''}`],
          ].map(([v, l], i) => (
            <div key={i} style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, padding: 16, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 26, fontWeight: 800 }}>{v}</span>
              <span style={{ fontSize: 13, color: C.muted }}>{l}</span>
            </div>
          ))}
        </div>
      </section>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(420px, 100%), 1fr))', gap: 24 }}>
        <Card style={{ gap: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <h2 style={{ margin: 0 }}><Label>Qui roule maintenant</Label></h2>
            <Link to="/fleet/map" style={{ fontSize: 14, fontWeight: 700, textDecoration: 'none' }}>Voir la carte</Link>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <Pill tone="green" size={13}>{counts.available} disponible{counts.available > 1 ? 's' : ''}</Pill>
            <Pill tone="blue" size={13}>{counts.busy} en course</Pill>
            <Pill tone="grey" size={13}>{counts.offline} hors ligne</Pill>
          </div>
          {rolling.length === 0
            ? <Empty title="Aucun coursier" text="Ajoutez vos coursiers : ils apparaîtront ici dès que DEM les aura validés." />
            : (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {rolling.map((d, i) => {
                  const s = driverStatus(d)
                  const l = live.get(d.id)
                  const where = d.onlineState === 'busy' && l?.currentOrder?.dropoffArea ? `vers ${l.currentOrder.dropoffArea}`
                    : d.onlineState === 'offline' && l?.lastSeenAt ? `vu ${ago(l.lastSeenAt)}` : null
                  return (
                    <Link key={d.id} to={`/fleet/drivers?d=${d.id}`} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderTop: i ? `1px solid ${C.line2}` : 'none', textDecoration: 'none', color: C.navy }}>
                      <Avatar name={d.name} url={d.avatar} tone={d.onlineState === 'offline' ? 'grey' : 'blue'} />
                      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                        <span style={{ fontWeight: 700, fontSize: 14 }}>{d.name ?? d.phone}</span>
                        <span style={{ fontSize: 12, color: C.muted }}>{[d.moto?.plate ?? 'Sans moto', where].filter(Boolean).join(' · ')}</span>
                      </span>
                      <Pill tone={s.tone}>{s.label}</Pill>
                    </Link>
                  )
                })}
              </div>
            )}
        </Card>

        <Card style={{ gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <h2 style={{ margin: 0 }}><Label>À traiter</Label></h2>
            <span style={{ fontSize: 13, color: C.muted }}>{todo.length ? `${todo.length} point${todo.length > 1 ? 's' : ''}` : ''}</span>
          </div>
          {todo.length === 0
            ? <Empty title="Tout est en ordre" text="Aucun coursier à traiter pour le moment." />
            : todo.slice(0, 5).map(it => <TodoRow key={it.key} it={it} />)}
          {todo.length > 5 && <Link to="/fleet/alerts" style={{ fontSize: 14, fontWeight: 700, textDecoration: 'none' }}>Voir les {todo.length} points</Link>}
        </Card>
      </div>

      <Card style={{ padding: '8px 8px 4px', gap: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '16px 16px 8px' }}>
          <h2 style={{ margin: 0 }}><Label>Vos coursiers · aujourd’hui</Label></h2>
          <Link to="/fleet/drivers" style={{ fontSize: 14, fontWeight: 700, textDecoration: 'none' }}>Voir tous les coursiers</Link>
        </div>
        {drivers.length === 0
          ? <Empty title="Pas encore de coursier" text="Ajoutez votre premier coursier pour constituer votre flotte." />
          : (
            <div style={{ overflowX: 'auto' }}>
              <table className="fleet-t" style={{ minWidth: 760 }}>
                <thead><tr>
                  <th scope="col" style={{ width: '28%' }}>Coursier</th><th scope="col" style={{ width: '16%' }}>Statut</th>
                  <th scope="col" style={{ width: '18%' }}>Moto</th><th scope="col" style={{ width: '12%', textAlign: 'right' }}>Courses</th>
                  <th scope="col" style={{ width: '14%', textAlign: 'right' }}>Gagné</th><th scope="col" style={{ width: '12%' }}>Papiers</th>
                </tr></thead>
                <tbody>
                  {drivers.map(d => {
                    const s = driverStatus(d)
                    const p = papersOf(d)
                    return (
                      <tr key={d.id}>
                        <th scope="row" style={{ textAlign: 'left', fontWeight: 700 }}><Link to={`/fleet/drivers?d=${d.id}`} style={{ color: C.navy, textDecoration: 'none' }}>{d.name ?? d.phone}</Link></th>
                        <td><Pill tone={s.tone}>{s.label}</Pill></td>
                        <td style={{ color: d.moto ? C.navy : C.muted }}>{d.moto?.plate ?? 'Sans moto'}</td>
                        <td style={{ textAlign: 'right' }}>{coursesToday.get(d.id) ?? 0}</td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>{fcfa(d.earningsToday)}</td>
                        <td style={{ color: p.color, fontWeight: 600 }}>{p.text}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
      </Card>
    </>
  )
}
