import { useMemo, useState } from 'react'
import AddressField from '../../components/AddressField'
import DeliveryZoneTab from '../DeliveryZoneTab'
import ZonesMap from './ZonesMap'
import Fold from '../../components/Fold'
import { C, card, h2, input, btnPrimary, btnSecondary, btnSoft, pill, ZONE_COLORS, ZONE_DARK, useDakarVille, same } from './shared'
import { findZone, nearestOutside, misplacedQuartiers, norm, round5 } from './geo'

// ── Zones et quartiers (maquette lot 40, écran 2) ────────────────────────────
// Les 13 zones dessinées sur la carte : le point GPS d'une adresse donne sa
// zone, hors du tracé la course est refusée. Contrôle des quartiers (listés
// mais tombés ailleurs, connus de la carte mais absents de la liste), cartes
// des zones avec leurs quartiers, lieux hors zone. L'ancien cercle « Zone de
// livraison » (anciennes tarifications) est replié en bas.

const MISSING_SHOWN = 9

export default function ZonesTab({ canEdit }) {
  const dv = useDakarVille()
  const { draft, saved, setDraft } = dv
  const [editZoneId, setEditZoneId] = useState(null)
  const [tested, setTested] = useState(null)
  const [testAddr, setTestAddr] = useState(null)
  const [fly, setFly] = useState(null)
  const [showAllMissing, setShowAllMissing] = useState(false)
  const [chip, setChip] = useState(null) // { zone, idx } quartier ouvert
  const [adding, setAdding] = useState(null) // zone id (ou 'out') en cours d'ajout
  const [newName, setNewName] = useState('')
  const [newPlace, setNewPlace] = useState(null)

  const misplaced = useMemo(() => (draft ? misplacedQuartiers(draft) : []), [draft])
  const misplacedIdx = useMemo(() => new Set(misplaced.map(m => m.idx)), [misplaced])
  const missing = useMemo(() => {
    if (!draft || !dv.data) return []
    const known = new Set([...draft.quartiers, ...draft.outside].map(q => norm(q.name)))
    return (dv.data.check?.missing ?? [])
      .filter(m => !known.has(norm(m.name)))
      .map(m => ({ ...m, foundZone: findZone(draft.zones, m.lat, m.lng)?.id ?? null }))
      .filter(m => m.foundZone)
  }, [draft, dv.data])

  if (dv.loading) return <p style={{ color: C.muted }}>Chargement…</p>
  if (!draft) return <p style={{ color: C.danger }}>{dv.error}</p>

  const zoneName = id => draft.zones.find(z => z.id === id)?.name ?? ''
  const geoDirty = !same(saved.zones, draft.zones) || !same(saved.quartiers, draft.quartiers) || !same(saved.outside, draft.outside)
  const okCount = draft.quartiers.length - misplaced.length

  function test(place) {
    setTestAddr(place)
    if (!place) { setTested(null); return }
    const z = findZone(draft.zones, place.lat, place.lng)
    const short = String(place.address ?? '').split(',')[0]
    setTested({ lat: place.lat, lng: place.lng, label: z ? `${short} → Z${z.id}` : `${short} → hors zone${nearestOutside(draft.outside, place.lat, place.lng) ? ` (${nearestOutside(draft.outside, place.lat, place.lng)})` : ''}` })
    setFly({ lat: place.lat, lng: place.lng })
  }

  const setQuartiers = fn => setDraft(d => ({ ...d, quartiers: fn(d.quartiers.map(q => ({ ...q }))) }))
  const setOutside = fn => setDraft(d => ({ ...d, outside: fn(d.outside.map(q => ({ ...q }))) }))

  function addPlace() {
    const name = newName.trim()
    if (!name || !newPlace) return
    const pt = { name, lat: round5(newPlace.lat), lng: round5(newPlace.lng) }
    if (adding === 'out') setOutside(list => [...list, pt])
    else setQuartiers(list => [...list, { ...pt, zone: adding }])
    setAdding(null); setNewName(''); setNewPlace(null)
  }

  const addForm = (target) => adding === target && (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, borderRadius: 10, background: '#f5fbfd', padding: 10 }}>
      <input value={newName} onChange={e => setNewName(e.target.value)} placeholder={target === 'out' ? 'Nom du lieu (ex. Malika)' : 'Nom du quartier'} maxLength={60} style={{ ...input, fontSize: 13, fontWeight: 600 }} />
      <AddressField value={newPlace} onChange={setNewPlace} placeholder="Position : chercher l’adresse" />
      {newPlace && target !== 'out' && findZone(draft.zones, newPlace.lat, newPlace.lng)?.id !== target && (
        <span style={{ fontSize: 12, color: C.amber }}>Ce point tombe {findZone(draft.zones, newPlace.lat, newPlace.lng) ? `dans la zone ${findZone(draft.zones, newPlace.lat, newPlace.lng).id}` : 'hors zone'} : il sera signalé à vérifier.</span>
      )}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button onClick={() => { setAdding(null); setNewName(''); setNewPlace(null) }} style={{ ...btnSecondary, minHeight: 34, padding: '6px 12px' }}>Annuler</button>
        <button onClick={addPlace} disabled={!newName.trim() || !newPlace} style={{ ...btnPrimary, minHeight: 34, padding: '6px 12px', opacity: newName.trim() && newPlace ? 1 : 0.55 }}>Ajouter</button>
      </div>
    </div>
  )

  const chipStyle = (q, i) => ({
    fontSize: 12, fontWeight: 600, padding: '5px 9px', borderRadius: 999, cursor: 'pointer', font: 'inherit',
    background: misplacedIdx.has(i) ? 'rgba(245,158,11,.14)' : '#eef8fb',
    border: q.approx ? '1px dashed rgba(0,119,182,.55)' : '1px solid rgba(0,180,216,.25)', color: C.text,
  })

  return (
    <div>
      <Fold id="zones-carte" title="Carte des zones">
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start', marginBottom: 18 }}>
        <section aria-labelledby="t-carte" style={{ ...card, flex: '3 1 640px', minWidth: 0, marginBottom: 0, padding: '16px 18px', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2 id="t-carte" style={h2}>Carte des zones</h2>
            <div style={{ width: 340, maxWidth: '100%', position: 'relative', zIndex: 1100 }}>
              <AddressField value={testAddr} onChange={test} placeholder="Tester une adresse (ex. Pharmacie Liberté 6)" />
            </div>
          </div>
          <ZonesMap zones={draft.zones} quartiers={draft.quartiers} editZoneId={editZoneId} misplacedIdx={misplacedIdx}
            onZonesChange={zones => setDraft(d => ({ ...d, zones }))} onSelectZone={id => canEdit && setEditZoneId(id)}
            tested={tested} flyTarget={fly} />
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 12, color: C.muted }}>
            <span><b style={{ color: C.navy }}>Points bleus</b> : quartiers listés</span>
            <span><b style={{ color: C.amber }}>Orange</b> : tracé en modification, quartier à vérifier</span>
            <span><b style={{ color: '#4a5568' }}>Sans couleur</b> : hors zone, course refusée</span>
          </div>
        </section>

        <aside style={{ flex: '2 1 400px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <section style={{ borderRadius: 16, padding: '16px 18px', background: `linear-gradient(135deg, ${C.navy}, ${C.blue})`, color: '#fff', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.08em', color: C.light }}>COMMENT L’APP TROUVE LA ZONE</span>
            <span style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.5 }}>Toute adresse trouvée (boutique, rue, pharmacie, position GPS, point posé sur la carte) donne un point. La zone qui contient ce point donne le prix. Hors du contour : course refusée.</span>
            <span style={{ fontSize: 12, color: C.lighter }}>Le client ne choisit jamais de zone. Un changement de tracé ne touche que les nouvelles courses.</span>
          </section>

          {canEdit && (
            <section aria-labelledby="t-edit" style={{ ...card, marginBottom: 0, padding: '16px 18px', gap: 10, border: editZoneId ? '2px solid rgba(245,158,11,.55)' : card.border }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {editZoneId && <span style={{ width: 28, height: 28, borderRadius: 9, background: ZONE_COLORS[editZoneId - 1], color: ZONE_DARK[editZoneId - 1] ? '#fff' : C.navy, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 13 }}>{editZoneId}</span>}
                <h2 id="t-edit" style={{ ...h2, fontSize: 15, flex: 1 }}>{editZoneId ? `${zoneName(editZoneId)} · tracé en modification` : 'Modifier un tracé'}</h2>
                <select value={editZoneId ?? ''} onChange={e => setEditZoneId(e.target.value ? Number(e.target.value) : null)} aria-label="Zone à modifier" style={{ ...input, fontSize: 13, padding: '6px 8px' }}>
                  <option value="">Choisir…</option>
                  {draft.zones.map(z => <option key={z.id} value={z.id}>{z.id} · {z.name}</option>)}
                </select>
              </div>
              <span style={{ fontSize: 12.5, lineHeight: 1.5, color: C.muted }}>Glissez un point pour déplacer la frontière. Clic sur un petit point d’un trait : ajoute un point. Clic droit sur un point : le retire. La zone voisine suit la même frontière.</span>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                <button onClick={() => { dv.cancel(); setEditZoneId(null) }} disabled={!geoDirty} style={btnSecondary}>Annuler</button>
                <button onClick={async () => { if (await dv.save()) setEditZoneId(null) }} disabled={!geoDirty || dv.saving} style={{ ...btnPrimary, opacity: geoDirty ? 1 : 0.55 }}>{dv.saving ? 'Enregistrement…' : 'Enregistrer le tracé'}</button>
              </div>
              {dv.error && <span role="alert" style={{ fontSize: 12.5, color: C.danger }}>{dv.error}</span>}
              {dv.notice && <span role="status" style={{ fontSize: 12.5, color: C.green }}>{dv.notice}</span>}
            </section>
          )}

          <section aria-labelledby="t-ctrl" style={{ ...card, marginBottom: 0, padding: '16px 18px', gap: 8 }}>
            <h2 id="t-ctrl" style={{ ...h2, fontSize: 15 }}>Contrôle des quartiers</h2>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ ...pill('ok'), fontSize: 12, padding: '5px 10px' }}>{okCount} dans leur zone</span>
              <span style={{ ...pill(misplaced.length ? 'warn' : 'ok'), fontSize: 12, padding: '5px 10px' }}>{misplaced.length} à vérifier</span>
              <span style={{ ...pill('info'), fontSize: 12, padding: '5px 10px' }}>{missing.length} manquants</span>
              {draft.quartiers.some(q => q.approx) && <span style={{ ...pill('info'), fontSize: 12, padding: '5px 10px' }}>{draft.quartiers.filter(q => q.approx).length} positions approchées</span>}
            </div>
            {misplaced.map(m => (
              <div key={`${m.name}-${m.idx}`} style={{ borderRadius: 10, background: 'rgba(245,158,11,.10)', padding: '10px 12px', fontSize: 13, lineHeight: 1.45, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span><b>{m.name}</b> est listé en zone {m.zone} · {zoneName(m.zone)}, mais son point tombe {m.foundZone ? `dans ${m.foundZone} · ${zoneName(m.foundZone)}` : 'hors zone'}.</span>
                {canEdit && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {m.foundZone && <button onClick={() => setQuartiers(list => { list[m.idx].zone = m.foundZone; return list })} style={btnSecondary}>Passer en zone {m.foundZone}</button>}
                    <button onClick={() => { setEditZoneId(m.zone); setFly({ lat: m.lat, lng: m.lng }) }} style={btnSecondary}>Agrandir la zone {m.zone}</button>
                  </div>
                )}
              </div>
            ))}
            {missing.length > 0 && <span style={{ fontSize: 12, fontWeight: 700, color: C.muted, marginTop: 4 }}>Quartiers connus de la carte, absents de la liste</span>}
            <div>
              {(showAllMissing ? missing : missing.slice(0, MISSING_SHOWN)).map(m => (
                <div key={m.name} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', borderTop: '1px solid #eef4f8', fontSize: 13 }}>
                  <button onClick={() => setFly({ lat: m.lat, lng: m.lng })} style={{ flex: 1, textAlign: 'left', font: 'inherit', fontWeight: 600, background: 'none', border: 0, padding: 0, cursor: 'pointer', color: C.text }}>{m.name}</button>
                  <span style={{ fontSize: 12, color: C.muted }}>le point tombe dans</span>
                  <span style={{ fontSize: 12, fontWeight: 700, color: C.navy, background: '#eef8fb', borderRadius: 8, padding: '4px 8px' }}>{m.foundZone} · {zoneName(m.foundZone)}</span>
                  {canEdit && <button onClick={() => setQuartiers(list => [...list, { name: m.name, zone: m.foundZone, lat: m.lat, lng: m.lng }])} style={{ ...btnSoft, minHeight: 30, padding: '5px 9px', fontSize: 12 }}>Ajouter</button>}
                </div>
              ))}
              {missing.length > MISSING_SHOWN && (
                <button onClick={() => setShowAllMissing(v => !v)} style={{ font: 'inherit', fontSize: 12.5, fontWeight: 700, color: C.blue, background: 'none', border: 0, padding: '8px 0', cursor: 'pointer' }}>
                  {showAllMissing ? 'Réduire' : `Voir les ${missing.length - MISSING_SHOWN} autres`}
                </button>
              )}
            </div>
            {geoDirty && <span style={{ fontSize: 12, color: C.amber }}>Changements pas encore enregistrés : « Enregistrer le tracé ».</span>}
          </section>
        </aside>
      </div>
      </Fold>

      <Fold id="zones-quartiers" title="Quartiers par zone">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 12, marginBottom: 18 }}>
        {draft.zones.map((z, zi) => {
          const list = draft.quartiers.map((q, i) => ({ q, i })).filter(({ q }) => q.zone === z.id)
          return (
            <article key={z.id} style={{ background: 'rgba(255,255,255,.8)', border: '1px solid rgba(0,119,182,.14)', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 10, boxShadow: '0 6px 18px -14px rgba(0,119,182,.5)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ width: 28, height: 28, borderRadius: 9, background: ZONE_COLORS[zi], color: ZONE_DARK[zi] ? '#fff' : C.navy, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 13 }}>{z.id}</span>
                <span style={{ fontSize: 14.5, fontWeight: 800, color: C.navy, flex: 1 }}>{z.name}</span>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: C.muted }}>{list.length} quartier{list.length > 1 ? 's' : ''}</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {list.map(({ q, i }) => (
                  <button key={i} onClick={() => { setChip(chip?.idx === i ? null : { idx: i }); setFly({ lat: q.lat, lng: q.lng }) }} title={q.approx ? 'Position approchée, à vérifier sur la carte' : undefined} style={chipStyle(q, i)}>
                    {q.name}{q.approx ? ' ≈' : ''}
                  </button>
                ))}
                {canEdit && <button onClick={() => { setAdding(z.id); setNewName(''); setNewPlace(null) }} aria-label="Ajouter un quartier" style={{ font: 'inherit', fontSize: 12, fontWeight: 700, padding: '5px 10px', borderRadius: 999, background: '#fff', border: '1px dashed rgba(0,119,182,.45)', color: C.blue, cursor: 'pointer' }}>+ Quartier</button>}
              </div>
              {chip && draft.quartiers[chip.idx]?.zone === z.id && canEdit && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', borderRadius: 10, background: '#f5fbfd', padding: 8, fontSize: 12.5 }}>
                  <b style={{ flex: '1 1 100%' }}>{draft.quartiers[chip.idx].name}</b>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>Déplacer vers
                    <select value={z.id} onChange={e => { const to = Number(e.target.value); setQuartiers(l => { l[chip.idx].zone = to; return l }); setChip(null) }} style={{ ...input, fontSize: 12.5, padding: '4px 6px' }}>
                      {draft.zones.map(o => <option key={o.id} value={o.id}>{o.id} · {o.name}</option>)}
                    </select>
                  </label>
                  <button onClick={() => { setQuartiers(l => l.filter((_, k) => k !== chip.idx)); setChip(null) }} style={{ font: 'inherit', fontSize: 12.5, fontWeight: 700, color: C.danger, background: 'none', border: 0, cursor: 'pointer' }}>Retirer</button>
                </div>
              )}
              {addForm(z.id)}
            </article>
          )
        })}
        <article style={{ background: '#fff5f4', border: '1px solid #f6c9c4', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ width: 28, height: 28, borderRadius: 9, background: C.danger, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 13 }}>✕</span>
            <span style={{ fontSize: 14.5, fontWeight: 800, color: '#7a1a12', flex: 1 }}>Hors zone · course refusée</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {draft.outside.map((o, i) => (
              <span key={`${o.name}-${i}`} style={{ fontSize: 12, fontWeight: 600, padding: '5px 9px', borderRadius: 999, background: '#fff', border: '1px solid #f6c9c4', color: '#7a1a12', display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                {o.name}
                {canEdit && <button onClick={() => setOutside(l => l.filter((_, k) => k !== i))} aria-label={`Retirer ${o.name}`} style={{ border: 0, background: 'none', color: '#7a1a12', cursor: 'pointer', padding: 0, font: 'inherit' }}>×</button>}
              </span>
            ))}
            {canEdit && <button onClick={() => { setAdding('out'); setNewName(''); setNewPlace(null) }} style={{ font: 'inherit', fontSize: 12, fontWeight: 700, padding: '5px 10px', borderRadius: 999, background: '#fff', border: '1px dashed #e79a91', color: '#7a1a12', cursor: 'pointer' }}>+ Lieu</button>}
          </div>
          {addForm('out')}
          <span style={{ fontSize: 11.5, color: '#7a1a12' }}>Et toute adresse en dehors des 13 zones. Ces noms servent au message (« … est à Guédiawaye ») et aux demandes par commune.</span>
        </article>
      </div>
      </Fold>

      <details style={{ background: 'rgba(255,255,255,.55)', border: '1px solid rgba(0,119,182,.14)', borderRadius: 14, padding: '14px 18px' }}>
        <summary style={{ cursor: 'pointer', fontSize: 14, fontWeight: 800, color: C.text }}>Ancienne zone de livraison (cercle) · <span style={{ color: '#64748b', fontWeight: 700 }}>utilisée seulement par les anciennes tarifications</span></summary>
        <div style={{ marginTop: 14 }}><DeliveryZoneTab canEdit={canEdit} /></div>
      </details>
    </div>
  )
}
