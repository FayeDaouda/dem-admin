// ============================================================
//  Droits d'AFFICHAGE de l'admin — quels rôles voient quel écran.
//
//  Cette table ne donne aucun droit : le serveur (dem-backend,
//  src/modules/admin/admin.routes.js) reste seul juge et refuse toute
//  route non autorisée. Elle évite seulement de montrer un écran ou un
//  bouton qui renverrait un refus, ou une donnée qu'un rôle ne voit pas
//  aujourd'hui. Elle est recopiée des droits du serveur : toute
//  modification d'un côté se reporte de l'autre.
//
//  Le Super Admin (ou un ancien compte sans rôle) voit tout, comme côté
//  serveur (requireAdminRole).
//
//  Les listes ci-dessous nomment des ACCÈS (DEV, FINANCE, MARKETING,
//  SERVICE_CLIENT, ASSISTANCE_EXECUTIVE, FLOTTE = Responsable de flottes,
//  COMMERCIAL = Commercial / CRM Pro, CM = CM / CRM Client). Un rôle de la page Équipes en ouvre
//  un ou plusieurs : le serveur les renvoie à la connexion (adminAccess) ;
//  à défaut (session plus ancienne), un rôle d'origine ouvre son propre accès.
// ============================================================

export function isSuperRole(role) {
  return !role || role === 'SUPER'
}

let current = { role: null, access: null, hiddenPages: [] }

/** Appelé par AuthContext à chaque connexion ou relecture du compte. */
export function setCurrentAccess(role, access, hiddenPages) {
  current = {
    role: role ?? null,
    access: Array.isArray(access) ? access : null,
    hiddenPages: Array.isArray(hiddenPages) ? hiddenPages : [],
  }
}

/**
 * Page du menu décochée pour ce rôle par le Super Admin (Équipes › Rôles) ?
 * Affichage seulement : menu, recherche et adresse directe. Le Super Admin
 * voit toujours tout. `path` : chemin d'une entrée du menu (/finance…) ou
 * d'une sous-page (/chefs-de-flotte/12 suit /chefs-de-flotte).
 */
export function pageHidden(role, path) {
  if (isSuperRole(role) || role !== current.role) return false
  return current.hiddenPages.some(p => (p === '/' ? path === '/' : path === p || path.startsWith(p + '/')))
}

function accessOf(role) {
  return role === current.role && current.access ? current.access : [role]
}

// roles absent = tous les rôles
export function canSee(role, roles) {
  if (isSuperRole(role)) return true
  if (!roles) return true
  return accessOf(role).some(a => roles.includes(a))
}

/**
 * Demandes de niveau 2 au Super Admin (Responsable de flottes) : bouton
 * « Demander » à la place d'une action qui lui est réservée.
 */
export function asksSuper(role) {
  return roleHas(role, 'FLOTTE') || roleHas(role, 'COMMERCIAL') || roleHas(role, 'CM')
}

/** Le rôle (hors Super Admin) ouvre-t-il cet accès ? */
export function roleHas(role, key) {
  return !isSuperRole(role) && accessOf(role).includes(key)
}

/**
 * Onglet d'une page décoché pour le rôle connecté (Équipes › Rôles) ?
 * Rangé dans hiddenPages sous la forme « /marketing#promotions ». Le Super
 * Admin n'a jamais rien de décoché (le serveur lui renvoie une liste vide).
 */
export function tabHidden(path, key) {
  return current.hiddenPages.includes(`${path}#${key}`)
}

/** Onglets d'une page, moins ceux décochés pour le rôle connecté. */
export function withoutHiddenTabs(path, tabs) {
  return tabs.filter(t => !tabHidden(path, t.key))
}

// Onglets par page — rôles en plus du Super Admin.
export const TAB_ROLES = {
  // Programme Ambassadeurs : dossiers (décision Super, SC, AE, Commercial),
  // suivi en lecture (+ Marketing) ; réglages : Super seul
  ambassadeurs: {
    dossiers: ['SERVICE_CLIENT', 'ASSISTANCE_EXECUTIVE', 'COMMERCIAL'],
    suivi:    ['SERVICE_CLIENT', 'ASSISTANCE_EXECUTIVE', 'COMMERCIAL', 'MARKETING'],
    reglages: [],
  },
  // CM / CRM Client : Marketing complet, Badges clients en lecture
  marketing: {
    overview:    ['MARKETING', 'CM'],                         // indicateurs : /admin/marketing/kpis
    acquisition: ['MARKETING', 'ASSISTANCE_EXECUTIVE', 'CM'], // /admin/marketing/acquisition
    retention:   ['MARKETING', 'CM'],
    courses:     ['MARKETING', 'CM'],
    promotions:  ['MARKETING', 'CM'],
  },
  badges: {
    clients:   ['MARKETING', 'CM'],                     // /admin/client-badges/* (seuils et validation : Super)
    coursiers: ['MARKETING', 'ASSISTANCE_EXECUTIVE', 'FLOTTE'], // /admin/badges/config, driver-distribution (lecture ; seuils : Super)
    // Points de la semaine : classement en lecture (barème : Super)
    points:    ['MARKETING', 'ASSISTANCE_EXECUTIVE', 'FLOTTE', 'SERVICE_CLIENT'],
  },
  // Validation (page visible de Super, Ass. exéc. et Service Client) : chefs
  // de flotte, coursiers, pièces et DEM Pro ouverts aux trois ; extensions de
  // flotte (/admin/fleet-extensions) et décisions sur les demandes
  // (/admin/requests/:id/approve|reject) : Super seul.
  validation: {
    // Chefs, coursiers, pièces : pas le Commercial (comptes DEM Pro seulement)
    ambassadors:        ['SERVICE_CLIENT', 'ASSISTANCE_EXECUTIVE', 'FLOTTE'],
    drivers:            ['SERVICE_CLIENT', 'ASSISTANCE_EXECUTIVE', 'FLOTTE'],
    'kyc-review':       ['SERVICE_CLIENT', 'ASSISTANCE_EXECUTIVE', 'FLOTTE'],
    // Nouvelles photos des coursiers vérifiés (décision : kycReview)
    photos:             ['SERVICE_CLIENT', 'ASSISTANCE_EXECUTIVE', 'FLOTTE'],
    // Motos des flottes (/admin/motos, décision : kycReview comme les pièces des coursiers)
    motos:              ['SERVICE_CLIENT', 'ASSISTANCE_EXECUTIVE', 'FLOTTE'],
    // DEM Pro : Service Client et Commercial (Valider / Refuser), pas le Resp. flottes
    'dem-pro':          ['SERVICE_CLIENT', 'ASSISTANCE_EXECUTIVE', 'COMMERCIAL'],
    // Extensions de flotte : Responsable de flottes en lecture (décision : Super)
    fleet:              ['FLOTTE'],
    // Demandes du Responsable de flottes : décision du Super (Demandes Flotte),
    // suivi par le demandeur (Mes demandes, masqué au Super)
    'fleet-requests':   [],
    'commercial-requests': [],
    'cm-requests':      [],
    'my-requests':      ['FLOTTE'],
    'service-requests': [],
    'finance-requests': [],
  },
  // Notifications : le Responsable de flottes envoie et programme des push
  // aux coursiers seulement, le CM aux clients (serveur :
  // admin.broadcast.controller.js) ; l'alerte du CM est une demande.
  // Segments, résultats et codes de campagne (/admin/cm/*) : Super + CM
  notifications: {
    envoyer:    ['MARKETING', 'FLOTTE', 'CM'],
    segments:   ['CM'],
    resultats:  ['CM'],
    codes:      ['CM'],
    historique: ['MARKETING', 'CM'],
    alerte:     ['MARKETING', 'CM'],
  },
}

// Actions réservées, à l'intérieur d'un écran.
export const ACTION_ROLES = {
  giftForfait: [], // pass offerts : serveur Super + Finance, écran Promotions visible de Super + Marketing → Super seul
  feesSinceLaunch: [], // Finance › Revenus, frais depuis le lancement : /admin/acquisition/fees, Super seul
  passDue:      [], // Finance › Pass coursiers, dû et prélèvement : Super seul (décision du plan de refonte)
  passSettings: [], // Tarifs et zones, activation et montants des pass : PUT /admin/forfait/config, Super seul
  freeCourseOffer: [], // Marketing › Acquisition, offre 100 clients : /admin/acquisition/free-course, Super seul
  // Tarifs et zones : promo prix unique, frais de mise en relation, matrice
  // des zones, pass — lecture serveur Super + Finance ; la page est visible de
  // Super + Dev, donc masqués au rôle Dev (ils lui affichaient une erreur).
  tariffBlocks: ['FINANCE'],
  // Signaler un utilisateur : POST /admin/report-user (Super, Dev, SC, Ass.
  // exéc.) mais la recherche du client passe par /admin/clients, refusée à
  // l'Assistance exécutive → Super, Dev et Service Client.
  reportUser: ['DEV', 'SERVICE_CLIENT'],
  // Notifications à tous les profils (sinon : coursiers seulement, Resp.
  // flottes ; clients seulement, CM)
  broadcastAll: ['MARKETING'],
  // Alerte dans l'app (PUT /admin/marketing/alert) : Super + Marketing (le CM demande)
  appAlertEdit: ['MARKETING'],
  // Marketing › Codes promo : créer, modifier, supprimer (POST/PUT/DELETE
  // /admin/promotions) : Super + Marketing (le CM lit)
  promoEdit: ['MARKETING'],
  // Récompenses : règles automatiques (PUT /admin/rewards/rules) et
  // récompenses aux coursiers et aux Pro : Super + Marketing (le CM : clients)
  rewardsAll: ['MARKETING'],
  // Parrainage › compteur des parrainages DEM Pro : /admin/dem-pro/referrals ;
  // le rôle Marketing ne voit pas les parrainages DEM Pro aujourd'hui → Super seul.
  proReferralCounter: [],
  // Courses : actions de la fiche (admin.routes.js)
  orderDispatch: ['FLOTTE', 'COMMERCIAL'],   // choisir / attribuer / suggérer un coursier, relancer la recherche : Super + Resp. flottes + Commercial (courses DEM Pro seulement)
  orderDispatchAll: ['FLOTTE'],              // dispatch sur toutes les courses (sinon : courses DEM Pro)
  orderCancel:   ['ASSISTANCE_EXECUTIVE', 'FLOTTE'], // annuler : Super + Ass. exéc. ; Resp. flottes : course en attente seulement (orderCancelAny)
  orderCancelAny: ['ASSISTANCE_EXECUTIVE'],  // annuler aussi une course en cours
  orderMarkPaid: ['FINANCE'],                // marquer payé : Super + Finance
  orderForceStatus: [],
  // Créer une course au nom d'un client (commande par téléphone / WhatsApp) :
  // POST /admin/orders, Super + Resp. flottes
  orderCreateForClient: ['FLOTTE'],
  // Créer un compte DEM Pro (POST /admin/dem-pro) : Super + Commercial
  proCreate: ['COMMERCIAL'],
  // Essai gratuit et bonus d'un Pro (/admin/dem-pro/:id/trial, /bonus) : Super + Commercial
  proBonus: ['COMMERCIAL'],
  // Changer le plan d'un Pro (PATCH /admin/dem-pro/:id/plan, liste, sélection
  // groupée, fiche › Suivi commercial) : Super + Commercial (08/11/2026)
  proPlan: ['COMMERCIAL'],
  // Modifier le nom et les infos d'un DEM Pro (PATCH /admin/dem-pro/:id) :
  // Super + Service Client + Commercial (08/11/2026) + Assistance exécutive
  // (support, 11/12/2026). Le même droit ouvre le catalogue (onglet Boutique).
  proEdit: ['SERVICE_CLIENT', 'ASSISTANCE_EXECUTIVE', 'COMMERCIAL'],
  // Valider / refuser une inscription DEM Pro (PATCH /admin/dem-pro/:id/validate) :
  // Super + Service Client + Ass. exéc. + Commercial, aussi depuis la page DEM Pro (15/12/2026)
  proValidate: ['SERVICE_CLIENT', 'ASSISTANCE_EXECUTIVE', 'COMMERCIAL'],
  // Fiche coursier : notes internes (GET/POST /admin/drivers/:id/notes), Super + Resp. flottes
  driverNotes: ['FLOTTE'],
  // Shifts de la flotte DEM : planning d'un coursier et créneaux
  // (PUT /admin/drivers/:id/shifts, /admin/shifts/slots), Super + Resp. flottes
  shiftEdit: ['FLOTTE'],                      // colis récupéré / livré à la place du coursier (/force-status) : Super seul
  // Incidents : changer le statut ou les notes (PATCH /admin/incidents/:id) :
  // Super + Ass. exéc. + Resp. flottes ; CM : incidents clients seulement
  // (incident.side === 'CLIENT', incidentUpdateAll sinon)
  incidentUpdate: ['ASSISTANCE_EXECUTIVE', 'FLOTTE', 'CM'],
  incidentUpdateAll: ['ASSISTANCE_EXECUTIVE', 'FLOTTE'],
  // Geste commercial sur une réclamation (argent crédité au client) — même
  // règle que le serveur (admin.incidents.js:replyToClaim)
  claimRefund: ['ASSISTANCE_EXECUTIVE'],
  // Validation › chefs de flotte, Suspendre : PATCH /admin/chefs-de-flotte/:id/suspend, Super seul.
  chefSuspend: [],
  // Validation › pièces à revoir, Rejeter une pièce et Vérifier :
  // /admin/drivers/:id/documents/:field/reject et /verify, Super + Ass. exéc.
  // (le Service Client garde la lecture). Aussi Validation › motos des
  // flottes, Valider / Refuser : PATCH /admin/motos/:id/review.
  kycReview: ['ASSISTANCE_EXECUTIVE', 'FLOTTE'],
  // Validation › chefs de flotte, Valider / Refuser une inscription :
  // PATCH /admin/chefs-de-flotte/:id/validate, Super + SC + Ass. exéc.
  // (Resp. flottes : lecture, décision du Super Admin).
  chefDecision: ['SERVICE_CLIENT', 'ASSISTANCE_EXECUTIVE'],
  // Validation › extensions de flotte, Approuver / Refuser : Super seul.
  fleetDecision: [],
  // Clients (page visible de Super, Dev et Service Client) :
  // créer (POST /admin/clients) : Super seul ;
  clientCreate: [],
  // modifier (PATCH /admin/clients/:id) : Super + Service Client + Commercial ;
  clientEdit: ['SERVICE_CLIENT', 'COMMERCIAL'], // Commercial : nom et coordonnées (le type de compte reste au Super et au SC)
  // bannir / débannir, supprimer, décider d'un changement de numéro
  // (/ban, /unban, DELETE, /phone-change) : Super seul ; la conversion en
  // DEM Pro reste réservée au Super comme avant.
  clientManage: [],
  // Coursiers (page visible de Super, Dev, Ass. exéc. et Service Client) :
  // créer (POST /admin/drivers) et envoyer des pièces (PATCH .../documents) : Super seul ;
  driverCreate: ['FLOTTE'],
  driverDocsUpload: [],
  // modifier (PATCH /admin/drivers/:id) : Super + Ass. exéc. + Service Client + Resp. flottes ;
  driverEdit: ['ASSISTANCE_EXECUTIVE', 'SERVICE_CLIENT', 'FLOTTE'],
  // activer / refuser un nouveau coursier (/validate) et suspendre /
  // réactiver (/suspend, /activate) : Super + Ass. exéc. (le Service Client
  // passe par « Demander une suspension », comme avant) ;
  driverValidate: ['ASSISTANCE_EXECUTIVE', 'FLOTTE'],
  driverSuspend:  ['ASSISTANCE_EXECUTIVE', 'FLOTTE'],
  // suspendre sans limite de durée ; sinon 72 h au plus (Resp. flottes,
  // contrôlé par le serveur, admin.drivers.controller.js)
  driverSuspendUnlimited: ['ASSISTANCE_EXECUTIVE'],
  // supprimer, désarchiver, décider d'un changement de numéro : Super seul ;
  driverManage: [],
  // Activer / désactiver le code de parrainage d'un coursier (Super + AE, comme le serveur)
  driverReferralCode: ['ASSISTANCE_EXECUTIVE'],
  // Passes des coursiers externes (admin.passes.js) : lecture Super + Finance
  // + AE (GET /admin/passes, /drivers/:id/pass) ; jours offerts Super +
  // Finance ; coursiers et flottes DEM Super + AE ; prix, passe obligatoire et
  // parrainage : Super seul (passSettings).
  passesView: ['FINANCE', 'ASSISTANCE_EXECUTIVE'],
  passGift: ['FINANCE'],
  demCourier: ['ASSISTANCE_EXECUTIVE'],
  // statistiques de paiement (/payment-stats) : Super + Finance.
  driverPaymentStats: ['FINANCE'],
  // Signaler un coursier depuis sa fiche : POST /admin/report-user (Super,
  // Dev, SC, Ass. exéc.) — sans recherche de client, donc ouvert à l'Ass. exéc.
  reportDriver: ['DEV', 'SERVICE_CLIENT', 'ASSISTANCE_EXECUTIVE', 'FLOTTE'],
  // Chefs de flotte (page visible de Super, Ass. exéc. et Service Client) :
  // créer, supprimer, suspendre (POST, DELETE, /suspend) : Super seul ;
  chefManage: [],
  // modifier et mot de passe provisoire (PATCH /:id, /reset-password) :
  // Super + Service Client ;
  chefEdit: ['SERVICE_CLIENT'],
  // valider / réactiver le chef (/validate) : Super + Ass. exéc. ;
  chefValidate: ['ASSISTANCE_EXECUTIVE'],
  // coursiers de la flotte (valider, suspendre, réactiver, rattacher,
  // retirer) : Super + Ass. exéc. — le Service Client garde la lecture ;
  fleetDriverActions: ['ASSISTANCE_EXECUTIVE'],
  // signaler un chef : POST /admin/report-user (Super, Dev, SC, Ass. exéc.).
  reportChef: ['DEV', 'SERVICE_CLIENT', 'ASSISTANCE_EXECUTIVE'],
  // Tarifs et zones : réglages (PUT /admin/config — tarif hors zone, DEM Pro,
  // heures de pointe, réglage technique) et zone de livraison (PUT
  // /admin/delivery-zone) : Super seul ; le Dev les voit en lecture.
  configEdit: [],
  // Version de l'app : PUT /admin/app-version, Super seul (le Dev lit).
  appVersionEdit: [],
  // Exporter les listes Clients, Coursiers, DEM Pro et Chefs de flotte (PDF,
  // Word, Excel) : fichiers de numéros de téléphone en masse → Super seul.
  // Export fait dans le navigateur à partir des listes déjà lisibles : aucune
  // route serveur à recopier ici.
  listExport: [],
  // CM / CRM Client : Base de données Clients (PATCH /admin/client-base/:id)
  // et fiche client › Suivi CM (GET /admin/cm/clients/:id/crm) : Super + CM
  clientFollowup: ['CM'],
}
