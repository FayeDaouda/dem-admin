// Coursiers de la flotte + fiche (maquette « Coursiers + fiche »).
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import fleetApi from '../../lib/fleetApi'
import { useFleetLive } from './fleetLive'
import {
  C, TONES, ICONS, Icon, Pill, Card, Label, PageHeader, Btn, LinkBtn, Avatar, Loading, ErrorBox, Empty, Modal, Field,
  inputStyle, FilterChips, fcfa, localPhone, telHref, waHref, driverStatus, errMsg, useLoad, useOnFleetAlert, dateFr,
} from './fleetUi'

// Pièces d'un coursier de la flotte (la CNI n'est demandée qu'aux indépendants)
const DOCS = [
  { key: 'avatar',         label: 'Photo de profil',      required: true },
  { key: 'licenseFront',   label: 'Permis recto',         required: true },
  { key: 'licenseBack',    label: 'Permis verso',         required: true },
  { key: 'carteGrise',     label: 'Carte grise recto',    required: true },
  { key: 'carteGriseBack', label: 'Carte grise verso',    required: true },
  { key: 'vehiclePhoto',   label: 'Photo de la moto',     required: true },
  { key: 'assurance',      label: 'Attestation assurance', required: true },
  { key: 'casquePhoto',    label: 'Photo du casque',      required: false },
]
const DOC_STATE = {
  VALID:    { label: 'Validé', tone: 'green' },
  PENDING:  { label: 'En vérification', tone: 'blue' },
  REJECTED: { label: 'Refusé', tone: 'red' },
  MISSING:  { label: 'Manquant', tone: 'orange' },
}

const isBlocked = d => !!(d.money?.feeBlocked || d.money?.shopBlocked)

function lookAt(d) {
  if (d.chefDeFlotteStatus === 'PENDING') return { text: 'Dossier en cours de vérification', color: C.muted }
  if (d.chefDeFlotteStatus === 'REJECTED') return { text: d.rejectionReason ? `Refusé : ${d.rejectionReason}` : 'Dossier refusé par DEM', color: TONES.red.fg }
  if (isBlocked(d)) {
    const owed = (d.money?.feeDebt ?? 0) + (d.money?.shopDebt ?? 0)
    return { text: owed ? `Doit ${fcfa(owed)}` : 'Bloqué par une dette', color: TONES.red.fg }
  }
  const parts = []
  if (d.pendingAvatar) parts.push('Photo à valider')
  if (d.docsMissing?.length) parts.push(`Dossier incomplet (${d.docsMissing.length} pièce${d.docsMissing.length > 1 ? 's' : ''})`)
  if (d.insuranceDaysLeft != null && d.insuranceDaysLeft <= 30) parts.push(d.insuranceDaysLeft < 0 ? 'Assurance expirée' : `Assurance J-${d.insuranceDaysLeft}`)
  if (!d.moto && d.chefDeFlotteStatus === 'ACTIVE') parts.push('Sans moto')
  if (parts.length) return { text: parts.join(' · '), color: TONES.orange.fg }
  return { text: 'Tout est en ordre', color: TONES.green.fg }
}

async function uploadFile(file) {
  const fd = new FormData()
  fd.append('file', file)
  const { data } = await fleetApi.post('/chefs-de-flotte/me/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 60000 })
  return data.url
}

function FilePick({ label, file, onPick, state, required }) {
  const done = !!file
  return (
    <label style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 52, padding: '0 12px', borderRadius: 14, cursor: 'pointer', border: done ? `2px solid ${C.turquoise}` : `1px dashed ${required ? '#B7DCEA' : C.line}`, background: done ? C.soft2 : '#FFFFFF', fontSize: 13 }}>
      <input type="file" accept="image/*,application/pdf" onChange={e => onPick(e.target.files?.[0] ?? null)} style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} />
      <Icon d={done ? ICONS.docOk : ICONS.camera} size={18} color={done ? C.primary : C.muted} />
      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span style={{ fontWeight: 700 }}>{label}{required ? '' : ' (facultatif)'}</span>
        <span style={{ fontSize: 12, color: C.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{done ? file.name : state ?? 'Choisir un fichier'}</span>
      </span>
    </label>
  )
}

function AddDriverModal({ onClose, onSaved }) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('+221 ')
  const [files, setFiles] = useState({})
  const [expiry, setExpiry] = useState('')
  const [step, setStep] = useState('')
  const [error, setError] = useState('')
  const missing = DOCS.filter(d => d.required && !files[d.key])

  async function save() {
    if (name.trim().length < 2) { setError('Indiquez le nom du coursier.'); return }
    if (phone.replace(/\D/g, '').length < 9) { setError('Indiquez le numéro du coursier.'); return }
    if (missing.length) { setError(`Ajoutez : ${missing.map(d => d.label.toLowerCase()).join(', ')}.`); return }
    if (!expiry) { setError('Indiquez la date de fin de l’assurance.'); return }
    setError('')
    try {
      const urls = {}
      const picked = DOCS.filter(d => files[d.key])
      for (let i = 0; i < picked.length; i++) {
        setStep(`Envoi des pièces (${i + 1}/${picked.length})…`)
        urls[picked[i].key] = await uploadFile(files[picked[i].key])
      }
      setStep('Création du coursier…')
      await fleetApi.post('/chefs-de-flotte/me/drivers', { name: name.trim(), phone: phone.replace(/\s/g, ''), insuranceExpiry: expiry, ...urls })
      onSaved()
    } catch (e) { setError(errMsg(e)); setStep('') }
  }

  return (
    <Modal title="Ajouter un coursier" eyebrow="Nouveau coursier" onClose={step ? undefined : onClose} width={640}>
      <span style={{ fontSize: 14, color: C.muted }}>DEM vérifie le dossier avant que le coursier reçoive des courses.</span>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))', gap: 12 }}>
        <Field label="Nom et prénom"><input value={name} onChange={e => setName(e.target.value)} style={inputStyle} autoComplete="off" /></Field>
        <Field label="Téléphone"><input type="tel" value={phone} onChange={e => setPhone(e.target.value)} style={inputStyle} /></Field>
      </div>
      <Label style={{ marginTop: 4 }}>Pièces</Label>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))', gap: 10 }}>
        {DOCS.map(d => <FilePick key={d.key} label={d.label} required={d.required} file={files[d.key]} onPick={f => setFiles(x => ({ ...x, [d.key]: f }))} />)}
      </div>
      <Field label="Date de fin de l’assurance"><input type="date" value={expiry} onChange={e => setExpiry(e.target.value)} style={inputStyle} /></Field>
      <ErrorBox>{error}</ErrorBox>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        <Btn variant="ghost" onClick={onClose} disabled={!!step}>Annuler</Btn>
        <Btn variant="plain" onClick={save} disabled={!!step}>{step || 'Ajouter le coursier'}</Btn>
      </div>
    </Modal>
  )
}

function DocsModal({ driver, onClose, onSaved }) {
  const docs = driver.documents ?? {}
  const todo = DOCS.filter(d => ['MISSING', 'REJECTED'].includes(docs[d.key]?.status))
  const list = todo.length ? todo : DOCS
  const [files, setFiles] = useState({})
  const [expiry, setExpiry] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save() {
    const picked = DOCS.filter(d => files[d.key])
    if (!picked.length) { setError('Choisissez au moins une pièce.'); return }
    if (files.assurance && !expiry) { setError('Indiquez la date de fin de la nouvelle assurance.'); return }
    setBusy(true); setError('')
    try {
      const fd = new FormData()
      picked.forEach(d => fd.append(d.key, files[d.key]))
      if (expiry) fd.append('insuranceExpiry', expiry)
      await fleetApi.patch(`/chefs-de-flotte/me/drivers/${driver.id}/documents`, fd, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 60000 })
      onSaved()
    } catch (e) { setError(errMsg(e)); setBusy(false) }
  }

  return (
    <Modal title={todo.length ? 'Compléter les pièces' : 'Remplacer une pièce'} eyebrow={driver.name} onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {list.map(d => (
          <FilePick key={d.key} label={d.label} required={d.required} file={files[d.key]} onPick={f => setFiles(x => ({ ...x, [d.key]: f }))}
            state={docs[d.key]?.status === 'REJECTED' ? `Refusé${docs[d.key]?.reason ? ` : ${docs[d.key].reason}` : ''}` : DOC_STATE[docs[d.key]?.status]?.label} />
        ))}
      </div>
      {files.assurance && <Field label="Date de fin de la nouvelle assurance"><input type="date" value={expiry} onChange={e => setExpiry(e.target.value)} style={inputStyle} /></Field>}
      <ErrorBox>{error}</ErrorBox>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
        <Btn variant="ghost" onClick={onClose} disabled={busy}>Annuler</Btn>
        <Btn variant="plain" onClick={save} disabled={busy}>{busy ? 'Envoi…' : 'Envoyer à DEM'}</Btn>
      </div>
    </Modal>
  )
}

function ReasonModal({ title, text, confirm, danger, onClose, onConfirm }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function go() {
    if (reason.trim().length < 3) { setError('Indiquez le motif (3 caractères au moins).'); return }
    setBusy(true); setError('')
    try { await onConfirm(reason.trim()) } catch (e) { setError(errMsg(e)); setBusy(false) }
  }
  return (
    <Modal title={title} onClose={onClose} width={480}>
      <span style={{ fontSize: 14, color: C.muted }}>{text}</span>
      <Field label="Motif"><textarea rows={3} value={reason} maxLength={300} onChange={e => setReason(e.target.value)} style={{ ...inputStyle, height: 'auto', padding: '10px 12px', resize: 'vertical' }} /></Field>
      <ErrorBox>{error}</ErrorBox>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
        <Btn variant="ghost" onClick={onClose} disabled={busy}>Annuler</Btn>
        <Btn variant={danger ? 'danger' : 'warn'} onClick={go} disabled={busy}>{busy ? '…' : confirm}</Btn>
      </div>
    </Modal>
  )
}

function DriverCard({ id, onChanged }) {
  const { data: d, error, loading, reload } = useLoad(() => fleetApi.get(`/chefs-de-flotte/me/drivers/${id}`).then(r => r.data), [id])
  const [modal, setModal] = useState(null)
  const [busy, setBusy] = useState('')
  const [actionError, setActionError] = useState('')
  useOnFleetAlert(useCallback(() => reload(true), [reload]))

  async function act(key, fn) {
    setBusy(key); setActionError('')
    try { await fn(); await reload(true); onChanged() } catch (e) { setActionError(errMsg(e)) } finally { setBusy('') }
  }
  const done = () => { setModal(null); reload(true); onChanged() }

  const box = { flex: '2 1 380px', minWidth: 0, boxShadow: '0 12px 32px rgba(3,4,94,.06)', gap: 20, position: 'sticky', top: 24 }
  if (loading && !d) return <Card as="aside" style={box}><Loading /></Card>
  if (!d) return <Card as="aside" style={box}><ErrorBox onRetry={reload}>{error}</ErrorBox></Card>

  const s = driverStatus(d)
  const week = d.statsByPeriod?.week ?? {}
  const debt = (d.money?.feeDebt ?? 0) + (d.money?.shopDebt ?? 0)
  const moto = d.moto
  const motoDays = moto?.insuranceDaysLeft
  const motoWarn = moto && (moto.papersState && moto.papersState !== 'OK' || (motoDays != null && motoDays <= 30))
  const motoText = !moto ? 'Sans moto : pas de courses' : motoDays != null && motoDays < 0 ? 'Assurance expirée'
    : motoDays != null && motoDays <= 30 ? `Assurance qui expire dans ${motoDays} jour${motoDays > 1 ? 's' : ''}`
    : moto.papersState === 'PENDING' ? 'Papiers en vérification' : moto.papersState === 'OK' ? 'Papiers en règle' : 'Papiers à compléter'
  const docs = d.documents ?? {}
  const canSuspend = d.chefDeFlotteStatus === 'ACTIVE' && d.isActive
  const canReactivate = d.chefDeFlotteStatus === 'ACTIVE' && !d.isActive && d.suspendedByMe

  return (
    <Card as="aside" aria-label="Fiche du coursier" style={box}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <Avatar name={d.name} url={d.avatar} size={60} tone="grad" />
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 20, fontWeight: 800 }}>{d.name ?? localPhone(d.phone)}</span>
          <span style={{ fontSize: 13, color: C.muted }}>{s.label} · {localPhone(d.phone)}</span>
        </div>
      </div>
      {d.phone && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
          <LinkBtn href={telHref(d.phone)} h={44} style={{ fontSize: 14 }}>Appeler</LinkBtn>
          <LinkBtn href={waHref(d.phone)} h={44} style={{ fontSize: 14 }}>WhatsApp</LinkBtn>
        </div>
      )}
      {d.chefDeFlotteStatus === 'ACTIVE' && !d.isActive && !d.suspendedByMe && (
        <div style={{ padding: 14, borderRadius: 14, background: TONES.red.soft, border: `1px solid ${TONES.red.line}`, fontSize: 13 }}>
          <strong>Suspendu par DEM</strong>{d.suspensionReason ? ` : ${d.suspensionReason}` : ''}
        </div>
      )}

      {d.pendingAvatar && (
        <div style={{ borderRadius: 16, background: C.bg, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Label style={{ color: C.primary }}>Nouvelle photo envoyée</Label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}><Avatar name={d.name} url={d.avatar} size={64} tone="grey" /><span style={{ fontSize: 12, color: C.muted }}>Actuelle</span></div>
            <Icon d={ICONS.arrow} size={20} color={C.muted} />
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
              <img src={d.pendingAvatar} alt="Nouvelle photo" style={{ width: 64, height: 64, borderRadius: 32, objectFit: 'cover', border: `3px solid ${C.turquoise}`, boxSizing: 'border-box' }} />
              <span style={{ fontSize: 12, fontWeight: 700 }}>Nouvelle</span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <Btn variant="plain" style={{ flex: 1 }} disabled={!!busy} onClick={() => act('approve', () => fleetApi.patch(`/chefs-de-flotte/me/drivers/${d.id}/avatar/approve`))}>{busy === 'approve' ? '…' : 'Valider'}</Btn>
            <Btn variant="danger" style={{ flex: 1 }} disabled={!!busy} onClick={() => act('reject', () => fleetApi.patch(`/chefs-de-flotte/me/drivers/${d.id}/avatar/reject`, {}))}>{busy === 'reject' ? '…' : 'Refuser'}</Btn>
          </div>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <Label>Argent · cette semaine</Label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
          {[[fcfa(week.earnings), 'gagné'], [week.courses ?? 0, 'courses'], [fcfa(debt), 'dette', debt ? TONES.red.fg : TONES.green.fg]].map(([v, l, color]) => (
            <div key={l} style={{ border: `1px solid ${C.line}`, borderRadius: 14, padding: 12, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontSize: 17, fontWeight: 800, color: color ?? C.navy }}>{v}</span>
              <span style={{ fontSize: 12, color: C.muted }}>{l}</span>
            </div>
          ))}
        </div>
        {isBlocked(d) && <span style={{ fontSize: 13, color: TONES.red.fg, fontWeight: 600 }}>Bloqué : plus de courses tant que la dette n’est pas réglée.</span>}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Label>Moto</Label>
          <Link to="/fleet/motos" style={{ fontSize: 13, fontWeight: 700, textDecoration: 'none' }}>{moto ? 'Changer de moto' : 'Confier une moto'}</Link>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, border: `1px solid ${motoWarn || !moto ? TONES.orange.line : C.line}`, background: motoWarn || !moto ? TONES.orange.soft : '#FFFFFF' }}>
          <span style={{ fontWeight: 700, fontSize: 14, flex: 1 }}>{moto?.plate ?? (moto ? 'Sans plaque' : '—')}</span>
          <span style={{ fontSize: 12, fontWeight: 700, color: motoWarn || !moto ? TONES.orange.fg : TONES.green.fg }}>{motoText}</span>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <Label>Pièces</Label>
          <button type="button" onClick={() => setModal('docs')} style={{ border: 'none', background: 'none', color: C.primary, fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>{d.docsComplete ? 'Remplacer' : 'Compléter'}</button>
        </div>
        {DOCS.map((doc, i) => {
          const st = DOC_STATE[docs[doc.key]?.status] ?? DOC_STATE.MISSING
          if (!doc.required && docs[doc.key]?.status === 'MISSING') return null
          return (
            <div key={doc.key} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 14, padding: '8px 0', borderTop: i ? `1px solid ${C.line2}` : 'none' }}>
              <span>{doc.label}</span>
              <span style={{ color: TONES[st.tone].fg, fontWeight: 700, textAlign: 'right' }}>{st.label}</span>
            </div>
          )
        })}
      </div>

      <ErrorBox>{actionError}</ErrorBox>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, paddingTop: 12, borderTop: `1px solid ${C.line2}` }}>
        {d.chefDeFlotteStatus === 'REJECTED' && <Btn variant="plain" style={{ flex: '1 1 140px' }} disabled={!!busy} onClick={() => act('resubmit', () => fleetApi.patch(`/chefs-de-flotte/me/drivers/${d.id}/resubmit`))}>Renvoyer le dossier</Btn>}
        {canSuspend && <Btn variant="warn" style={{ flex: '1 1 140px' }} onClick={() => setModal('suspend')}>Suspendre</Btn>}
        {canReactivate && <Btn variant="plain" style={{ flex: '1 1 140px' }} disabled={!!busy} onClick={() => act('activate', () => fleetApi.patch(`/chefs-de-flotte/me/drivers/${d.id}/activate`))}>Réactiver</Btn>}
        <Btn variant="danger" style={{ flex: '1 1 140px' }} onClick={() => setModal('remove')}>Retirer de ma flotte</Btn>
      </div>
      <span style={{ fontSize: 12, color: C.muted }}>Dans votre flotte depuis le {dateFr(d.createdAt)}</span>

      {modal === 'docs' && <DocsModal driver={d} onClose={() => setModal(null)} onSaved={done} />}
      {modal === 'suspend' && (
        <ReasonModal title={`Suspendre ${d.name ?? 'ce coursier'}`} text="Il ne recevra plus de courses jusqu’à ce que vous le réactiviez." confirm="Suspendre"
          onClose={() => setModal(null)} onConfirm={async (reason) => { await fleetApi.patch(`/chefs-de-flotte/me/drivers/${d.id}/suspend`, { reason }); done() }} />
      )}
      {modal === 'remove' && (
        <ReasonModal danger title={`Retirer ${d.name ?? 'ce coursier'} de ma flotte`} text="Il devient coursier indépendant : il garde son compte, ses courses et son argent. Impossible pendant une course." confirm="Retirer de ma flotte"
          onClose={() => setModal(null)} onConfirm={async (reason) => { await fleetApi.delete(`/chefs-de-flotte/me/drivers/${d.id}`, { data: { reason } }); setModal(null); onChanged(true) }} />
      )}
    </Card>
  )
}

const FILTERS = [
  ['all', 'Tous', () => true],
  ['available', 'Disponibles', d => d.onlineState === 'available' && !isBlocked(d)],
  ['busy', 'En course', d => d.onlineState === 'busy'],
  ['offline', 'Hors ligne', d => d.onlineState === 'offline' && !isBlocked(d) && d.isActive !== false],
  ['blocked', 'Bloqués par une dette', isBlocked],
  ['docs', 'Documents manquants', d => d.docsMissing?.length > 0],
  ['pending', 'En attente de DEM', d => d.chefDeFlotteStatus === 'PENDING'],
  ['suspended', 'Suspendus', d => d.chefDeFlotteStatus === 'ACTIVE' && d.isActive === false],
]

export default function FleetDrivers() {
  const [params, setParams] = useSearchParams()
  const { stats, refresh } = useFleetLive()
  const { data, error, loading, reload } = useLoad(() => fleetApi.get('/chefs-de-flotte/me/drivers').then(r => r.data), [])
  useOnFleetAlert(useCallback(() => reload(true), [reload]))
  const [filter, setFilter] = useState('all')
  const [q, setQ] = useState('')
  const drivers = useMemo(() => data ?? [], [data])
  const selected = params.get('d') ?? drivers[0]?.id ?? null
  const adding = params.get('add') === '1'

  useEffect(() => { if (data && params.get('d') && !drivers.some(d => d.id === params.get('d'))) setParams({}, { replace: true }) }, [data, drivers, params, setParams])

  const chips = FILTERS.map(([key, label, fn]) => ({ key, label, count: drivers.filter(fn).length }))
    .filter(c => c.key === 'all' || c.count > 0 || c.key === filter)
  const fn = FILTERS.find(f => f[0] === filter)?.[2] ?? (() => true)
  const needle = q.trim().toLowerCase()
  const shown = drivers.filter(fn).filter(d => !needle
    || (d.name ?? '').toLowerCase().includes(needle)
    || String(d.phone ?? '').replace(/\D/g, '').includes(needle.replace(/\D/g, '') || '§')
    || (d.moto?.plate ?? '').toLowerCase().replace(/\W/g, '').includes(needle.replace(/\W/g, '') || '§'))

  const select = (id) => setParams({ d: id })
  const changed = (removed) => { reload(true); refresh(); if (removed === true) setParams({}) }

  return (
    <>
      <PageHeader eyebrow={stats ? `${stats.fleetSize} coursier${stats.fleetSize > 1 ? 's' : ''} · ${stats.fleetMax} places` : 'Ma flotte'} title="Coursiers">
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, height: 48, padding: '0 14px', borderRadius: 14, background: '#FFFFFF', border: `1px solid ${C.line}`, minWidth: 260, boxSizing: 'border-box' }}>
          <Icon d={ICONS.search} size={18} color={C.muted} />
          <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Chercher un coursier</span>
          <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Nom, téléphone ou plaque" style={{ border: 'none', outline: 'none', fontSize: 14, color: C.navy, background: 'transparent', flex: 1, minWidth: 0 }} />
        </label>
        <Btn variant="primary" h={48} icon={ICONS.plus} onClick={() => setParams({ add: '1' })}>Ajouter un coursier</Btn>
      </PageHeader>

      {drivers.length > 0 && <FilterChips items={chips} value={filter} onChange={setFilter} />}
      {error && <ErrorBox onRetry={reload}>{error}</ErrorBox>}

      {loading && !data ? <Loading /> : drivers.length === 0 ? (
        <Card><Empty title="Pas encore de coursier" text="Ajoutez vos coursiers avec leurs pièces : DEM vérifie chaque dossier."><Btn variant="plain" icon={ICONS.plus} onClick={() => setParams({ add: '1' })}>Ajouter un coursier</Btn></Empty></Card>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24, alignItems: 'flex-start' }}>
          <Card aria-label="Liste des coursiers" style={{ flex: '3 1 560px', padding: 8, overflowX: 'auto', gap: 0 }}>
            {shown.length === 0 ? <Empty title="Aucun coursier" text="Aucun coursier ne correspond à ce filtre." /> : (
              <table className="fleet-t" style={{ minWidth: 600 }}>
                <thead><tr>
                  <th scope="col" style={{ width: '34%' }}>Coursier</th><th scope="col" style={{ width: '20%' }}>Statut</th>
                  <th scope="col" style={{ width: '18%' }}>Moto</th><th scope="col" style={{ width: '28%' }}>À regarder</th>
                </tr></thead>
                <tbody>
                  {shown.map(d => {
                    const s = driverStatus(d)
                    const l = lookAt(d)
                    const on = d.id === selected
                    return (
                      <tr key={d.id} className={`fleet-click${on ? ' fleet-sel' : ''}`} onClick={() => select(d.id)}>
                        <th scope="row" style={{ textAlign: 'left' }}>
                          <button type="button" onClick={(e) => { e.stopPropagation(); select(d.id) }} aria-current={on ? 'true' : undefined} style={{ display: 'flex', alignItems: 'center', gap: 12, border: 'none', background: 'none', padding: 0, cursor: 'pointer', color: C.navy, textAlign: 'left' }}>
                            <Avatar name={d.name} url={d.avatar} size={36} tone={d.chefDeFlotteStatus === 'PENDING' ? 'orange' : d.onlineState === 'offline' ? 'grey' : 'blue'} />
                            <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                              <span style={{ fontWeight: 700, fontSize: 14 }}>{d.name ?? localPhone(d.phone)}</span>
                              <span style={{ fontSize: 12, fontWeight: 500, color: C.muted }}>{localPhone(d.phone)}</span>
                            </span>
                          </button>
                        </th>
                        <td><Pill tone={s.tone}>{s.label}</Pill></td>
                        <td style={{ color: d.moto ? C.navy : C.muted }}>{d.moto?.plate ?? 'Sans moto'}</td>
                        <td style={{ color: l.color, fontWeight: 600 }}>{l.text}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </Card>
          {selected && <DriverCard key={selected} id={selected} onChanged={changed} />}
        </div>
      )}

      {adding && <AddDriverModal onClose={() => setParams({})} onSaved={() => { setParams({}); reload(true); refresh() }} />}
    </>
  )
}
