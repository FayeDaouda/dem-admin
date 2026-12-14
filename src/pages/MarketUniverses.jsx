import { useState, useEffect, useCallback, useMemo } from 'react'
import { Plus, X, Pencil } from 'lucide-react'
import api from '../lib/api'
import { glass, glassInput, pageWrap, pageScroll } from '../lib/glassStyles'
import { useResponsive } from '../lib/useResponsive'

// Admin › DEM Market › Univers (Super seul, maquette validée 13/12).
// Les univers sont les onglets de dem.sn/market : nom, icône, secteurs
// rattachés, ordre, visible ou caché. « Autres » reste toujours en dernier.

// Mêmes dessins que le site (dem-landing src/market/ui.jsx)
const ICON_PATHS = {
  food: 'M4 3v8a3 3 0 0 0 6 0V3M7 3v18M17 3c-2 0-3 2-3 5s1 4 3 4v9',
  grocery: 'M5 8h14l-1 12H6L5 8zM9 8V6a3 3 0 0 1 6 0v2',
  fashion: 'M8 3l4 3 4-3 4 4-3 3v11H7V10L4 7z',
  beauty: 'M12 3c3 4 5 7 5 10a5 5 0 0 1-10 0c0-3 2-6 5-10z',
  tech: 'M7 2h10v20H7zM11 18h2',
  home: 'M3 11l9-8 9 8v10H3zM9 21v-6h6v6',
  cake: 'M4 21h16v-8H4zM4 16c3 2 5-2 8 0s5-2 8 0M12 9V6',
  drink: 'M6 3h12l-2 18H8zM6 8h12',
  gift: 'M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8c-2-4-6-4-6-1s6 1 6 1 6 2 6-1-4-3-6 1',
  star: 'M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.4 6.5 20.3l1-6.2L3 9.7l6.2-.9z',
}
const KEY_ICON = { restauration: 'food', commerce: 'grocery', artisanat: 'fashion', services: 'star', autre: 'gift' }
const SECTOR_LABEL = { restauration: 'Restauration', commerce: 'Commerce', services: 'Services', artisanat: 'Artisanat', autre: 'Autre' }
const iconOf = u => (ICON_PATHS[u.icon] ? u.icon : KEY_ICON[u.key] ?? 'star')

const GRADIENT = 'linear-gradient(135deg,#00B4D8,#0077B6)'
const lab = { fontSize: 10, color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '.5px', textTransform: 'uppercase' }
const hint = { fontSize: 11, color: 'var(--text-muted)' }
const fieldLabel = { fontSize: 11.5, fontWeight: 700, color: 'var(--text)', margin: '0 0 5px', display: 'block' }
const input = { ...glassInput, background: 'rgba(255,255,255,.7)', fontSize: 13, fontFamily: 'inherit' }
const btn = { padding: '9px 16px', borderRadius: 'var(--radius-sm)', fontSize: 13, fontWeight: 700, border: 'none', display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }
const iconBtn = { width: 28, height: 28, borderRadius: 7, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,.7)', border: '1px solid rgba(0,119,182,.12)', color: '#0077b6', cursor: 'pointer', padding: 0 }

const slug = label => label.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24)
// Ce que le serveur enregistre (sans les compteurs)
const toSave = list => list.map(({ key, label, icon, sectors, hidden }) => ({ key, label, icon: icon ?? null, sectors, hidden }))

function Icon({ name, size = 18, stroke = '#fff' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICON_PATHS[name]} />
    </svg>
  )
}

function Switch({ on, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} style={{ width: 36, height: 20, borderRadius: 99, position: 'relative', flex: 'none', border: 'none', padding: 0, cursor: 'pointer', background: on ? '#00b4d8' : '#d5dee8', transition: 'background .2s' }}>
      <i style={{ position: 'absolute', top: 3, left: on ? 19 : 3, width: 14, height: 14, borderRadius: 99, background: '#fff', transition: 'left .2s' }} />
    </button>
  )
}

export default function MarketUniverses({ header }) {
  const { isMobile } = useResponsive()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null) // { key, isNew, n }
  const [drag, setDrag] = useState(null)

  const load = useCallback(async () => {
    try {
      const r = await api.get('/admin/market/universes')
      setData(r.data)
      setError('')
    } catch (e) {
      setError(e?.response?.data?.message ?? 'Impossible de charger les univers.')
    } finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])

  const universes = useMemo(() => data?.universes ?? [], [data])
  const other = data?.other ?? 'autre'

  async function saveList(list) {
    setError('')
    try {
      await api.put('/admin/market/universes', { universes: toSave(list) })
      await load()
      return true
    } catch (e) {
      setError(e?.response?.data?.message ?? 'Enregistrement impossible.')
      return false
    }
  }

  function onDrop(target) {
    if (drag == null || drag === target) return setDrag(null)
    const list = [...universes]
    const [moved] = list.splice(drag, 1)
    list.splice(target, 0, moved)
    setDrag(null)
    // Affichage tout de suite, puis enregistrement
    setData(d => ({ ...d, universes: list }))
    saveList(list)
  }

  const visible = universes.filter(u => !u.hidden && u.shops > 0)
  const hiddenNames = universes.filter(u => u.hidden).map(u => `« ${u.label} »`)
  const editingUniverse = editing && !editing.isNew ? universes.find(u => u.key === editing.key) : null

  return (
    <div style={pageWrap}>
      {header(null)}
      <div style={pageScroll}>
        <div style={{ display: 'flex', gap: 20, alignItems: 'flex-start', flexWrap: isMobile ? 'wrap' : 'nowrap' }}>
          <section style={{ flex: 1, minWidth: 0, width: isMobile ? '100%' : undefined }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 12, background: 'rgba(255,255,255,.55)', marginBottom: 14, fontSize: 12.5 }}>
              <span style={{ display: 'inline-flex', padding: '3px 9px', borderRadius: 99, fontSize: 11, fontWeight: 700, background: '#e0f2fe', color: '#0369a1' }}>Super</span>
              Seul le Super modifie les univers. Glisser ⋮⋮ pour changer l’ordre des onglets du Market.
            </div>
            {error && <div style={{ ...glass, padding: '12px 16px', color: 'var(--danger)', fontSize: 13, marginBottom: 14 }}>{error}</div>}

            <div style={{ ...glass, overflow: 'hidden', marginBottom: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px', borderBottom: '1px solid rgba(0,119,182,.10)' }}>
                <span style={lab}>{universes.length} univers · ordre du Market</span>
                <button type="button" onClick={() => setEditing({ isNew: true, n: Date.now() })} style={{ ...btn, background: 'var(--primary)', color: '#fff', padding: '7px 13px' }}>
                  <Plus size={14} /> Nouvel univers
                </button>
              </div>
              {loading && <div style={{ padding: 16, ...hint }}>Chargement…</div>}
              {universes.map((u, i) => {
                const isOther = u.key === other
                const selected = editing?.key === u.key
                const sectors = u.sectors.length ? u.sectors.map(s => SECTOR_LABEL[s] ?? s).join(', ') : '— (à la main)'
                return (
                  <div
                    key={u.key}
                    draggable={!isOther}
                    onDragStart={() => setDrag(i)}
                    onDragOver={e => { if (!isOther) e.preventDefault() }}
                    onDrop={() => onDrop(i)}
                    onDragEnd={() => setDrag(null)}
                    style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderBottom: i < universes.length - 1 ? '1px solid rgba(0,119,182,.08)' : 'none', background: selected ? 'rgba(0,180,216,.07)' : drag === i ? 'rgba(0,180,216,.04)' : undefined, opacity: drag === i ? 0.6 : 1 }}
                  >
                    <span style={{ color: '#9fb3c6', fontSize: 14, letterSpacing: -2, cursor: isOther ? 'default' : 'grab', opacity: isOther ? 0.3 : 1 }} aria-hidden="true">⋮⋮</span>
                    <span style={{ width: 38, height: 38, borderRadius: 12, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', background: u.hidden ? '#cbd5e1' : GRADIENT }}><Icon name={iconOf(u)} /></span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 700 }}>
                        {u.label}
                        {isOther && <span style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--text-muted)' }}> · toujours en dernier</span>}
                        {u.hidden && <span style={{ marginLeft: 6, display: 'inline-flex', padding: '3px 9px', borderRadius: 99, fontSize: 11, fontWeight: 700, background: '#fef3c7', color: '#b45309' }}>Caché</span>}
                      </div>
                      <div style={hint}>{u.shops} boutique{u.shops > 1 ? 's' : ''} · {u.products} produit{u.products > 1 ? 's' : ''} · {u.sectors.length > 1 ? 'secteurs' : 'secteur'} : {sectors}</div>
                    </div>
                    {isOther ? (
                      <>
                        <span style={hint}>Ne peut pas être supprimé</span>
                        <button type="button" title="Modifier" aria-label={`Modifier ${u.label}`} onClick={() => setEditing({ key: u.key, n: Date.now() })} style={iconBtn}><Pencil size={13} /></button>
                      </>
                    ) : (
                      <>
                        <Switch on={!u.hidden} label={`${u.label} visible sur le Market`} onChange={on => saveList(universes.map(x => (x.key === u.key ? { ...x, hidden: !on } : x)))} />
                        <button type="button" title="Modifier" aria-label={`Modifier ${u.label}`} onClick={() => setEditing({ key: u.key, n: Date.now() })} style={iconBtn}><Pencil size={13} /></button>
                      </>
                    )}
                  </div>
                )
              })}
            </div>

            <div style={{ ...glass, padding: '14px 16px' }}>
              <div style={{ ...lab, marginBottom: 10 }}>Aperçu sur dem.sn/market</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontFamily: 'Montserrat, Inter, sans-serif' }}>
                {[{ key: '', label: 'Tout' }, ...visible].map((u, i) => (
                  <span key={u.key || 'all'} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 11px', borderRadius: 99, fontSize: 12, fontWeight: i === 0 ? 700 : 600, border: `1px solid ${i === 0 ? '#00b4d8' : 'rgba(0,119,182,.18)'}`, background: i === 0 ? '#00b4d8' : 'rgba(255,255,255,.7)', color: i === 0 ? '#fff' : 'var(--text)' }}>{u.label}</span>
                ))}
              </div>
              <div style={{ ...hint, marginTop: 8 }}>
                Un univers caché, ou sans boutique, n’apparaît pas.
                {hiddenNames.length > 0 && ` ${hiddenNames.join(', ')} ${hiddenNames.length > 1 ? 'sont cachés' : 'est caché'} : ${hiddenNames.length > 1 ? 'leurs' : 'ses'} boutiques restent visibles dans « Tout ».`}
              </div>
            </div>
          </section>

          {editing && (editing.isNew || editingUniverse) && (
            <UniverseForm
              key={editing.n}
              initial={editing.isNew ? { key: '', label: '', icon: 'star', sectors: [], hidden: false } : editingUniverse}
              isNew={!!editing.isNew}
              isOther={editingUniverse?.key === other}
              universes={universes}
              shops={data?.shops ?? []}
              sectors={data?.sectors ?? Object.keys(SECTOR_LABEL)}
              icons={data?.icons ?? Object.keys(ICON_PATHS)}
              isMobile={isMobile}
              onClose={() => setEditing(null)}
              onSave={async item => {
                const list = editing.isNew
                  ? [...universes.filter(u => u.key !== other), item, ...universes.filter(u => u.key === other)]
                  : universes.map(u => (u.key === item.key ? { ...u, ...item } : u))
                if (await saveList(list)) setEditing(null)
              }}
              onDelete={async () => { if (await saveList(universes.filter(u => u.key !== editing.key))) setEditing(null) }}
              onShopUniverse={async (shopId, key) => {
                setError('')
                try {
                  await api.patch(`/admin/market/shops/${shopId}/universe`, { universe: key || null })
                  await load()
                } catch (e) { setError(e?.response?.data?.message ?? 'Changement impossible.') }
              }}
            />
          )}
        </div>
      </div>
    </div>
  )
}

function UniverseForm({ initial, isNew, isOther, universes, shops, sectors, icons, isMobile, onClose, onSave, onDelete, onShopUniverse }) {
  const [f, setF] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const set = patch => setF(prev => ({ ...prev, ...patch }))

  const mine = shops.filter(s => s.universe === initial.key)
  const others = shops.filter(s => s.universe !== initial.key)
  const shown = showAll ? mine : mine.slice(0, 3)
  const labelOf = key => universes.find(u => u.key === key)?.label ?? key

  function toggleSector(s) {
    set({ sectors: f.sectors.includes(s) ? f.sectors.filter(x => x !== s) : [...f.sectors, s] })
  }

  async function save() {
    setFormError('')
    const label = f.label.trim()
    if (label.length < 2) return setFormError('Indiquez le nom de l’univers.')
    let key = initial.key
    if (isNew) {
      const base = slug(label) || 'univers'
      key = base.length >= 2 ? base : `${base}-u`
      let n = 2
      while (universes.some(u => u.key === key)) key = `${base}-${n++}`
    }
    setSaving(true)
    await onSave({ key, label, icon: f.icon, sectors: f.sectors, hidden: f.hidden })
    setSaving(false)
  }

  return (
    <aside style={{ ...glass, width: isMobile ? '100%' : 400, flex: 'none', padding: '20px 22px', background: 'rgba(255,255,255,.82)', display: 'flex', flexDirection: 'column', gap: 14, boxSizing: 'border-box' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <b style={{ fontSize: 16 }}>{isNew ? 'Nouvel univers' : 'Modifier l’univers'}</b>
        <button type="button" onClick={onClose} aria-label="Fermer" style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', padding: 0 }}><X size={18} /></button>
      </div>

      <label style={{ display: 'block' }}>
        <span style={fieldLabel}>Nom affiché</span>
        <input style={input} value={f.label} maxLength={30} onChange={e => set({ label: e.target.value })} />
      </label>

      <div>
        <span style={fieldLabel}>Icône</span>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 40px)', gap: 8 }}>
          {icons.filter(k => ICON_PATHS[k]).map(k => {
            const on = iconOf(f) === k
            return (
              <button key={k} type="button" aria-pressed={on} aria-label={`Icône ${k}`} onClick={() => set({ icon: k })} style={{ width: 40, height: 40, borderRadius: 11, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0, background: on ? GRADIENT : 'rgba(255,255,255,.8)', border: on ? 'none' : '1px solid rgba(0,119,182,.15)' }}>
                <Icon name={k} stroke={on ? '#fff' : '#0077b6'} />
              </button>
            )
          })}
        </div>
      </div>

      <div>
        <span style={fieldLabel}>Secteurs rattachés</span>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {sectors.map(s => {
            const on = f.sectors.includes(s)
            return (
              <button key={s} type="button" aria-pressed={on} onClick={() => toggleSector(s)} style={{ display: 'inline-flex', alignItems: 'center', padding: '6px 11px', borderRadius: 99, fontSize: 12, fontWeight: on ? 700 : 600, cursor: 'pointer', fontFamily: 'inherit', border: `1px solid ${on ? '#00b4d8' : 'rgba(0,119,182,.18)'}`, background: on ? '#00b4d8' : 'rgba(255,255,255,.7)', color: on ? '#fff' : 'var(--text)' }}>
                {SECTOR_LABEL[s] ?? s}
              </button>
            )
          })}
        </div>
        <div style={{ ...hint, marginTop: 4 }}>Une boutique de ces secteurs entre ici toute seule. Aucun secteur coché : seulement les boutiques placées à la main.</div>
      </div>

      <div>
        <span style={fieldLabel}>Boutiques de l’univers · {mine.length}</span>
        {isNew ? (
          <div style={hint}>Enregistrez d’abord l’univers pour y placer des boutiques.</div>
        ) : (
          <>
            <select style={{ ...input, marginBottom: 4 }} value="" onChange={e => e.target.value && onShopUniverse(e.target.value, initial.key)}>
              <option value="">Ajouter une boutique à cet univers…</option>
              {others.map(s => <option key={s.id} value={s.id}>{`${s.name}${s.area ? ` — ${s.area}` : ''} (${labelOf(s.universe)})`}</option>)}
            </select>
            {shown.map(s => (
              <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid rgba(0,119,182,.08)' }}>
                <span style={{ width: 30, height: 30, borderRadius: 99, background: '#CAF0F8', color: '#0077b6', fontWeight: 800, fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>{s.name.charAt(0).toUpperCase()}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700 }}>{s.name}</div>
                  <div style={hint}>
                    {[s.area, s.sector ? `secteur ${SECTOR_LABEL[s.sector] ?? s.sector}` : null].filter(Boolean).join(' · ')}
                    {s.manual && <> · <b style={{ color: '#0077b6' }}>placée à la main</b></>}
                  </div>
                </div>
                <select aria-label={`Univers de ${s.name}`} style={{ ...input, width: 128, padding: '6px 10px', fontSize: 12 }} value={s.manual ? s.universe : ''} onChange={e => onShopUniverse(s.id, e.target.value)}>
                  <option value="">{s.manual ? 'Selon son secteur' : labelOf(s.universe)}</option>
                  {universes.map(u => <option key={u.key} value={u.key}>{u.label}</option>)}
                </select>
              </div>
            ))}
            {mine.length > 3 && (
              <button type="button" onClick={() => setShowAll(v => !v)} style={{ ...hint, marginTop: 6, background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: '#0077b6', fontWeight: 700 }}>
                {showAll ? 'Voir moins' : `Voir les ${mine.length - 3} autres`}
              </button>
            )}
            {!mine.length && <div style={hint}>Aucune boutique pour l’instant.</div>}
          </>
        )}
      </div>

      {!isOther && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 12px', borderRadius: 10, background: 'rgba(255,255,255,.7)' }}>
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 700 }}>Visible sur le Market</div>
            <div style={hint}>Caché : l’onglet disparaît, les boutiques restent dans « Tout ».</div>
          </div>
          <Switch on={!f.hidden} label="Visible sur le Market" onChange={on => set({ hidden: !on })} />
        </div>
      )}

      {formError && <div style={{ color: 'var(--danger)', fontSize: 12.5, fontWeight: 600 }}>{formError}</div>}
      {confirmDelete ? (
        <div style={{ padding: '10px 12px', borderRadius: 10, background: '#FFF4E5', border: '1px solid #F3DDBD', fontSize: 12.5 }}>
          <b>Supprimer « {initial.label} » ?</b> Ses boutiques passent dans « Autres ».
          <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', marginTop: 8 }}>
            <button type="button" onClick={() => setConfirmDelete(false)} style={{ ...btn, padding: '6px 12px', background: 'rgba(255,255,255,.8)', color: 'var(--text-muted)' }}>Retour</button>
            <button type="button" onClick={onDelete} style={{ ...btn, padding: '6px 12px', background: 'var(--danger)', color: '#fff' }}>Supprimer</button>
          </div>
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between', alignItems: 'center' }}>
            {!isNew && !isOther
              ? <button type="button" onClick={() => setConfirmDelete(true)} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontSize: 12.5, fontWeight: 700, color: '#ef4444' }}>Supprimer l’univers</button>
              : <span />}
            <span style={{ display: 'flex', gap: 8 }}>
              <button type="button" onClick={onClose} disabled={saving} style={{ ...btn, background: 'rgba(255,255,255,.7)', color: 'var(--text-muted)' }}>Annuler</button>
              <button type="button" onClick={save} disabled={saving} style={{ ...btn, background: 'var(--primary)', color: '#fff', opacity: saving ? 0.7 : 1 }}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
            </span>
          </div>
          {!isNew && !isOther && <div style={{ ...hint, marginTop: -6 }}>Supprimer : ses boutiques passent dans « Autres ».</div>}
        </>
      )}
    </aside>
  )
}
