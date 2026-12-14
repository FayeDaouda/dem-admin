import { useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'

// Bloc repliable (page Tarifs et zones) : une poignée sur le bord haut du
// bloc le replie ; replié, seule sa ligne de titre reste visible et un clic
// dessus le déplie. L'état est gardé dans le navigateur, par bloc (`id`).

const KEY = 'fold:'
const CLOSED_HEIGHT = 62

function readClosed(id) {
  try { return localStorage.getItem(KEY + id) === '1' } catch { return false }
}

export default function Fold({ id, title, children }) {
  const [closed, setClosed] = useState(() => readClosed(id))

  function toggle() {
    setClosed(c => {
      try { localStorage.setItem(KEY + id, c ? '0' : '1') } catch { /* navigation privée */ }
      return !c
    })
  }

  const handle = (
    <button type="button" onClick={toggle} aria-expanded={!closed} title={closed ? `Déplier : ${title}` : `Replier : ${title}`} aria-label={closed ? `Déplier : ${title}` : `Replier : ${title}`}
      style={{ position: 'absolute', top: -11, right: 22, zIndex: 3, width: 26, height: 22, borderRadius: 999, border: '1px solid rgba(0,119,182,.25)', background: '#fff', color: '#0077b6', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 2px 6px rgba(0,119,182,.15)', padding: 0 }}>
      {closed ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
    </button>
  )

  if (!closed) {
    return <div style={{ position: 'relative' }}>{handle}{children}</div>
  }
  return (
    <div style={{ position: 'relative', marginBottom: 18 }}>
      {handle}
      <div style={{ maxHeight: CLOSED_HEIGHT, overflow: 'hidden', borderRadius: 16, position: 'relative' }} aria-hidden="true">
        <div style={{ pointerEvents: 'none' }} inert>{children}</div>
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 22, background: 'linear-gradient(rgba(244,251,254,0), rgba(244,251,254,.95))' }} />
      </div>
      <button type="button" onClick={toggle} aria-label={`Déplier : ${title}`} style={{ position: 'absolute', inset: 0, background: 'transparent', border: 0, cursor: 'pointer', borderRadius: 16 }} />
    </div>
  )
}
