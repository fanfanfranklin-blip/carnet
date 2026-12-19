// Forge : lecture de la montre via Health Connect.
// Ne fonctionne que dans l'appli Android (Capacitor + module @capgo/capacitor-health).
// Dans Chrome, Health = null et rien ne s'affiche.

import { pickDailyWeights } from './engine.js';

const cap = window.Capacitor;
export const Health = cap && cap.isNativePlatform && cap.isNativePlatform()
  ? (cap.Plugins && cap.Plugins.Health) || (cap.registerPlugin && cap.registerPlugin('Health')) || null
  : null;

const TYPES = ['steps', 'calories', 'sleep'];
const BALANCE = ['weight', 'bodyFat']; // demandé à part : les anciens APK n'ont pas cet accès
const DORT = new Set(['asleep', 'light', 'deep', 'rem']);

const at = (date, h) => { const d = new Date(`${date}T00:00:00`); d.setHours(h); return d.toISOString(); };
const minutes = (a, b) => Math.max(0, (new Date(b) - new Date(a)) / 60000);

async function sum(dataType, date) {
  const r = await Health.queryAggregated({ dataType, startDate: at(date, 0), endDate: at(date, 24), bucket: 'day' });
  return Math.round((r.samples || []).reduce((t, s) => t + (s.value || 0), 0));
}

// Sommeil de la nuit qui se termine le matin de « date » : de la veille 18 h à 14 h.
async function sleepHours(date) {
  const r = await Health.readSamples({ dataType: 'sleep', startDate: at(date, -6), endDate: at(date, 14), limit: 500, ascending: true });
  const seen = new Set();
  let min = 0;
  for (const s of r.samples || []) {
    const key = `${s.startDate}|${s.endDate}|${s.sleepState || ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (s.stages && s.stages.length) {
      min += s.stages.filter((x) => DORT.has(x.stage)).reduce((t, x) => t + (x.durationMinutes || minutes(x.startDate, x.endDate)), 0);
    } else if (!s.sleepState || DORT.has(s.sleepState)) {
      min += minutes(s.startDate, s.endDate);
    }
  }
  return Math.round((min / 60) * 10) / 10;
}

const localDate = (isoStr) => {
  const d = new Date(isoStr);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Relevés des 30 derniers jours, avec l'appli qui les a écrits : [{ date, t, value, src }].
async function samples30(dataType) {
  const now = new Date();
  const r = await Health.readSamples({ dataType, startDate: new Date(now - 30 * 864e5).toISOString(), endDate: now.toISOString(), limit: 500, ascending: true });
  return (r.samples || []).filter((x) => x.value > 0)
    .map((x) => ({ date: localDate(x.startDate), t: x.startDate, value: x.value, src: x.sourceId || x.sourceName || '' }));
}

// Balance de la maison : la Renpho (appli Renpho Health). Ses pesées passent avant celles de Basic-Fit.
export const BALANCE_MAISON = /renpho/i;

// Une pesée par jour sur les 30 derniers jours : [{ date, value, fat, scale, src }].
export async function readWeights() {
  if (!Health) throw new Error('indisponible');
  await Health.requestAuthorization({ read: BALANCE });
  const [kg, fat] = await Promise.all([samples30('weight').catch(() => []), samples30('bodyFat').catch(() => [])]);
  return pickDailyWeights(kg, fat, BALANCE_MAISON);
}

// Renvoie { steps, activeKcal, sleep } pour la date (AAAA-MM-JJ). Les zéros valent « pas de donnée ».
export async function readDay(date) {
  if (!Health) throw new Error('indisponible');
  const av = await Health.isAvailable();
  if (av && av.available === false) throw new Error('health-connect-absent');
  await Health.requestAuthorization({ read: TYPES });
  const [steps, activeKcal, sleep] = await Promise.all([
    sum('steps', date).catch(() => 0),
    sum('calories', date).catch(() => 0),
    sleepHours(date).catch(() => 0),
  ]);
  return { steps, activeKcal, sleep };
}

// Séances de la montre (Health Connect « exercice ») sur les derniers jours. APK 1.4 et plus.
// demander = true : affiche la demande d'accès si besoin ; sinon, lecture silencieuse (échoue sans accès).
export async function readWorkouts(days = 7, demander = false) {
  if (!Health) throw new Error('indisponible');
  if (demander) await Health.requestAuthorization({ read: ['workouts'] });
  const now = new Date();
  const r = await Health.queryWorkouts({ startDate: new Date(now - days * 864e5).toISOString(), endDate: now.toISOString(), limit: 100, ascending: true });
  return r.workouts || [];
}

export const openSettings = () => Health && Health.openHealthConnectSettings && Health.openHealthConnectSettings();

// Copie automatique dans Documents/Forge du téléphone, en dehors des données de l'appli :
// elle survit à une mise à jour ou à « Vider le stockage ». On garde les 14 dernières copies automatiques.
export async function autoBackup(name, json, keep = 14) {
  const P = cap && cap.Plugins;
  if (!Health || !P || !P.Filesystem) return null;
  const dir = 'DOCUMENTS', folder = 'Forge';
  await P.Filesystem.writeFile({ path: `${folder}/${name}`, data: json, directory: dir, encoding: 'utf8', recursive: true });
  try {
    const r = await P.Filesystem.readdir({ path: folder, directory: dir });
    const names = (r.files || []).map((f) => (typeof f === 'string' ? f : f.name)).filter((n) => /^forge-auto-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort();
    for (const n of names.slice(0, -keep)) await P.Filesystem.deleteFile({ path: `${folder}/${n}`, directory: dir }).catch(() => {});
  } catch { /* le ménage attendra la prochaine copie */ }
  return `Documents/${folder}/${name}`;
}

// Sauvegarde dans l'appli Android : écrit le fichier puis ouvre le partage Android
// (le partage de fichiers du navigateur n'existe pas dans l'appli).
export async function shareBackup(name, json) {
  const P = cap && cap.Plugins;
  if (!Health || !P || !P.Filesystem || !P.Share) return false;
  const w = await P.Filesystem.writeFile({ path: name, data: json, directory: 'CACHE', encoding: 'utf8' });
  await P.Share.share({ title: 'Sauvegarde Forge', files: [w.uri], dialogTitle: 'Envoyer la sauvegarde' });
  return true;
}
