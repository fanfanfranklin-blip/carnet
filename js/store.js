// Stockage local (sur le téléphone uniquement) et valeurs de départ.

export const DEFAULT_PROFILE = {
  sexe: 'M', age: 41, taille: 174, poids: 71,
  coefActivite: 1.5,      // technicien de maintenance, debout et en mouvement
  deficit: 400,           // phase 1 : sèche
  sportKcal: 300,         // une séance de callisthénie
  partRendue: 0.5,        // 50 % des calories de sport rendues
  proteinesParKg: 1.8,
  lipidesParKg: 0.85,
  proteinesMinRepas: 35,
  midiShareOn: 0.53,      // part du reste pour le midi, jour de séance
  midiShareOff: 0.5,
  ajustement: 0,          // ajustements validés dans les bilans
  sprayGrams: 0.6,
  huileRepas: 5,          // pulvérisations ajoutées d'office à chaque repas composé
  tourDeTailleCible: null,
  phase: 'seche',
};

export const DEFAULT_TEMPLATES = [
  { id: 'pdj', name: 'Mon petit-déjeuner', meal: 'petitdej', items: [
    { foodId: 'fromage_blanc0', grams: 200 }, { foodId: 'farine_avoine', grams: 30 },
    { foodId: 'chia', grams: 5 }, { foodId: 'banane', grams: 120 },
    { foodId: 'oeuf', grams: 150 }, { foodId: 'blanc_oeuf', grams: 33 },
    { foodId: 'huile_olive', grams: 4.8, sprays: 8 },
  ] },
  { id: 'pomme', name: 'Pomme après séance', meal: 'apres_seance', items: [{ foodId: 'pomme', grams: 180 }] },
  { id: 'gouter', name: 'Mon goûter', meal: 'gouter', items: [
    { foodId: 'oeuf', grams: 100 }, { foodId: 'hipro_banane', grams: 160 },
  ] },
];

const KEY = 'carnet.v1';

const empty = () => ({
  version: 1,
  profile: { ...DEFAULT_PROFILE },
  templates: structuredClone(DEFAULT_TEMPLATES),
  customFoods: [],
  days: {},          // 'AAAA-MM-JJ' -> { type, meals: {mealId: [items]}, steps, activeKcal, sleep, done }
  weights: [],       // { date, value, fat, muscle }
  waist: [],         // { date, value }
  cheats: [],        // { date, kcal, note }
  adjustments: [],   // { date, change, accepted }
  lastBackup: null,
  recipes: [],       // mes menus (idées)
  fridge: [],        // ce que j'ai sous la main
  shopping: { plans: [], extra: [], checked: [] },
  favPinned: [], favHidden: [],
  claudeUsage: [],   // { date, feature, in, out, cost }
  claudeBudget: 10,
});

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    const data = JSON.parse(raw);
    const base = empty();
    return { ...base, ...data, profile: { ...base.profile, ...data.profile } };
  } catch {
    return empty();
  }
}

export function save(state) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function exportJson(state) {
  return JSON.stringify(state, null, 2);
}

export function importJson(text) {
  const data = JSON.parse(text);
  if (!data || data.version !== 1 || !data.profile) throw new Error('Fichier de sauvegarde non reconnu.');
  return { ...empty(), ...data };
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
