// Présentation des alertes de la flotte (GET /chefs-de-flotte/me/incidents),
// partagée par l'accueil (« À traiter ») et la page Alertes : titre, détail,
// couleur, icône et action, comme l'app (chef_alertes_kit.dart).
import { ICONS } from './fleetUi'

const DOC_LABELS = {
  avatar: 'photo de profil', licenseFront: 'permis recto', licenseBack: 'permis verso',
  carteGrise: 'carte grise recto', carteGriseBack: 'carte grise verso', assurance: 'assurance',
  vehiclePhoto: 'photo de la moto', casquePhoto: 'photo du casque', idCardFront: 'CNI recto', idCardBack: 'CNI verso',
}
export const docLabel = (k) => DOC_LABELS[k] ?? k

/**
 * { title, detail, tone: blue|orange|red|grey, grad, d, action: { label, to?, phone? } }
 */
export function alertView(a) {
  const who = a.driverName ?? 'Un coursier'
  const drv = a.driverId ? `/fleet/drivers?d=${a.driverId}` : '/fleet/drivers'
  switch (a.type) {
    case 'SOS':
      return { title: `SOS · ${who}`, detail: 'Demande de l’aide', tone: 'red', grad: 'red', d: ICONS.bell, action: { label: 'Appeler', phone: a.driverPhone } }
    case 'INSURANCE_EXPIRING': {
      const expired = (a.daysLeft ?? 0) < 0
      return {
        title: expired ? 'Assurance expirée' : 'Assurance qui expire',
        detail: `${who} · ${expired ? 'plus de courses tant qu’elle n’est pas renouvelée' : `dans ${a.daysLeft} jour${a.daysLeft > 1 ? 's' : ''}`}`,
        tone: expired ? 'red' : 'orange', grad: expired ? 'red' : 'orange', d: ICONS.shield, action: { label: 'Voir', to: drv },
      }
    }
    case 'MOTO_PAPERS':
      return { title: 'Papiers de la moto', detail: a.label, tone: a.severity === 'critical' ? 'red' : 'orange', grad: a.severity === 'critical' ? 'red' : 'orange', d: ICONS.moto, action: { label: 'Voir la moto', to: '/fleet/motos' } }
    case 'FEE_DEBT':
    case 'SHOP_DEBT':
      return { title: 'Bloqué par une dette', detail: `${who} · ${String(a.label ?? '').replace(/^Bloqué : /, '')}`, tone: 'red', grad: 'red', d: ICONS.ban, action: { label: 'Voir', to: drv } }
    case 'DOC_REJECTED':
      return { title: 'Pièce refusée par DEM', detail: `${who} · ${docLabel(a.field)}${a.reason ? ` : ${a.reason}` : ''}`, tone: 'orange', grad: 'orange', d: ICONS.docOk, action: { label: 'Compléter', to: drv } }
    case 'DRIVER_INACTIVE':
      return { title: 'Coursier inactif', detail: `${who} · pas connecté depuis plus de 3 jours`, tone: 'grey', grad: 'blue', d: ICONS.clock, action: a.driverPhone ? { label: 'Appeler', phone: a.driverPhone } : { label: 'Voir', to: drv } }
    case 'DRIVER_MISSING':
    case 'MISSING':
      return { title: 'Coursier introuvable', detail: `${who} · ${a.label ?? 'ne donne plus sa position'}`, tone: 'orange', grad: 'orange', d: ICONS.clock, action: a.driverPhone ? { label: 'Appeler', phone: a.driverPhone } : { label: 'Voir', to: drv } }
    default:
      return { title: a.label ?? 'Incident', detail: who, tone: 'blue', grad: 'blue', d: ICONS.chat, action: { label: 'Voir', to: drv }, incident: true }
  }
}

const RANK = { critical: 0, high: 1, medium: 2, low: 3 }
export const bySeverity = (a, b) => (RANK[a.severity] ?? 4) - (RANK[b.severity] ?? 4) || new Date(b.openedAt) - new Date(a.openedAt)
