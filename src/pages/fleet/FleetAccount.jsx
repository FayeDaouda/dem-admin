// Compte du chef de flotte (maquette « Compte ») : profil, taille de la
// flotte et demande de places, profils, pièces, mot de passe.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import fleetApi from '../../lib/fleetApi'
import { useFleetAuth } from '../../contexts/FleetAuthContext'
import { useFleetLive } from './fleetLive'
import {
  C, TONES, GRAD, ICONS, Icon, IconTile, Pill, Card, Label, Btn, Loading, ErrorBox, Modal, Field,
  inputStyle, localPhone, errMsg, useLoad,
} from './fleetUi'

const STATUS = {
  ACTIVE:   ['Chef de flotte, profil actif', 'green'],
  PENDING:  ['Dossier en cours de vérification', 'orange'],
  REJECTED: ['Dossier à corriger', 'red'],
}

async function loadAccount() {
  const [me, ext] = await Promise.all([
    fleetApi.get('/users/me').then(r => r.data),
    fleetApi.get('/chefs-de-flotte/me/fleet-extension').then(r => r.data?.requests ?? []).catch(() => []),
  ])
  return { me, ext }
}

function ExtensionModal({ current, onClose, onSaved }) {
  const [size, setSize] = useState(String((current ?? 0) + 2))
  const [why, setWhy] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function send() {
    const n = parseInt(size, 10)
    if (!n || n <= (current ?? 0)) { setError(`Indiquez plus de ${current} places.`); return }
    setBusy(true); setError('')
    try { await fleetApi.post('/chefs-de-flotte/me/fleet-extension', { requestedSize: n, justification: why.trim() || undefined }); onSaved() }
    catch (e) { setError(errMsg(e)); setBusy(false) }
  }
  return (
    <Modal title="Demander plus de places" eyebrow={`Aujourd’hui : ${current} places`} onClose={onClose} width={480}>
      <Field label="Nombre de places souhaité"><input type="number" min={(current ?? 0) + 1} max={200} value={size} onChange={e => setSize(e.target.value)} style={inputStyle} /></Field>
      <Field label="Pourquoi ? (facultatif)"><textarea rows={3} maxLength={500} value={why} onChange={e => setWhy(e.target.value)} placeholder="Par exemple : deux nouvelles motos livrées cette semaine." style={{ ...inputStyle, height: 'auto', padding: '10px 12px', resize: 'vertical' }} /></Field>
      <ErrorBox>{error}</ErrorBox>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
        <Btn variant="ghost" onClick={onClose} disabled={busy}>Annuler</Btn>
        <Btn variant="plain" onClick={send} disabled={busy}>{busy ? 'Envoi…' : 'Envoyer à DEM'}</Btn>
      </div>
    </Modal>
  )
}

function PasswordCard() {
  const { setPassword, logout } = useFleetAuth()
  const navigate = useNavigate()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  async function change() {
    if (!current) { setMsg({ tone: 'red', text: 'Indiquez votre mot de passe actuel.' }); return }
    if (next.length < 6) { setMsg({ tone: 'red', text: 'Le nouveau mot de passe doit contenir au moins 6 caractères.' }); return }
    setBusy(true); setMsg(null)
    try { await setPassword(next, undefined, current); setCurrent(''); setNext(''); setMsg({ tone: 'green', text: 'Mot de passe changé. Vos autres connexions sont fermées.' }) }
    catch (e) { setMsg({ tone: 'red', text: errMsg(e) }) }
    finally { setBusy(false) }
  }
  return (
    <Card style={{ gap: 12 }}>
      <Label>Sécurité</Label>
      <Field label="Mot de passe actuel"><input type="password" autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)} style={inputStyle} /></Field>
      <Field label="Nouveau mot de passe"><input type="password" autoComplete="new-password" value={next} onChange={e => setNext(e.target.value)} style={inputStyle} /></Field>
      {msg ? <span role="status" style={{ fontSize: 13, fontWeight: 600, color: TONES[msg.tone].fg }}>{msg.text}</span>
        : <span style={{ fontSize: 12, color: C.muted }}>Vos autres connexions seront fermées.</span>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        <Btn variant="plain" style={{ flex: '1 1 160px' }} disabled={busy} onClick={change}>{busy ? '…' : 'Changer le mot de passe'}</Btn>
        <Btn variant="danger" style={{ flex: '1 1 120px' }} onClick={() => { logout(); navigate('/fleet/login') }}>Se déconnecter</Btn>
      </div>
    </Card>
  )
}

export default function FleetAccount() {
  const { fleetUser } = useFleetAuth()
  const { stats, refresh } = useFleetLive()
  const { data, error, loading, reload } = useLoad(loadAccount, [])
  const [modal, setModal] = useState(false)
  const [ambHint, setAmbHint] = useState(false)

  const title = <h1 style={{ margin: 0, fontSize: 30, fontWeight: 800 }}>Compte</h1>
  if (loading && !data) return <>{title}<Loading /></>
  if (!data) return <>{title}<ErrorBox onRetry={reload}>{error}</ErrorBox></>

  const me = data.me ?? {}
  const st = me.chefDeFlotteStatus ?? fleetUser?.chefDeFlotteStatus
  const [stLabel, stTone] = STATUS[st] ?? STATUS.PENDING
  const size = stats?.fleetSize ?? 0
  const max = stats?.fleetMax ?? me.fleetMaxSize ?? 0
  const pending = data.ext.find(r => r.status === 'PENDING')
  const lastRefused = !pending && data.ext[0]?.status === 'REJECTED' ? data.ext[0] : null
  const piece = (url) => !url ? ['Manquante', TONES.orange.fg] : st === 'ACTIVE' ? ['Validée', TONES.green.fg] : st === 'REJECTED' ? ['À corriger', TONES.red.fg] : ['En vérification', TONES.blue.fg]

  return (
    <>
      {title}
      <section style={{ borderRadius: 24, padding: '24px 28px', background: 'linear-gradient(120deg, #E6F7FB 0%, #FFFFFF 60%)', border: '1px solid #D5EEF6', display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'center' }}>
        {me.avatar
          ? <img src={me.avatar} alt="" style={{ width: 72, height: 72, borderRadius: 36, objectFit: 'cover' }} />
          : <span aria-hidden="true" style={{ width: 72, height: 72, borderRadius: 36, background: GRAD.avatar, fontWeight: 800, fontSize: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 20px rgba(0,180,216,.3)' }}>{(me.name ?? '?').trim().split(/\s+/).map(x => x[0]).slice(0, 2).join('').toUpperCase()}</span>}
        <div style={{ flex: '1 1 240px', display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 22, fontWeight: 800 }}>{me.name ?? fleetUser?.name}</span>
          <span style={{ fontSize: 14, color: C.muted }}>{[me.companyName, me.phone ? `+221 ${localPhone(me.phone)}` : null, me.email].filter(Boolean).join(' · ')}</span>
        </div>
        <Pill tone={stTone} size={13}>{stLabel}</Pill>
      </section>
      {st === 'REJECTED' && me.rejectionReason && <ErrorBox>Motif de DEM : {me.rejectionReason}. Corrigez votre dossier depuis l’app DEM.</ErrorBox>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(380px, 100%), 1fr))', gap: 20 }}>
        <Card style={{ gap: 14 }}>
          <Label>Taille de la flotte</Label>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}><span style={{ fontSize: 32, fontWeight: 800 }}>{size}</span><span style={{ fontSize: 15, color: C.muted }}>coursier{size > 1 ? 's' : ''} sur {max} places</span></div>
          <div role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={size} style={{ height: 10, borderRadius: 5, background: '#E6F2F8', overflow: 'hidden' }}>
            <div style={{ width: `${max ? Math.min(100, (size / max) * 100) : 0}%`, height: '100%', borderRadius: 5, background: 'linear-gradient(90deg, #48CAE4 0%, #0077B6 100%)' }} />
          </div>
          {pending && (
            <div style={{ padding: 14, borderRadius: 14, background: TONES.orange.soft, border: `1px solid ${TONES.orange.line}`, fontSize: 13 }}>
              <strong>Demande en cours : {pending.requestedSize} places</strong><br />
              <span style={{ color: C.muted }}>{pending.justification ? `« ${pending.justification} » · ` : ''}en attente de DEM</span>
            </div>
          )}
          {lastRefused && (
            <div style={{ padding: 14, borderRadius: 14, background: TONES.red.soft, border: `1px solid ${TONES.red.line}`, fontSize: 13 }}>
              <strong>Dernière demande refusée ({lastRefused.requestedSize} places)</strong>{lastRefused.adminNotes ? <><br /><span style={{ color: C.muted }}>{lastRefused.adminNotes}</span></> : null}
            </div>
          )}
          <Btn disabled={!!pending || st !== 'ACTIVE'} onClick={() => setModal(true)}>Demander plus de places</Btn>
        </Card>

        <Card style={{ gap: 12 }}>
          <Label>Mes profils</Label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 14, borderRadius: 14, border: `2px solid ${C.turquoise}`, background: C.soft2 }}>
            <IconTile d={ICONS.people} />
            <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}><span style={{ fontWeight: 700, fontSize: 14 }}>Chef de flotte</span><span style={{ fontSize: 12, color: C.muted }}>Profil actif</span></span>
          </div>
          <button type="button" aria-expanded={ambHint} onClick={() => setAmbHint(v => !v)} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 14, borderRadius: 14, border: `1px solid ${C.line}`, background: '#FFFFFF', color: C.navy, textAlign: 'left', cursor: 'pointer' }}>
            <IconTile d={ICONS.star} grad="gold" />
            <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}><span style={{ fontWeight: 700, fontSize: 14 }}>Deviens ambassadeur</span><span style={{ fontSize: 12, color: C.muted }}>Commerçants et gains</span></span>
            <Icon d={ICONS.chevron} size={18} color={C.muted} style={{ transform: ambHint ? 'rotate(90deg)' : 'none' }} />
          </button>
          {ambHint && <span style={{ fontSize: 13, color: C.text2, padding: '0 4px' }}>L’espace Ambassadeur s’ouvre dans l’app DEM : Compte › Mes profils.</span>}
        </Card>

        <Card style={{ gap: 12 }}>
          <Label>Mes pièces</Label>
          {[['CNI recto', piece(me.cniRecto)], ['CNI verso', piece(me.cniVerso)]].map(([l, [t, color]], i) => (
            <div key={l} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, padding: '8px 0', borderTop: i ? `1px solid ${C.line2}` : 'none' }}><span>{l}</span><span style={{ color, fontWeight: 700 }}>{t}</span></div>
          ))}
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, padding: '8px 0', borderTop: `1px solid ${C.line2}` }}>
            <span>NINEA / RCCM</span><span style={{ color: me.ninea || me.rccm ? C.navy : C.muted, fontWeight: 600 }}>{[me.ninea, me.rccm].filter(Boolean).join(' · ') || 'Facultatif'}</span>
          </div>
        </Card>

        <PasswordCard />
      </div>

      {modal && <ExtensionModal current={max} onClose={() => setModal(false)} onSaved={() => { setModal(false); reload(true); refresh() }} />}
    </>
  )
}
