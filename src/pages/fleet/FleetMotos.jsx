// Motos de la flotte (maquette « Motos ») : papiers de chaque moto, coursier
// qui la conduit, attribution. Un coursier de flotte sans moto ne reçoit pas
// de courses ; DEM vérifie les papiers de chaque moto.
import { useCallback, useState } from 'react'
import fleetApi from '../../lib/fleetApi'
import {
  C, TONES, ICONS, Icon, IconTile, Pill, Card, Label, PageHeader, Btn, Loading, ErrorBox, Empty, Modal, Field,
  inputStyle, ChoiceRow, dateFr, errMsg, useLoad, useOnFleetAlert, driverStatus,
} from './fleetUi'

const PIECES = [
  { key: 'photo',          label: 'Photo de la moto (plaque visible)' },
  { key: 'carteGrise',     label: 'Carte grise recto' },
  { key: 'carteGriseBack', label: 'Carte grise verso' },
  { key: 'assurance',      label: 'Attestation assurance' },
]

function stateOf(m) {
  const days = m.insuranceDaysLeft
  if (m.papersState === 'EXPIRED' || (days != null && days < 0)) return { label: 'Assurance expirée', tone: 'red', grad: 'red' }
  if (m.papersState === 'REJECTED') return { label: 'Papiers refusés', tone: 'red', grad: 'red' }
  if (m.papersState === 'MISSING') return { label: 'Papiers manquants', tone: 'orange', grad: 'orange' }
  if (days != null && days <= 30) return { label: 'Finit bientôt', tone: 'orange', grad: 'orange' }
  if (m.papersState === 'PENDING') return { label: 'En vérification', tone: 'blue', grad: 'blue' }
  if (!m.driver) return { label: 'Libre', tone: 'grey', grad: null }
  return { label: 'En ordre', tone: 'green', grad: 'blue' }
}

const PIECE_TEXT = { VALID: ['Validée', 'green'], PENDING: ['En vérification', 'blue'], REJECTED: ['Refusée', 'red'], MISSING: ['Manquante', 'orange'], EXPIRED: ['Expirée', 'red'] }

function cgText(m) {
  const a = m.papers?.carteGrise?.status, b = m.papers?.carteGriseBack?.status
  const worst = ['MISSING', 'REJECTED', 'PENDING', 'VALID'].find(s => s === a || s === b) ?? 'MISSING'
  if (worst === 'PENDING' && m.usableDuringReview) return ['En vérification — utilisable', 'blue']
  return PIECE_TEXT[worst]
}
function assuranceText(m) {
  const days = m.insuranceDaysLeft
  const st = m.papers?.assurance?.status
  if (st === 'MISSING' || !m.insuranceExpiry) return PIECE_TEXT.MISSING
  if (st === 'REJECTED') return PIECE_TEXT.REJECTED
  if (days != null && days < 0) return ['Expirée', 'red']
  if (days != null && days <= 30) return [`expire dans ${days} jour${days > 1 ? 's' : ''}`, 'orange']
  return [`jusqu’au ${dateFr(m.insuranceExpiry)}`, 'navy']
}

async function uploadFile(file) {
  const fd = new FormData()
  fd.append('file', file)
  const { data } = await fleetApi.post('/chefs-de-flotte/me/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 60000 })
  return data.url
}

function MotoFormModal({ moto, focus, onClose, onSaved }) {
  const editing = !!moto
  const [plate, setPlate] = useState(moto?.plate ?? '')
  const [brand, setBrand] = useState(moto?.brand ?? '')
  const [model, setModel] = useState(moto?.model ?? '')
  const [files, setFiles] = useState({})
  const [expiry, setExpiry] = useState('')
  const [step, setStep] = useState('')
  const [error, setError] = useState('')
  const pieces = focus === 'assurance' ? PIECES.filter(p => p.key === 'assurance') : PIECES

  async function save() {
    if (!editing && !plate.trim()) { setError('Indiquez la plaque de la moto.'); return }
    if (!editing && PIECES.some(p => !files[p.key])) { setError('Ajoutez la photo de la moto, la carte grise (recto et verso) et l’assurance.'); return }
    if (files.assurance && !expiry) { setError('Indiquez la date de fin de l’assurance.'); return }
    if (editing && !Object.keys(files).length && !plate.trim() && !brand && !model) { setError('Rien à envoyer.'); return }
    setError('')
    try {
      const body = {}
      const picked = PIECES.filter(p => files[p.key])
      for (let i = 0; i < picked.length; i++) {
        setStep(`Envoi des papiers (${i + 1}/${picked.length})…`)
        body[picked[i].key] = await uploadFile(files[picked[i].key])
      }
      if (expiry) body.insuranceExpiry = expiry
      if (plate.trim() && (!editing || !moto.plate)) body.plate = plate.trim()
      if (brand.trim()) body.brand = brand.trim()
      if (model.trim()) body.model = model.trim()
      setStep('Enregistrement…')
      if (editing) await fleetApi.patch(`/chefs-de-flotte/me/motos/${moto.id}`, body)
      else await fleetApi.post('/chefs-de-flotte/me/motos', body)
      onSaved()
    } catch (e) { setError(errMsg(e)); setStep('') }
  }

  return (
    <Modal title={editing ? (focus === 'assurance' ? 'Nouvelle assurance' : 'Papiers de la moto') : 'Ajouter une moto'} eyebrow={editing ? (moto.plate ?? 'Moto sans plaque') : 'Nouvelle moto'} onClose={step ? undefined : onClose} width={600}>
      <span style={{ fontSize: 14, color: C.muted }}>DEM vérifie les papiers. {editing ? 'Seules les pièces envoyées sont remplacées.' : ''}</span>
      {focus !== 'assurance' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(160px, 100%), 1fr))', gap: 12 }}>
          <Field label="Plaque"><input value={plate} onChange={e => setPlate(e.target.value.toUpperCase())} disabled={editing && !!moto.plate} placeholder="DK-0000-AA" style={inputStyle} /></Field>
          <Field label="Marque (facultatif)"><input value={brand} onChange={e => setBrand(e.target.value)} style={inputStyle} /></Field>
          <Field label="Modèle (facultatif)"><input value={model} onChange={e => setModel(e.target.value)} style={inputStyle} /></Field>
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {pieces.map(p => {
          const f = files[p.key]
          const st = moto?.papers?.[p.key]?.status
          return (
            <label key={p.key} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 52, padding: '0 12px', borderRadius: 14, cursor: 'pointer', border: f ? `2px solid ${C.turquoise}` : '1px dashed #B7DCEA', background: f ? C.soft2 : '#FFFFFF', fontSize: 13 }}>
              <input type="file" accept="image/*,application/pdf" onChange={e => setFiles(x => ({ ...x, [p.key]: e.target.files?.[0] ?? undefined }))} style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} />
              <Icon d={f ? ICONS.docOk : ICONS.camera} size={18} color={f ? C.primary : C.muted} />
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontWeight: 700 }}>{p.label}</span>
                <span style={{ fontSize: 12, color: C.muted }}>{f ? f.name : st ? `Actuelle : ${(PIECE_TEXT[st] ?? ['—'])[0].toLowerCase()}${moto.papers[p.key]?.reason ? ` (${moto.papers[p.key].reason})` : ''}` : 'Choisir un fichier'}</span>
              </span>
            </label>
          )
        })}
      </div>
      {(files.assurance || !editing) && <Field label="Date de fin de l’assurance"><input type="date" value={expiry} onChange={e => setExpiry(e.target.value)} style={inputStyle} /></Field>}
      <ErrorBox>{error}</ErrorBox>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
        <Btn variant="ghost" onClick={onClose} disabled={!!step}>Annuler</Btn>
        <Btn variant="plain" onClick={save} disabled={!!step}>{step || (editing ? 'Envoyer à DEM' : 'Ajouter la moto')}</Btn>
      </div>
    </Modal>
  )
}

function AssignModal({ moto, motos, onClose, onSaved }) {
  const { data: drivers, error: loadError, loading } = useLoad(() => fleetApi.get('/chefs-de-flotte/me/drivers').then(r => r.data), [])
  const [pick, setPick] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const motoOf = new Map(motos.filter(m => m.driver).map(m => [m.driver.id, m.plate ?? 'moto sans plaque']))
  const list = (drivers ?? []).filter(d => d.chefDeFlotteStatus !== 'REJECTED' && d.id !== moto.driver?.id)
    .sort((a, b) => (motoOf.has(a.id) ? 1 : 0) - (motoOf.has(b.id) ? 1 : 0))

  async function run(fn) {
    setBusy(true); setError('')
    try { await fn(); onSaved() } catch (e) { setError(errMsg(e)); setBusy(false) }
  }

  return (
    <Modal title={`Confier ${moto.plate ?? 'la moto'}`} eyebrow={moto.driver ? `Aujourd’hui : ${moto.driver.name ?? 'un coursier'}` : 'Moto libre'} onClose={onClose} width={560}>
      <span style={{ fontSize: 14, color: C.muted }}>Choisissez le coursier qui roulera avec cette moto. Impossible pendant une course.</span>
      {loading ? <Loading /> : loadError ? <ErrorBox>{loadError}</ErrorBox> : list.length === 0 ? <Empty title="Aucun autre coursier" text="Ajoutez un coursier pour lui confier cette moto." /> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {list.map(d => (
            <ChoiceRow key={d.id} name="assign" checked={pick === d.id} onChange={() => setPick(d.id)}
              right={<span style={{ fontSize: 12, fontWeight: 600, color: C.muted }}>{motoOf.has(d.id) ? `roule avec ${motoOf.get(d.id)}` : driverStatus(d).label === 'En attente de DEM' ? 'en attente de DEM · sans moto' : 'sans moto'}</span>}>
              {d.name ?? d.phone}
            </ChoiceRow>
          ))}
        </div>
      )}
      <ErrorBox>{error}</ErrorBox>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        {moto.driver && <Btn variant="danger" disabled={busy} onClick={() => run(() => fleetApi.post(`/chefs-de-flotte/me/motos/${moto.id}/unassign`))} style={{ marginRight: 'auto' }}>Reprendre la moto</Btn>}
        <Btn variant="ghost" onClick={onClose} disabled={busy}>Annuler</Btn>
        <Btn variant="plain" disabled={busy || !pick} onClick={() => run(() => fleetApi.post(`/chefs-de-flotte/me/motos/${moto.id}/assign`, { driverId: pick }))}>{busy ? '…' : 'Confier la moto'}</Btn>
      </div>
    </Modal>
  )
}

function MotoCard({ m, onAssign, onPapers }) {
  const s = stateOf(m)
  const cg = cgText(m)
  const as = assuranceText(m)
  const ph = PIECE_TEXT[m.papers?.photo?.status] ?? PIECE_TEXT.MISSING
  const insuranceIssue = (m.insuranceDaysLeft != null && m.insuranceDaysLeft <= 30) || m.papers?.assurance?.status === 'EXPIRED'
  const color = (t) => (t === 'navy' ? C.navy : TONES[t]?.fg)
  return (
    <Card as="article" style={{ padding: 20, border: !m.driver && s.tone === 'grey' ? '2px dashed #B7DCEA' : `1px solid ${s.tone === 'orange' || s.tone === 'red' ? TONES[s.tone].line : C.line}` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        {s.grad ? <IconTile d={ICONS.moto} grad={s.grad} size={48} radius={14} iconSize={26} />
          : <span style={{ width: 48, height: 48, borderRadius: 14, background: C.chip, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon d={ICONS.moto} size={26} color={C.primary} width={1.8} /></span>}
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: '.02em' }}>{m.plate ?? 'Sans plaque'}</span>
          <span style={{ fontSize: 13, color: C.muted }}>{m.driver?.name ?? 'Sans coursier'}{m.usage === 'IN_COURSE' ? ' · en course' : ''}</span>
        </div>
        <Pill tone={s.tone}>{s.label}</Pill>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
        {[['Carte grise', cg], ['Assurance', as], ['Photo plaque', ph]].map(([l, [t, tone]]) => (
          <div key={l} style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <span style={{ color: C.muted }}>{l}</span>
            <span style={{ fontWeight: 700, color: color(tone), textAlign: 'right' }}>{t}</span>
          </div>
        ))}
      </div>
      {!m.driver ? (
        <Btn variant="plain" onClick={onAssign}>Confier à un coursier</Btn>
      ) : (
        <div style={{ display: 'flex', gap: 10 }}>
          {insuranceIssue
            ? <><Btn variant="warnFill" style={{ flex: 1 }} onClick={() => onPapers('assurance')}>Nouvelle assurance</Btn><Btn variant="ghost" style={{ flex: 1 }} onClick={onAssign}>Changer de coursier</Btn></>
            : <><Btn style={{ flex: 1 }} onClick={onAssign}>Changer de coursier</Btn><Btn variant="ghost" style={{ flex: 1 }} onClick={() => onPapers()}>Papiers</Btn></>}
        </div>
      )}
    </Card>
  )
}

export default function FleetMotos() {
  const { data, error, loading, reload } = useLoad(() => fleetApi.get('/chefs-de-flotte/me/motos').then(r => r.data), [])
  useOnFleetAlert(useCallback(() => reload(true), [reload]))
  const [modal, setModal] = useState(null) // { kind: add|papers|assign, moto, focus }
  const motos = data?.motos ?? []
  const withDriver = motos.filter(m => m.driver).length
  const done = () => { setModal(null); reload(true) }

  return (
    <>
      <PageHeader eyebrow={data ? `${motos.length} moto${motos.length > 1 ? 's' : ''} · ${withDriver} avec coursier` : 'Ma flotte'} title="Motos">
        <Btn variant="primary" h={48} icon={ICONS.plus} onClick={() => setModal({ kind: 'add' })}>Ajouter une moto</Btn>
      </PageHeader>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 18px', borderRadius: 16, background: C.soft, border: '1px solid #CDEBF4', fontSize: 14 }}>
        <Icon d={ICONS.info} size={20} color={C.primary} />
        <span>Un coursier de votre flotte sans moto ne reçoit pas de courses. DEM vérifie les papiers de chaque moto.</span>
      </div>
      {error && <ErrorBox onRetry={reload}>{error}</ErrorBox>}
      {loading && !data ? <Loading /> : motos.length === 0 ? (
        <Card><Empty title="Pas encore de moto" text="Ajoutez vos motos avec leurs papiers, puis confiez chacune à un coursier."><Btn variant="plain" icon={ICONS.plus} onClick={() => setModal({ kind: 'add' })}>Ajouter une moto</Btn></Empty></Card>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))', gap: 20 }}>
          {motos.map(m => (
            <MotoCard key={m.id} m={m} onAssign={() => setModal({ kind: 'assign', moto: m })} onPapers={(focus) => setModal({ kind: 'papers', moto: m, focus })} />
          ))}
        </div>
      )}
      {data && <Label style={{ color: C.muted, fontWeight: 600, letterSpacing: 0, textTransform: 'none', fontSize: 13 }}>{data.summary?.inCourse ?? 0} en course · {data.summary?.free ?? 0} prêtes · {data.summary?.stopped ?? 0} à l’arrêt</Label>}

      {modal?.kind === 'add' && <MotoFormModal onClose={() => setModal(null)} onSaved={done} />}
      {modal?.kind === 'papers' && <MotoFormModal moto={modal.moto} focus={modal.focus} onClose={() => setModal(null)} onSaved={done} />}
      {modal?.kind === 'assign' && <AssignModal moto={modal.moto} motos={motos} onClose={() => setModal(null)} onSaved={done} />}
    </>
  )
}
