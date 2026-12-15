// Alertes de la flotte en direct (maquette « Alertes (SOS en direct) »).
import { useCallback, useState } from 'react'
import fleetApi from '../../lib/fleetApi'
import { useFleetLive } from './fleetLive'
import { alertView, bySeverity } from './fleetAlertsKit'
import {
  C, TONES, GRAD, ICONS, Icon, IconTile, Card, PageHeader, Btn, LinkBtn, Loading, ErrorBox, Empty, Segmented,
  inputStyle, ago, telHref, waHref, errMsg, useLoad, useOnFleetAlert,
} from './fleetUi'

const isSynthetic = (a) => /^(inactive|insurance|debt|doc|moto)-/.test(a.id)

function SosCard({ a, live, onChanged }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const phone = a.driverPhone ?? live?.phone
  const where = [live?.moto?.plate ? `moto ${live.moto.plate}` : null, live?.currentOrder ? `course vers ${live.currentOrder.dropoffArea ?? 'l’arrivée'}` : null].filter(Boolean).join(' · ')
  async function take() {
    setBusy(true); setError('')
    try { await fleetApi.patch(`/chefs-de-flotte/me/incidents/${a.id}`, { status: 'INVESTIGATING' }); onChanged() } catch (e) { setError(errMsg(e)) } finally { setBusy(false) }
  }
  return (
    <section aria-label="SOS en cours" style={{ borderRadius: 24, padding: '24px 28px', background: 'linear-gradient(120deg, #FFF1F1 0%, #FFFFFF 70%)', border: '2px solid #F87171', display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'center', boxShadow: '0 14px 36px rgba(192,38,45,.14)' }}>
      <span style={{ width: 64, height: 64, borderRadius: 32, background: GRAD.red, display: 'flex', alignItems: 'center', justifyContent: 'center', animation: 'fleet-pulse 1.6s ease-out infinite', flexShrink: 0, color: '#FFFFFF', fontWeight: 800, fontSize: 16, letterSpacing: '.04em' }}>SOS</span>
      <div style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.08em', color: TONES.red.fg, textTransform: 'uppercase' }}>SOS · {ago(a.openedAt)}{a.status === 'INVESTIGATING' ? ' · pris en charge' : ''}</span>
        <span style={{ fontSize: 22, fontWeight: 800 }}>{a.driverName ?? 'Un coursier'} demande de l’aide</span>
        {where && <span style={{ fontSize: 14, color: C.muted }}>{where}</span>}
        {error && <span style={{ fontSize: 13, color: TONES.red.fg, fontWeight: 600 }}>{error}</span>}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        {phone && <LinkBtn href={telHref(phone)} variant="sos" h={48} style={{ fontSize: 14, padding: '0 22px' }}>Appeler</LinkBtn>}
        {phone && <LinkBtn href={waHref(phone)} variant="danger" h={48} style={{ fontSize: 14 }}>WhatsApp</LinkBtn>}
        {a.mapsUrl
          ? <LinkBtn href={a.mapsUrl} variant="danger" h={48} style={{ fontSize: 14 }}>Voir sa position</LinkBtn>
          : <LinkBtn to="/fleet/map" variant="danger" h={48} style={{ fontSize: 14 }}>Voir sur la carte</LinkBtn>}
        {a.status !== 'INVESTIGATING' && <Btn variant="ghost" h={48} disabled={busy} onClick={take}>{busy ? '…' : 'Je m’en occupe'}</Btn>}
      </div>
    </section>
  )
}

function NoteForm({ a, onChanged }) {
  const [note, setNote] = useState(a.chefNote ?? '')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  async function send(body, key) {
    setBusy(key); setError(''); setSaved(false)
    try { await fleetApi.patch(`/chefs-de-flotte/me/incidents/${a.id}`, body); setSaved(key === 'note'); onChanged() } catch (e) { setError(errMsg(e)) } finally { setBusy('') }
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 600, color: C.text2 }}>Votre note pour DEM
        <textarea rows={2} maxLength={1000} value={note} onChange={e => { setNote(e.target.value); setSaved(false) }} placeholder="Ce que vous avez vu avec le coursier…" style={{ ...inputStyle, height: 'auto', padding: '10px 12px', resize: 'vertical' }} />
      </label>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <Btn variant="plain" h={40} disabled={!!busy || note.trim() === (a.chefNote ?? '')} onClick={() => send({ chefNote: note }, 'note')}>{busy === 'note' ? '…' : 'Envoyer'}</Btn>
        {a.canResolve && <Btn variant="ghost" h={40} disabled={!!busy} onClick={() => send({ status: 'RESOLVED' }, 'resolve')}>{busy === 'resolve' ? '…' : 'Marquer comme réglé'}</Btn>}
        {saved && <span style={{ fontSize: 13, color: TONES.green.fg, fontWeight: 600 }}>Note envoyée</span>}
        {error && <span style={{ fontSize: 13, color: TONES.red.fg, fontWeight: 600 }}>{error}</span>}
      </div>
    </div>
  )
}

function AlertRow({ a, first, onChanged }) {
  const v = alertView(a)
  const variant = v.tone === 'red' ? 'danger' : v.tone === 'orange' ? 'warn' : 'outline'
  const real = !isSynthetic(a)
  const resolved = a.status === 'RESOLVED'
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16, padding: '16px 0', borderTop: first ? 'none' : `1px solid ${C.line2}`, opacity: resolved ? .7 : 1 }}>
      {v.incident || v.tone === 'grey'
        ? <span style={{ width: 44, height: 44, borderRadius: 14, background: C.chip, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Icon d={v.d} size={22} color={C.primary} /></span>
        : <IconTile d={v.d} grad={v.grad} size={44} radius={14} iconSize={22} />}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontWeight: 700, fontSize: 15 }}>{v.title}{resolved ? ' · réglé' : a.status === 'INVESTIGATING' ? ' · en cours' : ''}</span>
          <span style={{ fontSize: 13, color: C.muted }}>{v.detail}</span>
        </div>
        {real && !resolved && <NoteForm a={a} onChanged={onChanged} />}
        {real && resolved && a.chefNote && <span style={{ fontSize: 13, color: C.text2 }}>Votre note : {a.chefNote}</span>}
      </div>
      <span style={{ fontSize: 12, color: C.muted, whiteSpace: 'nowrap', paddingTop: 2 }}>{ago(a.resolvedAt ?? a.openedAt)}</span>
      {v.action?.phone
        ? <LinkBtn href={telHref(v.action.phone)} variant={variant}>{v.action.label}</LinkBtn>
        : v.action?.to ? <LinkBtn to={v.action.to} variant={variant}>{v.action.label}</LinkBtn> : null}
    </div>
  )
}

export default function FleetAlerts() {
  const { sos: liveSos, refresh } = useFleetLive()
  const { data, error, loading, reload } = useLoad(() => fleetApi.get('/chefs-de-flotte/me/incidents').then(r => r.data), [])
  const reloadAll = useCallback(() => { reload(true); refresh() }, [reload, refresh])
  useOnFleetAlert(useCallback(() => reload(true), [reload]))
  const [tab, setTab] = useState('open')

  const all = data ?? []
  const sos = all.filter(a => a.type === 'SOS' && a.status !== 'RESOLVED')
  const open = all.filter(a => a.type !== 'SOS' && a.status !== 'RESOLVED').sort(bySeverity)
  const shown = tab === 'open' ? open : tab === 'resolved' ? all.filter(a => a.status === 'RESOLVED') : all.filter(a => a.type !== 'SOS' || a.status === 'RESOLVED')
  const liveById = new Map(liveSos.map(d => [d.id, d]))
  const notActive = /validé par DEM/.test(error ?? '')

  return (
    <>
      <PageHeader eyebrow={data ? `En direct · ${open.length + sos.length} à traiter` : 'En direct'} title="Alertes">
        <Segmented label="Filtrer" value={tab} onChange={setTab} items={[{ key: 'open', label: 'À traiter' }, { key: 'all', label: 'Toutes' }, { key: 'resolved', label: 'Réglées' }]} />
      </PageHeader>
      {error && !notActive && <ErrorBox onRetry={reload}>{error}</ErrorBox>}
      {sos.map(a => <SosCard key={a.id} a={a} live={liveById.get(a.driverId)} onChanged={reloadAll} />)}
      {loading && !data ? <Loading /> : (
        <Card style={{ padding: '8px 20px', gap: 0 }}>
          {notActive ? <Empty title="Pas encore d’alertes" text="Les alertes de votre flotte s’affichent quand DEM a validé votre compte chef de flotte." />
            : shown.length === 0 ? <Empty title={tab === 'resolved' ? 'Rien de réglé pour le moment' : 'Tout est en ordre'} text={tab === 'open' ? 'Aucune alerte à traiter. Vous serez prévenu ici en direct.' : undefined} />
            : shown.map((a, i) => <AlertRow key={a.id} a={a} first={i === 0} onChanged={reloadAll} />)}
        </Card>
      )}
    </>
  )
}
