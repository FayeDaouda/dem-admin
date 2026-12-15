// Passes des coursiers payés par le chef (maquette « Passes des coursiers »).
import { useEffect, useState } from 'react'
import fleetApi from '../../lib/fleetApi'
import {
  C, TONES, ICONS, Icon, Pill, Card, Label, PageHeader, Btn, Loading, ErrorBox, Empty, ChoiceRow, StatTile,
  fcfa, dateFr, errMsg, useLoad,
} from './fleetUi'

const STATUS = { ACTIVE: ['En route', 'green'], ENDING: ['Finit bientôt', 'orange'], NONE: ['Sans passe', 'grey'] }

function detailOf(d) {
  if (d.status === 'NONE') return d.validated ? (d.endedAt ? `Fini le ${dateFr(d.endedAt, true)}` : 'Pas encore de passe') : 'Dossier en vérification'
  const h = Math.max(0, Math.round((new Date(d.until) - Date.now()) / 3600000))
  if (d.status === 'ENDING') return h < 1 ? 'Finit dans moins d’1 h' : `Finit dans ${h} h`
  return `Jusqu’au ${dateFr(d.until, true)}`
}

export default function FleetPasses() {
  const { data, error, loading, reload } = useLoad(() => fleetApi.get('/chefs-de-flotte/me/passes').then(r => r.data), [])
  const [picked, setPicked] = useState(null) // Set d'ids
  const [plan, setPlan] = useState(null)
  const [method, setMethod] = useState('WAVE')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null) // { tone, text }
  const [payError, setPayError] = useState('')
  const [polling, setPolling] = useState(0)

  useEffect(() => {
    if (!data) return
    if (picked === null) setPicked(new Set(data.drivers.filter(d => d.status !== 'ACTIVE' && d.validated).map(d => d.id)))
    if (!plan) setPlan((data.plans.find(p => p.featured) ?? data.plans[0])?.code ?? null)
  }, [data, picked, plan])

  // Paiement Wave / Orange Money : le passe s'active à la confirmation sur le téléphone du chef
  useEffect(() => {
    if (!polling) return undefined
    const t = setInterval(() => reload(true), 5000)
    const stop = setTimeout(() => setPolling(0), 120000)
    return () => { clearInterval(t); clearTimeout(stop) }
  }, [polling, reload])

  const header = <PageHeader eyebrow="Payé d’avance par vous · vos coursiers ne paient rien" title="Passes de ma flotte" />
  if (loading && !data) return <>{header}<Loading /></>
  if (!data) {
    const notActive = /validé par DEM/.test(error ?? '')
    return <>{header}{notActive ? <Card><Empty title="Pas encore disponible" text="Les passes s’ouvrent quand DEM a validé votre compte chef de flotte." /></Card> : <ErrorBox onRetry={reload}>{error}</ErrorBox>}</>
  }

  const drivers = data.drivers ?? []
  const sel = picked ?? new Set()
  const p = data.plans.find(x => x.code === plan)
  const n = sel.size
  const total = (p?.price ?? 0) * n
  const toggle = (id) => setPicked(s => { const x = new Set(s); if (x.has(id)) x.delete(id); else x.add(id); return x })
  const pickWhere = (fn) => setPicked(new Set(drivers.filter(fn).map(d => d.id)))
  const walletOk = (data.walletBalance ?? 0) >= total && total > 0

  async function buy() {
    if (!n || !p) return
    setBusy(true); setPayError(''); setMsg(null)
    try {
      const { data: r } = await fleetApi.post('/chefs-de-flotte/me/passes/buy', { driverIds: [...sel], plan: p.code, method })
      if (method === 'WALLET') {
        setMsg({ tone: 'green', text: `Passe activé pour ${n} coursier${n > 1 ? 's' : ''}.` })
        reload(true)
      } else {
        setMsg({ tone: 'blue', text: `Validez le paiement de ${fcfa(r?.amount ?? total)} sur votre téléphone (${method === 'WAVE' ? 'Wave' : 'Orange Money'}). Le passe s’active dès la confirmation.` })
        setPolling(Date.now())
      }
      setPicked(new Set())
    } catch (e) { setPayError(errMsg(e)) } finally { setBusy(false) }
  }

  if (data.demFleet) {
    return (
      <>
        {header}
        <Card><Empty title="Flotte DEM : rien à payer" text="Vos coursiers reçoivent leurs courses sans passe." /></Card>
      </>
    )
  }

  return (
    <>
      {header}
      {!data.required && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 18px', borderRadius: 16, background: C.soft, border: '1px solid #CDEBF4', fontSize: 14 }}>
          <Icon d={ICONS.info} size={20} color={C.primary} />
          <span>Pour le moment, vos coursiers reçoivent des courses sans passe.</span>
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(180px, 100%), 1fr))', gap: 16 }}>
        <StatTile value={data.counts?.active ?? 0} label="en route" color={TONES.green.fg} />
        <StatTile value={data.counts?.ending ?? 0} label="finit bientôt" color={TONES.orange.fg} border={TONES.orange.line} />
        <StatTile value={data.counts?.none ?? 0} label="sans passe" />
      </div>
      {msg && (
        <div role="status" style={{ padding: '14px 18px', borderRadius: 16, background: TONES[msg.tone].bg, color: TONES[msg.tone].fg, fontSize: 14, fontWeight: 600 }}>{msg.text}</div>
      )}

      {drivers.length === 0 ? <Card><Empty title="Pas encore de coursier" text="Ajoutez vos coursiers : vous activerez leur passe ici." /></Card> : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24, alignItems: 'flex-start' }}>
          <Card aria-label="Choisir les coursiers" style={{ flex: '3 1 480px', padding: 20, gap: 14 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <Label style={{ marginRight: 8 }}>Vos coursiers</Label>
              <Btn h={36} style={{ borderRadius: 999, background: C.soft2 }} onClick={() => pickWhere(d => d.status !== 'ACTIVE' && d.validated)}>Sans passe et bientôt finis</Btn>
              <Btn h={36} variant="ghost" style={{ borderRadius: 999, color: C.navy, fontWeight: 600 }} onClick={() => pickWhere(d => d.validated)}>Toute la flotte</Btn>
              <Btn h={36} variant="ghost" style={{ borderRadius: 999, color: C.navy, fontWeight: 600 }} onClick={() => setPicked(new Set())}>Aucun</Btn>
            </div>
            {drivers.map(d => {
              const [label, tone] = STATUS[d.status] ?? STATUS.NONE
              return (
                <ChoiceRow key={d.id} type="checkbox" checked={sel.has(d.id)} onChange={() => toggle(d.id)} minHeight={60} right={<Pill tone={tone}>{label}</Pill>}>
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <span style={{ fontWeight: 700, fontSize: 14 }}>{d.firstName ?? 'Coursier'}</span>
                    <span style={{ fontSize: 12, fontWeight: 500, color: C.muted }}>{detailOf(d)}</span>
                  </span>
                </ChoiceRow>
              )
            })}
          </Card>

          <Card as="aside" aria-label="Payer les passes" style={{ flex: '2 1 340px', gap: 18, boxShadow: '0 12px 32px rgba(3,4,94,.06)' }}>
            <Label>Formule</Label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {data.plans.map(x => (
                <ChoiceRow key={x.code} name="plan" checked={plan === x.code} onChange={() => setPlan(x.code)} minHeight={56}>
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <span style={{ fontWeight: 700, fontSize: 14 }}>Passe {x.label} · {fcfa(x.price)}</span>
                    <span style={{ fontSize: 12, fontWeight: 500, color: C.muted }}>{x.days === 1 ? '24 h dès l’activation · par coursier' : `${fcfa(x.perDay)} par jour · par coursier${x.savings ? ` · ${fcfa(x.savings)} d’économie` : ''}`}</span>
                  </span>
                </ChoiceRow>
              ))}
            </div>
            <Label>Paiement</Label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(140px, 100%), 1fr))', gap: 10 }}>
              <ChoiceRow name="pay" checked={method === 'WAVE'} onChange={() => setMethod('WAVE')}>Wave</ChoiceRow>
              <ChoiceRow name="pay" checked={method === 'ORANGE_MONEY'} onChange={() => setMethod('ORANGE_MONEY')}>Orange Money</ChoiceRow>
              {(data.walletBalance ?? 0) > 0 && (
                <ChoiceRow name="pay" checked={method === 'WALLET'} onChange={() => setMethod('WALLET')} disabled={!walletOk}>
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>Mon portefeuille<span style={{ fontSize: 12, fontWeight: 500, color: C.muted }}>{fcfa(data.walletBalance)}</span></span>
                </ChoiceRow>
              )}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: 14, borderTop: `1px solid ${C.line2}` }}>
              <span style={{ fontSize: 14, color: C.muted }}>{n} × {fcfa(p?.price)}</span>
              <span style={{ fontSize: 24, fontWeight: 800 }}>{fcfa(total)}</span>
            </div>
            <ErrorBox>{payError}</ErrorBox>
            <Btn variant="primary" h={52} style={{ fontSize: 15 }} disabled={busy || !n || !p || (method === 'WALLET' && !walletOk)} onClick={buy}>
              {busy ? 'Envoi…' : n ? `Activer le passe de ${n} coursier${n > 1 ? 's' : ''}` : 'Choisissez des coursiers'}
            </Btn>
            <span style={{ fontSize: 12, color: C.muted, textAlign: 'center' }}>Les coursiers DEM n’ont rien à payer.</span>
          </Card>
        </div>
      )}
    </>
  )
}
