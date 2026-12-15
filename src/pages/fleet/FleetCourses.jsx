// Courses de la flotte (maquette « Courses ») : jamais de données client,
// seulement les quartiers, le prix et la part du coursier.
import { useCallback, useEffect, useState } from 'react'
import fleetApi from '../../lib/fleetApi'
import {
  C, Pill, Card, PageHeader, Btn, Loading, ErrorBox, Empty, FilterChips, Segmented, StatTile,
  fcfa, timeFr, dateFr, errMsg, useOnFleetAlert,
} from './fleetUi'

const PERIODS = [{ key: 'today', label: 'Aujourd’hui' }, { key: '7d', label: '7 jours' }, { key: '30d', label: '30 jours' }]
const STATUS = { IN_PROGRESS: ['En route', 'blue'], DONE: ['Livrée', 'green'], CANCELLED: ['Annulée', 'red'] }

export default function FleetCourses() {
  const [period, setPeriod] = useState('today')
  const [status, setStatus] = useState('')
  const [driver, setDriver] = useState('')
  const [page, setPage] = useState(null) // { orders, summary, nextCursor }
  const [offers, setOffers] = useState(null)
  const [loading, setLoading] = useState(true)
  const [more, setMore] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    setError('')
    try {
      const [o, s] = await Promise.all([
        fleetApi.get('/chefs-de-flotte/me/orders', { params: { period, status: status || undefined, limit: 50 } }),
        fleetApi.get('/chefs-de-flotte/me/offers-summary', { params: { period } }).catch(() => ({ data: null })),
      ])
      setPage(o.data); setOffers(s.data)
    } catch (e) { setError(errMsg(e, 'Chargement impossible. Vérifiez votre connexion.')) }
    finally { setLoading(false) }
  }, [period, status])

  useEffect(() => { load() }, [load])
  useOnFleetAlert(useCallback(() => load(true), [load]))

  async function loadMore() {
    if (!page?.nextCursor) return
    setMore(true)
    try {
      const { data } = await fleetApi.get('/chefs-de-flotte/me/orders', { params: { period, status: status || undefined, limit: 50, cursor: page.nextCursor } })
      setPage(p => ({ ...data, orders: [...p.orders, ...data.orders] }))
    } catch (e) { setError(errMsg(e)) } finally { setMore(false) }
  }

  const sum = page?.summary
  const orders = (page?.orders ?? []).filter(o => !driver || o.driver?.id === driver)
  const drivers = [...new Map((page?.orders ?? []).filter(o => o.driver).map(o => [o.driver.id, o.driver.name ?? o.driver.phone])).entries()]

  return (
    <>
      <PageHeader eyebrow="Toute la flotte" title="Courses">
        <Segmented items={PERIODS} value={period} onChange={setPeriod} />
      </PageHeader>

      {error && <ErrorBox onRetry={() => load()}>{error}</ErrorBox>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))', gap: 16 }}>
        <StatTile value={sum?.done ?? '–'} label={`livrée${(sum?.done ?? 0) > 1 ? 's' : ''}`} />
        <StatTile value={sum?.inProgress ?? '–'} label="en route" />
        <StatTile value={sum ? fcfa(sum.driversEarnings) : '–'} label="gagné par vos coursiers" />
        <div style={{ background: 'linear-gradient(120deg, #E6F7FB 0%, #FFFFFF 100%)', border: '1px solid #D5EEF6', borderRadius: 18, padding: 18, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 28, fontWeight: 800 }}>{offers?.offered ?? '–'} <span style={{ fontSize: 14, fontWeight: 600, color: C.muted }}>offres · {offers?.accepted ?? 0} acceptée{(offers?.accepted ?? 0) > 1 ? 's' : ''}</span></span>
          <span style={{ fontSize: 13, color: C.muted }}>courses proposées à vos coursiers</span>
        </div>
      </div>

      <Card style={{ padding: 8, gap: 0 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '12px 12px 8px', alignItems: 'center' }}>
          <FilterChips small value={status} onChange={setStatus} items={[
            { key: '', label: 'Toutes' }, { key: 'IN_PROGRESS', label: 'En route' }, { key: 'DONE', label: 'Livrées' }, { key: 'CANCELLED', label: 'Annulées' },
          ]} />
          <label style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: C.text2 }}>Coursier
            <select value={driver} onChange={e => setDriver(e.target.value)} style={{ height: 36, borderRadius: 10, border: `1px solid ${C.line}`, background: '#FFFFFF', fontSize: 13, color: C.navy, padding: '0 10px' }}>
              <option value="">Tous</option>
              {drivers.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
        </div>
        {loading && !page ? <Loading /> : orders.length === 0 ? (
          <Empty title="Aucune course" text={period === 'today' ? 'Pas encore de course aujourd’hui pour ce filtre.' : 'Aucune course sur cette période pour ce filtre.'} />
        ) : (
          <div style={{ overflowX: 'auto', opacity: loading ? .6 : 1 }}>
            <table className="fleet-t" style={{ minWidth: 860 }}>
              <thead><tr>
                <th scope="col" style={{ width: '9%' }}>{period === 'today' ? 'Heure' : 'Date'}</th><th scope="col" style={{ width: '16%' }}>Coursier</th>
                <th scope="col" style={{ width: '35%' }}>Trajet</th><th scope="col" style={{ width: '14%' }}>Statut</th>
                <th scope="col" style={{ width: '13%', textAlign: 'right' }}>Prix client</th><th scope="col" style={{ width: '13%', textAlign: 'right' }}>Pour le coursier</th>
              </tr></thead>
              <tbody>
                {orders.map(o => {
                  const [label, tone] = STATUS[o.group] ?? STATUS.DONE
                  const cancelled = o.group === 'CANCELLED'
                  const sub = [
                    o.isBatch ? `Livraison groupée${o.stopIndex ? ` · arrêt ${o.stopIndex}/${o.stopCount ?? '?'}` : ''}` : `#${o.ref}`,
                    o.distanceKm != null ? `${o.distanceKm.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} km` : null,
                    o.moto?.plate,
                    cancelled && o.compensation ? 'dédommagée' : null,
                  ].filter(Boolean).join(' · ')
                  return (
                    <tr key={o.id}>
                      <td style={{ color: C.muted, whiteSpace: 'nowrap' }}>{period === 'today' ? timeFr(o.createdAt) : dateFr(o.createdAt, true)}</td>
                      <th scope="row" style={{ textAlign: 'left', fontWeight: 700 }}>{o.driver?.name ?? '—'}</th>
                      <td><div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        <span style={{ fontWeight: 600 }}>{o.pickupArea ?? 'Départ'} → {o.dropoffArea ?? 'Arrivée'}</span>
                        <span style={{ fontSize: 12, color: C.muted }}>{sub}</span>
                      </div></td>
                      <td><Pill tone={tone}>{label}</Pill></td>
                      <td style={{ textAlign: 'right', color: cancelled ? C.muted : C.navy }}>{fcfa((o.price ?? 0) + (o.demFee ?? 0))}</td>
                      <td style={{ textAlign: 'right', fontWeight: cancelled && !o.driverEarning ? 400 : 700, color: cancelled && !o.driverEarning ? C.muted : C.navy }}>{fcfa(o.driverEarning)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {page?.nextCursor && !driver && (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 12 }}>
            <Btn onClick={loadMore} disabled={more}>{more ? 'Chargement…' : 'Voir plus de courses'}</Btn>
          </div>
        )}
      </Card>
    </>
  )
}
