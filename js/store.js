// Stockage local (sur le téléphone uniquement) et valeurs de départ.

import { DEFAULT_RAPPELS } from './rappels.js';

export const DEFAULT_PROFILE = {
  sexe: 'M', age: 41, taille: 174, poids: 69.9,
  // Recalé sur 6 mois de pesées Basic-Fit (juin à décembre 2026) : poids stable à 69,9 kg,
  // donc maintenance réelle ≈ 2 150 kcal, plus bas que la formule avec 1,5 (perte de 30 kg en un an).
  coefActivite: 1.35,
  deficit: 400,           // en sèche
  surplus: 200,           // en prise, surtout des glucides
  sportKcal: 300,         // une séance de callisthénie
  partRendue: 0.5,        // 50 % des calories de sport rendues
  proteinesParKg: 2.0,    // sèche chez un pratiquant déjà sec : protège le muscle
  lipidesParKg: 0.8,      // plancher hormonal
  proteinesMinRepas: 35,
  midiShareOn: 0.53,      // part du reste pour le midi, jour de séance
  midiShareOff: 0.5,
  ajustement: 0,          // ajustements validés dans les bilans
  sprayGrams: 0.6,
  huileRepas: 5,          // pulvérisations ajoutées d'office à chaque repas composé
  tourDeTailleCible: 78.5,
  poidsCible: 65,
  phase: 'seche',
  // Plan du 18/12/2026 : maintien pendant les fêtes, sèche jusqu'à ~11 %, maintien, puis surplus.
  phases: [
    { debut: '2026-12-18', type: 'maintien' },
    { debut: '2027-01-04', type: 'seche' },
    { debut: '2027-03-15', type: 'maintien' },
    { debut: '2027-03-29', type: 'surplus' },
  ],
};

export const DEFAULT_TEMPLATES = [
  { id: 'pdj', name: 'Mon petit-déjeuner', meal: 'petitdej', items: [
    { foodId: 'fromage_blanc0', grams: 150 }, { foodId: 'farine_avoine', grams: 30 },
    { foodId: 'chia', grams: 5 }, { foodId: 'banane', grams: 120 },
    { foodId: 'oeuf', grams: 150 },
    { foodId: 'huile_olive', grams: 4.8, sprays: 8 },
  ] },
  { id: 'pomme', name: 'Pomme après séance', meal: 'apres_seance', items: [{ foodId: 'pomme', grams: 180 }] },
  { id: 'gouter', name: 'Mon goûter', meal: 'gouter', items: [
    { foodId: 'hipro_banane', grams: 160 }, { foodId: 'oeuf', grams: 50 },
  ] },
];

const KEY = 'carnet.v1';

export const PROFILE_VERSION = 3;
// v3 (18/12/2026) : phases datées et objectif de fin de sèche.
// v2 (15/12/2026) : moins de protéines au petit-déj et au goûter, à sa demande.
export const TEMPLATES_VERSION = 2;

// Profil de départ de la version 1, avant le recalage sur les pesées.
const PROFILE_V1 = { poids: 71, coefActivite: 1.5, proteinesParKg: 1.8, lipidesParKg: 0.85 };

const empty = () => ({
  version: 1,
  profileVersion: PROFILE_VERSION,
  templatesVersion: TEMPLATES_VERSION,
  profile: { ...DEFAULT_PROFILE },
  templates: structuredClone(DEFAULT_TEMPLATES),
  customFoods: [],
  days: {},          // 'AAAA-MM-JJ' -> { type, meals: {mealId: [items]}, steps, activeKcal, sleep, done }
  weights: [],       // { date, value (kg), fat (%), muscleKg (kg), water (%), source ('hc'), scale ('maison' | 'basicfit'), src } ; muscle (%) = anciennes pesées
  waist: [],         // { date, value }
  reprises: [],     // { date, extra, perDay, days } : dépassement rattrapé les jours suivants
  cheats: [],        // { date, kcal, note }
  adjustments: [],   // { date, change, accepted }
  pause: null,       // { debut, fin, reset } : reset = proposer un nouveau départ au lendemain de la fin
  depart: null,      // date du dernier nouveau départ : rien d'antérieur n'est relu dans Health Connect
  lastBackup: null,
  lastAutoBackup: null,     // copie automatique du jour dans Documents/Forge (appli Android)
  lastAutoBackupTry: null,
  autoBackupError: null,
  pesesAuto: false,         // lecture automatique des pesées dans Health Connect, activée depuis Corps
  recipes: [],       // mes menus (idées)
  fridge: [],        // ce que j'ai sous la main
  shopping: { plans: [], extra: [], checked: [] },
  favPinned: [], favHidden: [],
  claudeUsage: [],   // { date, feature, in, out, cost }
  claudeBudget: 10,
  rappels: structuredClone(DEFAULT_RAPPELS),
});

// Types attendus des listes et objets du carnet : un fichier qui ne les respecte pas est refusé.
const ARRAYS = ['templates', 'customFoods', 'weights', 'waist', 'reprises', 'cheats', 'adjustments', 'recipes', 'fridge', 'favPinned', 'favHidden', 'claudeUsage'];
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function check(data) {
  if (!isObj(data) || data.version !== 1 || !isObj(data.profile)) throw new Error('Fichier de sauvegarde non reconnu.');
  if (data.days !== undefined && !isObj(data.days)) throw new Error('Sauvegarde abîmée : les journées sont illisibles.');
  for (const k of ARRAYS) if (data[k] !== undefined && data[k] !== null && !Array.isArray(data[k])) throw new Error(`Sauvegarde abîmée : « ${k} » est illisible.`);
  if (data.shopping !== undefined && !isObj(data.shopping)) throw new Error('Sauvegarde abîmée : la liste de courses est illisible.');
}

// Complète un état lu (stockage ou import) avec les valeurs de départ, puis applique les migrations.
function normalize(data) {
  const base = empty();
  const state = { ...base, ...data, profile: { ...base.profile, ...data.profile } };
  for (const k of ARRAYS) if (!Array.isArray(state[k])) state[k] = base[k];
  state.days = data.days || {};
  const jour = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
  if (!isObj(state.pause) || !jour(state.pause.debut) || !jour(state.pause.fin)) state.pause = null;
  if (!jour(state.depart)) state.depart = null;
  state.shopping = { ...base.shopping, ...(data.shopping || {}) };
  state.rappels = Object.fromEntries(Object.entries(base.rappels).map(([k, v]) => {
    const c = isObj(data.rappels?.[k]) ? data.rappels[k] : {};
    return [k, { on: typeof c.on === 'boolean' ? c.on : v.on, heure: /^\d{2}:\d{2}$/.test(c.heure) ? c.heure : v.heure }];
  }));
  // Migration : si le profil est encore celui de départ, on applique le recalage.
  if ((data.profileVersion || 1) < 2) {
    const untouched = Object.entries(PROFILE_V1).every(([k, v]) => data.profile?.[k] === v);
    if (untouched) for (const k of Object.keys(PROFILE_V1)) state.profile[k] = DEFAULT_PROFILE[k];
    state.profileVersion = PROFILE_VERSION;
  }
  if ((data.profileVersion || 1) < 3) {
    if (state.profile.tourDeTailleCible == null) state.profile.tourDeTailleCible = DEFAULT_PROFILE.tourDeTailleCible;
    state.profileVersion = PROFILE_VERSION;
  }
  if (!Array.isArray(state.profile.phases)) state.profile.phases = structuredClone(DEFAULT_PROFILE.phases);
  // Migration : nouveaux petit-déj et goûter types, demandés explicitement.
  if ((data.templatesVersion || 1) < TEMPLATES_VERSION) {
    for (const id of ['pdj', 'gouter']) {
      const def = DEFAULT_TEMPLATES.find((t) => t.id === id);
      const i = state.templates.findIndex((t) => t.meal === def.meal);
      if (i >= 0) state.templates[i] = { ...state.templates[i], items: structuredClone(def.items) };
      else state.templates.push(structuredClone(def));
    }
    state.templatesVersion = TEMPLATES_VERSION;
  }
  return state;
}

let failedLoad = false, rescued = false;
// Vrai si le dernier chargement a trouvé une sauvegarde illisible (sa copie est gardée à part).
export const loadError = () => failedLoad;
// Vrai si la copie de la sauvegarde illisible a pu être faite (faux si le téléphone est plein).
export const rescueSaved = () => rescued;

export function load() {
  failedLoad = false; rescued = false;
  const raw = localStorage.getItem(KEY);
  if (!raw) return empty();
  try {
    const data = JSON.parse(raw);
    check(data);
    const state = normalize(data);
    // Copie de la veille : une version saine d'au moins un jour, en cas de pépin.
    try {
      const prev = JSON.parse(localStorage.getItem(KEY + '.veille') || 'null');
      if (!data.restoreOffer && (!prev || prev.date !== today())) localStorage.setItem(KEY + '.veille', JSON.stringify({ date: today(), raw }));
    } catch { /* stockage plein : la copie attendra */ }
    return state;
  } catch {
    failedLoad = true;
    // Une seule copie illisible gardée : la plus récente (les anciennes prendraient trop de place).
    const old = Object.keys(localStorage).filter((k) => k.startsWith(KEY + '.illisible-'));
    try { localStorage.setItem(`${KEY}.illisible-${Date.now()}`, raw); rescued = true; } catch { rescued = false; }
    if (rescued) old.forEach((k) => localStorage.removeItem(k));
    return empty();
  }
}

// Ancienne version saine, gardée au premier chargement de chaque jour.
export function previousCopy() {
  try { const p = JSON.parse(localStorage.getItem(KEY + '.veille') || 'null'); return p && { date: p.date, state: normalize(JSON.parse(p.raw)) }; }
  catch { return null; }
}

// Renvoie false si le téléphone refuse d'enregistrer (stockage plein).
export function save(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
  catch { return false; }
}

export function exportJson(state) {
  const { restoreOffer, ...rest } = state;
  return JSON.stringify(rest, null, 2);
}

export function importJson(text) {
  const data = JSON.parse(text);
  check(data);
  const state = normalize(data);
  delete state.restoreOffer;
  return state;
}

// Nouveau départ : journées, pesées, mensurations et bilans d'avant « depart » retirés.
// Profil, phases, repas types, aliments, recettes et réglages restent. Ne touche pas à l'état reçu.
export function freshStart(state, depart) {
  const next = structuredClone(state);
  next.days = Object.fromEntries(Object.entries(next.days).filter(([d]) => d >= depart));
  for (const k of ['weights', 'waist', 'reprises', 'cheats', 'adjustments']) next[k] = next[k].filter((x) => x.date >= depart);
  next.startDate = depart; next.depart = depart;
  if (next.pause) next.pause.reset = false; // la pause reste connue : l'eau des fêtes ne compte pas comme du gras
  return next;
}

export function today() {
  const d = new Date();
  return iso(d);
}

export function iso(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDays(isoDate, n) {
  const d = new Date(isoDate + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return iso(d);
}

export function getDay(state, date) {
  if (!state.days[date]) state.days[date] = { type: null, meals: {}, steps: null, activeKcal: null, sleep: null };
  return state.days[date];
}
