// Forge : interface (écrans Jour, Repas, Corps, Bilan, Réglages).
import * as E from './engine.js';
import { foodIndex, searchFoods, CATEGORIES } from './foods.js';
import * as St from './store.js';
import { IDEAS, IDEA_TAGS, CHEAT_IDEAS, starchEquivalence } from './ideas.js';
import { PHOTOS, photoSrc } from './photos.js';
import * as Montre from './montre.js';
import * as Rappels from './rappels.js';
import { canDetect, startScan, stopScan, lookupBarcode, readLabel, imageToBase64 } from './scan.js';
const round5 = E.round5;

let S = St.load();
// Sauvegarde illisible au démarrage : sa copie est gardée à part, et on propose de reprendre la copie de la veille.
if (St.loadError()) S.restoreOffer = true;
// Copie impossible (téléphone plein) : on n'écrit plus rien tant que l'utilisateur n'a pas choisi, sinon les données abîmées seraient écrasées.
let blockSave = St.loadError() && !St.rescueSaved();
let storageSafe = null; // stockage protégé par le navigateur (true/false), inconnu au départ
if (!S.startDate) S.startDate = St.today();
let foods = foodIndex(S.customFoods);
let viewDate = St.today();
const app = document.getElementById('app');
const sheet = document.getElementById('sheet');

let saveWarned = false;
const persist = () => {
  if (blockSave) return false;
  const ok = St.save(S);
  if (!ok && !saveWarned) { saveWarned = true; setTimeout(() => toast('Stockage du téléphone plein : la dernière saisie n’est pas enregistrée. Fais une sauvegarde.'), 0); }
  if (ok) saveWarned = false;
  return ok;
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 0) => Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const ord = E.toOrdinal;
const CORE = ['proteine', 'feculent', 'legume'];

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2600);
}

function dateLabel(date) {
  const t = St.today();
  if (date === t) return "Aujourd'hui";
  if (date === St.addDays(t, -1)) return 'Hier';
  if (date === St.addDays(t, 1)) return 'Demain';
  return new Date(date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}
// « jusqu'à demain », « jusqu'au jeudi 3 décembre » ; « ta pesée d'hier », « ta pesée du lundi 1er… ».
function dateWith(date, au, de) {
  const l = dateLabel(date);
  if (l === "Aujourd'hui") return de ? 'd’aujourd’hui' : 'aujourd’hui';
  if (l === 'Hier') return de ? 'd’hier' : 'hier';
  if (l === 'Demain') return de ? 'de demain' : 'demain';
  return `${de ? 'du' : au} ${l}`;
}
const shortDay = (date) => new Date(date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '');

// ---------- Calculs de la journée ----------

// Carte affichée quand la journée est close au-dessus de la cible.
function overshootCard(day, rest) {
  const r = (S.reprises || []).find((x) => x.date === viewDate);
  if (r) {
    const fin = r.days === 1 ? 'demain' : `les ${r.days} jours suivants`;
    return `<section class="card note"><div class="row between"><span class="small">Dépassement de ${fmt(r.extra)} kcal rattrapé : −${fmt(r.perDay)} kcal ${fin}.</span>
      <button class="btn-lien small" data-action="ov-cancel">Annuler</button></div></section>`;
  }
  const extra = -rest;
  if (!day.done || extra < E.OVERSHOOT_MIN || day.overshoot === 'ignore' || cheatOn(viewDate)) {
    return day.done && day.overshoot === 'ignore' && extra >= E.OVERSHOOT_MIN
      ? `<section class="card"><div class="row between"><span class="small muted">Dépassement de ${fmt(extra)} kcal laissé tel quel.</span><button class="btn-lien small" data-action="ov-cancel">Changer</button></div></section>` : '';
  }
  const opts = E.spreadOptions(extra).filter((o) => o.ok);
  const reste = (o) => o.perDay * o.days < extra ? ` (${fmt(extra - o.perDay * o.days)} kcal non rattrapées)` : '';
  return `<section class="card alerte" id="depassement"><h3>Au-dessus de ta cible</h3>
    <p>Tu as mangé <b>${fmt(extra)} kcal de plus</b> que ta cible aujourd’hui. Rien de grave : c’est la moyenne de la semaine qui compte.</p>
    <p class="small muted">Tu peux le rattraper en mangeant un peu moins les jours suivants (au plus 200 kcal par jour, pris sur les glucides et les lipides, jamais sur les protéines), ou passer outre.</p>
    <div class="actions">${opts.map((o) => `<button class="${o === opts[0] ? 'btn-primaire' : ''}" data-action="ov-spread" data-n="${o.days}">−${fmt(o.perDay)} kcal ${o.days === 1 ? 'demain' : `sur ${o.days} jours`}${reste(o)}</button>`).join('')}
    <button class="btn-lien" data-action="ov-ignore">Passer outre</button></div></section>`;
}

// ---------- Pause et nouveau départ ----------

const paused = (date) => E.inPause(S.pause, date);
// Pause finie avec nouveau départ demandé : date à partir de laquelle on garde les données.
const departPret = () => (S.pause?.reset && St.today() > S.pause.fin ? St.addDays(S.pause.fin, 1) : null);
const DEPART_KEY = 'carnet.v1.avant-depart';

function departCard() {
  const d = departPret();
  if (!d) return '';
  return `<section class="card alerte"><h3>Nouveau départ</h3>
    <p>La pause est finie. On repart à zéro à compter ${esc(dateWith(d, 'du', true))} ?</p>
    <p class="small muted">Effacés : journées, pesées, tours de taille et bilans d’avant cette date. Gardés : profil, phases, repas types, aliments et recettes. L’ancien carnet est archivé, tu pourras le reprendre depuis Réglages.</p>
    <div class="actions"><button class="btn-primaire" data-action="depart">Repartir à zéro</button><button class="btn-lien" data-action="depart-non">Garder mes données</button></div></section>`;
}

function pauseCard() {
  return `<section class="card note"><h3>Pause</h3>
    <p>Forge te laisse tranquille jusqu’${esc(dateWith(S.pause.fin, 'au'))} : pas d’objectif, pas de recalage, pas de rappel.</p>
    <p class="small muted">${S.pause.reset ? `Nouveau départ prévu ${esc(dateWith(St.addDays(S.pause.fin, 1), 'le'))}.` : `Reprise ${esc(dateWith(St.addDays(S.pause.fin, 1), 'le'))}, avec tes données actuelles.`}</p>
    <div class="actions"><button class="btn-lien" data-action="pause-stop">Reprendre maintenant</button></div></section>`;
}

function pauseReglages() {
  const t = St.today(), p = S.pause;
  let archive = false;
  try { archive = !!localStorage.getItem(DEPART_KEY); } catch { /* stockage indisponible */ }
  const undo = archive && S.depart ? `<p class="small muted">Dernier nouveau départ : ${esc(dateLabel(S.depart).toLowerCase())}.</p><button class="btn-lien small" data-action="depart-annuler">Reprendre l’ancien carnet</button>` : '';
  if (p && p.fin >= t) {
    return `<section class="card"><h3>Pause</h3><p>${p.debut > t ? 'Prévue' : 'En cours'} : ${esc(dateWith(p.debut, 'du', true))} ${dateLabel(p.fin) === 'Demain' ? 'à demain' : dateLabel(p.fin) === "Aujourd'hui" ? 'à aujourd’hui' : `au ${esc(dateLabel(p.fin))}`}${p.reset ? ', puis nouveau départ' : ''}.</p>
      <button data-action="pause-stop">${p.debut > t ? 'Annuler la pause' : 'Reprendre maintenant'}</button>${undo}</section>`;
  }
  // Fin proposée : la veille de la prochaine phase si elle est proche, sinon une semaine.
  const nx = E.nextPhase(S.profile, t);
  const fin = nx && ord(nx.debut) - ord(t) <= 21 && nx.debut > St.addDays(t, 1) ? St.addDays(nx.debut, -1) : St.addDays(t, 6);
  return `<section class="card"><h3>Pause</h3><p class="legende">Fêtes, vacances : ni objectif, ni recalage, ni rappel.</p>
    <div class="grille2" style="margin-top:10px"><div><label for="pa-debut">Du</label><input type="date" id="pa-debut" value="${t}"></div>
      <div><label for="pa-fin">Au (inclus)</label><input type="date" id="pa-fin" value="${fin}"></div></div>
    <label class="row" style="margin-top:10px;gap:8px"><input type="checkbox" id="pa-reset" style="width:auto" checked> Repartir à zéro à la fin</label>
    <button class="btn-primaire btn-plein" style="margin-top:10px" data-action="pause-start">Mettre en pause</button>${undo}</section>`;
}

const dayType = (date) => St.getDay(S, date).type || 'off';

// Écarts qui gonflent la balance (60 derniers jours) : repas libres, et journées notées à +400 kcal ou plus
// au-dessus de la cible de base (sans lissage ni rattrapage : manger normalement pendant un rattrapage n'est pas un écart).
function ecartDates() {
  const today = St.today(), out = new Set();
  for (const c of S.cheats) if (c.date <= today && ord(today) - ord(c.date) <= 60) out.add(c.date);
  for (const [d, day] of Object.entries(S.days)) {
    if (d > today || ord(today) - ord(d) > 60) continue;
    const eaten = dayTotals(d).kcal;
    if (eaten && E.isWaterEcart(eaten, E.dailyTargets(S.profile, dayType(d), d).kcal)) out.add(d);
  }
  // Pause : repas non notés, donc pesées de la pause et des 3 jours suivants mises de côté.
  if (S.pause) for (let d = S.pause.debut; d <= S.pause.fin && d <= today; d = St.addDays(d, 1)) if (ord(today) - ord(d) <= 60) out.add(d);
  return [...out].sort();
}
// Pesées des 3 jours qui suivent un écart : de l'eau, pas de la graisse.
const waterSet = () => E.waterDates(ecartDates());
const cheatOn = (date) => S.cheats.find((c) => c.date === date);

function smoothingOn(date) {
  let minus = 0;
  for (const c of S.cheats) {
    const d = ord(c.date) - ord(date);
    if ((d >= 1 && d <= c.days) || (d <= -1 && -d <= (c.after || 0))) minus += c.perDay;
  }
  return minus;
}

// Rattrapage d'un dépassement : retiré sur les jours qui suivent.
function reprisesOn(date) {
  let minus = 0;
  for (const r of S.reprises || []) {
    const d = ord(date) - ord(r.date);
    if (d >= 1 && d <= r.days) minus += r.perDay;
  }
  return minus;
}

function targetsFor(date, { withCheat = true } = {}) {
  const type = dayType(date);
  const t = E.dailyTargets(S.profile, type, date);
  const fromCheat = smoothingOn(date), fromReprise = reprisesOn(date);
  let minus = fromCheat + fromReprise;
  if (minus) {
    const floor = type === 'on' ? 1700 : 1500;
    minus = E.capReduction(minus, t.kcal, floor);
    t.kcal -= minus;
    t.fat -= Math.round((minus * 0.3) / 9);
    t.carbs -= Math.round((minus * 0.7) / 4);
    t.smoothing = minus;
    t.smoothingWhy = fromCheat && fromReprise ? 'repas libre et rattrapage' : fromCheat ? 'lissage du repas libre' : 'rattrapage du dépassement';
  }
  const c = cheatOn(date);
  if (c && withCheat) {
    t.kcal += c.extra;
    t.carbs += Math.round((c.extra * 0.5) / 4);
    t.fat += Math.round((c.extra * 0.5) / 9);
    t.cheat = c;
  }
  return t;
}

function mealsOf(date) {
  return E.MEALS.filter((m) => !(m.onOnly && dayType(date) !== 'on'));
}

function templateFor(mealId) { return S.templates.find((t) => t.meal === mealId); }

// Goûter décoché pour ce jour (pas d'œuf ni de HiPro) : sa part va au midi et au soir.
const gouterSaute = (date) => !!S.days[date]?.sansGouter;
function gouterPart() {
  const tpl = templateFor('gouter');
  const s = tpl ? E.sumItems(tpl.items, foods) : { kcal: 0, p: 0 };
  return { kcal: Math.round(s.kcal), p: Math.round(s.p) };
}

function fixedFor(date) {
  const day = St.getDay(S, date);
  let kcal = 0, p = 0;
  for (const m of mealsOf(date)) {
    if (m.composable || (m.id === 'gouter' && gouterSaute(date))) continue;
    const items = day.meals[m.id];
    let tot = { kcal: 0, p: 0 };
    if (items && items.length) tot = E.sumItems(items, foods);
    else if (templateFor(m.id)) tot = E.sumItems(templateFor(m.id).items, foods);
    kcal += tot.kcal; p += tot.p;
  }
  return { kcal, p };
}

function quotasFor(date) {
  const t = targetsFor(date, { withCheat: false });
  const q = E.mealQuotas(t, dayType(date), fixedFor(date), S.profile, gouterSaute(date) ? gouterPart() : null);
  const c = cheatOn(date);
  if (c) q[c.meal] = { kcal: c.kcal, protein: q[c.meal].protein, cheat: true };
  return E.calerRepas(q, St.getDay(S, date).meals, foods);
}

// D'où vient l'écart : le repas déjà noté et les extras, chacun avec son propre chiffre.
function ecartTexte(q, maj) {
  const sg = (n) => `${n > 0 ? '+' : ''}${fmt(n)} kcal`;
  const repas = q.from === 'midi' ? 'midi' : 'soir';
  const parts = [];
  if (q.ecartRepas) parts.push(`${repas} ${sg(q.ecartRepas)}`);
  if (q.extras) parts.push(`extras ${sg(q.extras)}`);
  const t = parts.length ? `Déjà noté : ${parts.join(', ')}` : `${repas} déjà noté`;
  return maj ? t[0].toUpperCase() + t.slice(1) : t[0].toLowerCase() + t.slice(1);
}

function dayTotals(date) {
  const day = St.getDay(S, date);
  return E.sumItems(Object.values(day.meals).flat(), foods);
}

// ---------- Favoris automatiques ----------

function favorites(mealId, date) {
  const type = dayType(date);
  const score = {};
  for (let i = 1; i <= 42; i++) {
    const d = St.addDays(date, -i);
    const day = S.days[d];
    if (!day) continue;
    const w = (day.type || 'off') === type ? 2 : 1;
    for (const it of day.meals[mealId] || []) score[it.foodId] = (score[it.foodId] || 0) + w;
  }
  for (const id of S.favPinned || []) score[id] = (score[id] || 0) + 1000;
  if (mealId === 'extra' && !score.coca_zero) score.coca_zero = 0.5;
  return Object.entries(score).filter(([id]) => foods[id] && (foods[id].cat !== 'cheat' || id === 'cheat_meal') && !(S.favHidden || []).includes(id))
    .sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id]) => foods[id]);
}

function habitualMeals(mealId) {
  const counts = {};
  for (const [, day] of Object.entries(S.days)) {
    for (const m of mealId ? [mealId] : ['midi', 'soir']) {
      const items = (day.meals[m] || []).filter((i) => CORE.includes(foods[i.foodId]?.cat));
      if (items.length < 2) continue;
      const key = [...new Set(items.map((i) => i.foodId))].sort().join('+');
      counts[key] = (counts[key] || 0) + 1;
    }
  }
  return Object.entries(counts).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 4)
    .map(([key, n]) => ({ ids: key.split('+'), n, label: key.split('+').map((id) => foods[id].name.split(' (')[0]).join(' + ') }));
}

// Ajoute les pesées lues dans Health Connect (une par jour, voir E.pickDailyWeights).
// La balance maison l'emporte sur tout le reste du même jour (Basic-Fit, saisie de secours).
// Une pesée saisie à la main reste si Health Connect n'apporte qu'une pesée d'une autre balance.
// Renvoie le nombre de pesées ajoutées ou mises à jour.
function mergeWeights(list) {
  let n = 0;
  for (const w of list) {
    if (S.depart && w.date < S.depart) continue; // avant le nouveau départ
    const i = S.weights.findIndex((x) => x.date === w.date), old = S.weights[i];
    const rec = { date: w.date, value: w.value, fat: w.fat, muscle: null, water: null, source: 'hc', scale: w.scale, src: w.src };
    if (!old) { S.weights.push(rec); n++; continue; }
    const sameScale = E.scaleOf(old) === w.scale;
    if (old.source === 'hc' && sameScale && Math.abs(old.value - w.value) < 0.1 && (old.fat || null) === w.fat) continue;
    if (w.scale === 'maison' || (old.source === 'hc' && sameScale)) { S.weights[i] = rec; n++; }
    else if (!old.fat && w.fat && sameScale) { old.fat = w.fat; n++; }
  }
  return n;
}

// Pesées de la balance maison : relues toutes seules à chaque ouverture, une fois l'accès donné depuis Corps.
let readingWeights = false;
async function autoPesees() {
  if (!Montre.Health || !S.pesesAuto || readingWeights || S.restoreOffer) return;
  readingWeights = true;
  try { if (mergeWeights(await Montre.readWeights())) { persist(); render(); } }
  catch { /* accès retiré ou Health Connect absent : « Relire les pesées » dans Corps le dira */ }
  finally { readingWeights = false; }
}

// Copie automatique du carnet, une fois par jour, dans Documents/Forge du téléphone (appli Android).
// Jamais pendant une récupération : on écraserait une bonne copie avec un carnet vide.
async function autoBackupJour() {
  const t = St.today();
  if (!Montre.Health || S.restoreOffer || blockSave || S.lastAutoBackupTry === t) return;
  S.lastAutoBackupTry = t;
  try {
    if (await Montre.autoBackup(`forge-auto-${t}.json`, St.exportJson(S))) { S.lastAutoBackup = t; S.autoBackupError = null; }
  } catch (e) { S.autoBackupError = String((e && e.message) || e).slice(0, 120); }
  persist();
  if (location.hash === '#reglages') render();
}

// ---------- Rappels ----------

// Séances de la montre : un jour des 7 derniers jours avec un renforcement ou un HIIT de 20 min et plus
// passe en « jour de séance » seulement si tu n'as pas encore répondu Oui ou Non ; sinon, la séance est juste signalée.
let detecting = null;
async function detectSeances(demander = false, quiet = false) {
  if (detecting && !demander) return detecting;
  detecting = runDetect(demander, quiet);
  try { return await detecting; } finally { detecting = null; }
}
async function runDetect(demander, quiet) {
  if (!Montre.Health || S.profile.autoSeance === false) return null;
  try {
    const found = E.seancesByDay(await Montre.readWorkouts(7, demander));
    const changed = [];
    for (const [date, info] of Object.entries(found)) {
      if (date > St.today() || (S.depart && date < S.depart)) continue;
      const day = St.getDay(S, date);
      day.seance = info;
      if (day.type == null) { day.type = 'on'; day.typeSource = 'montre'; changed.push(date); }
    }
    if (Object.keys(found).length) persist();
    if (changed.length) render();
    if (changed.length && !quiet) { toast(changed.includes(St.today()) ? `Séance détectée sur ta montre (${fmt(found[St.today()].minutes)} min) : aujourd’hui passe en jour de séance.` : `Séance détectée sur ta montre : ${changed.length} jour${changed.length > 1 ? 's' : ''} passé${changed.length > 1 ? 's' : ''} en jour de séance.`); }
    return { found, changed };
  } catch (e) {
    if (quiet) return { error: /denied|permission|authoriz/i.test(String(e?.message || e)) ? 'refus' : 'version' };
    if (demander) toast(/denied|permission|authoriz/i.test(String(e?.message || e)) ? 'Accès aux séances refusé : autorise « Exercice » pour Forge dans Health Connect.' : 'Séances : mets à jour l’appli Android Forge (version 1.4).');
    return null;
  }
}

// Jours avec une vraie saisie (les jours seulement consultés restent vides).
const hasEntries = (d) => !!d && (Object.values(d.meals || {}).some((l) => l?.length) || d.steps != null || d.activeKcal != null || d.sleep != null);
const lostDays = (next) => Object.keys(S.days).filter((d) => hasEntries(S.days[d]) && !hasEntries(next.days[d])).length;
const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

// Remplace le carnet par un autre, après avoir gardé l'actuel en copie. Renvoie false si la copie est impossible.
function replaceState(next, copyKey, copy = St.exportJson(S)) {
  try { localStorage.setItem(copyKey, copy); }
  catch { toast('Téléphone plein : impossible de garder une copie du carnet actuel. Fais d’abord une sauvegarde (Réglages).'); return false; }
  S = next; blockSave = false; foods = foodIndex(S.customFoods); persist(); render(); syncRappels();
  return true;
}

let notifState = null; // 'ok' | 'refus' | 'absent', connu après la première programmation

// Reprogramme les notifications d'après les réglages ; message seulement quand on vient de les toucher.
async function syncRappels(parle = false) {
  try {
    const r = await Rappels.programmer(S.rappels, { demander: parle, cheats: S.cheats, pause: S.pause });
    const changed = r !== notifState; notifState = r;
    if (changed && location.hash === '#reglages') render();
    if (parle) toast(r === 'ok' ? 'Rappels programmés.' : r === 'refus' ? 'Notifications refusées : autorise-les pour Forge dans les paramètres Android.' : '');
  } catch (err) { if (parle) toast(`Rappels : ${err.message || 'erreur'}.`); }
}

function restoreBanner() {
  const prev = St.previousCopy(), n = prev ? Object.values(prev.state.days).filter(hasEntries).length : 0;
  const copie = St.rescueSaved() ? ' Une copie brute est gardée à part.' : ' Le téléphone est plein : aucune copie brute n’a pu être faite, alors rien ne sera enregistré tant que tu n’as pas choisi.';
  return `<div class="rappel alerte"><p><b>Sauvegarde illisible</b> · au démarrage, les données du téléphone étaient abîmées.${copie}${prev ? ` Dernière version saine : ${esc(dateLabel(prev.date).toLowerCase())}, ${n} jour${n > 1 ? 's' : ''} saisi${n > 1 ? 's' : ''}.` : ' Importe ta dernière sauvegarde (Réglages).'}</p>
    <div class="actions">${prev ? '<button class="btn-primaire" data-action="restore-prev">Reprendre cette version</button>' : ''}<button class="btn-lien" data-action="restore-dismiss">Repartir de zéro</button></div></div>`;
}

function reminders() {
  if (viewDate !== St.today() || paused(viewDate) || departPret()) return [];
  const out = [];
  const now = new Date();
  const h = now.getHours() + now.getMinutes() / 60;
  const day = St.getDay(S, viewDate);
  if (!S.pesesAuto && h < 13 && !S.weights.some((w) => w.date === viewDate)) out.push(['Pesée', Montre.Health ? 'active la lecture des pesées dans Corps : la balance enverra ton poids toute seule.' : 'pèse-toi à jeun, puis note le poids dans Corps.']);
  if (now.getDay() === 1 && !S.waist.some((w) => w.date === viewDate)) out.push(['Lundi', 'tour de taille à jeun, au nombril, ventre relâché.']);
  if (h >= 21.5 && day.steps == null) out.push(['Ce soir', Montre.Health ? 'ouvre Garmin Connect pour synchroniser, puis « Remplir depuis la montre » (en bas de page).' : 'saisis tes pas, calories actives et sommeil (en bas de page).']);
  // Hier pas coché « saisie en entier » : sans cette réponse, la journée ne compte pas pour le recalage.
  const hier = St.addDays(viewDate, -1), dh = S.days[hier];
  if (hier >= S.startDate && !paused(hier) && dh && !dh.done && !dh.doneAsked && dayTotals(hier).kcal > 0) {
    out.push(['Hier', `${fmt(dayTotals(hier).kcal)} kcal notées. Journée complète ? Elle comptera pour le recalage.`,
      '<span class="actions"><button class="btn-primaire" data-action="hier-complet">Oui, complète</button><button data-action="day" data-d="-1">Compléter</button><button class="btn-lien" data-action="hier-non">Non</button></span>']);
  }
  if (!S.waist.length) out.push(['Départ', 'mesure ton tour de taille pour fixer l’objectif de la sèche.']);
  if (!S.lastBackup || ord(St.today()) - ord(S.lastBackup) > 7) out.push(['Sauvegarde', S.lastBackup ? `la dernière date du ${dateLabel(S.lastBackup)}. Envoie une copie sur ton Drive ou par mail.` : 'tes données ne sont que sur ce téléphone. Envoie une copie sur ton Drive ou par mail.', '<button class="btn-lien" data-action="export">Sauvegarder maintenant</button>']);
  const c = S.cheats.find((x) => ord(x.date) - ord(viewDate) === 1);
  if (c) out.push(['Demain', `repas libre prévu (${c.meal === 'midi' ? 'midi' : 'soir'}, ~${fmt(c.kcal)} kcal). Profite, pèse quand même.`]);
  return out;
}

// ---------- Écran Jour ----------

function ring(eaten, target) {
  const r = 44, c = 2 * Math.PI * r;
  const pct = Math.min(1, eaten / Math.max(1, target));
  const over = eaten > target;
  return `<svg width="112" height="112" viewBox="0 0 112 112" aria-hidden="true">
    <circle cx="56" cy="56" r="${r}" fill="none" stroke="#2A2622" stroke-width="8"/>
    <circle cx="56" cy="56" r="${r}" fill="none" stroke="${over ? '#B5573A' : '#F08A45'}" stroke-width="8" stroke-linecap="round"
      stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct)}" transform="rotate(-90 56 56)"/>
    <line x1="56" y1="6" x2="56" y2="16" stroke="#B5573A" stroke-width="1.5"/>
  </svg>`;
}

// ---------- Bilan énergétique : déficit, maintien ou surplus ----------

const ZONES = { deficit: { label: 'Déficit', sym: '↓' }, maintien: { label: 'Maintien', sym: '=' }, surplus: { label: 'Surplus', sym: '↑' } };
const maintFor = (date) => E.maintenance(S.profile, dayType(date), S.days[date]?.seance?.kcal);
const signed = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmt(Math.abs(n))}`;
const weekday = (date) => new Date(date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long' });
// Journée comptée dans le bilan : saisie, et finie (aujourd'hui seulement une fois marqué complet).
const counted = (d) => (d < St.today() || (d === St.today() && !!S.days[d]?.done)) && !paused(d) && dayTotals(d).kcal > 0;

function balanceCard(date) {
  const eaten = dayTotals(date).kcal, m = maintFor(date), goal = targetsFor(date).kcal, band = E.MAINTIEN_BAND;
  const lo = m - 1000, hi = m + 1000;
  const pos = (v) => `${Math.min(100, Math.max(0, ((v - lo) / (hi - lo)) * 100))}%`;
  const live = date === St.today() && !S.days[date]?.done;
  const z = E.energyZone(eaten, m);
  const why = z.zone === 'maintien' ? `Pile à ton maintien (${signed(z.delta)} kcal)`
    : z.zone === 'deficit' ? `${fmt(-z.delta)} kcal sous ton maintien` : `${fmt(z.delta)} kcal au-dessus de ton maintien`;
  const head = eaten ? `<div class="row"><i class="bj-pastille grande z-${z.zone}" aria-hidden="true">${ZONES[z.zone].sym}</i>
      <div><div class="bj-etat">${live ? 'Pour l’instant : ' : ''}${ZONES[z.zone].label}</div><div class="small muted">${why}</div></div></div>`
    : '<p class="small muted" style="margin:0">Rien de noté pour l’instant.</p>';
  return `<section class="card"><div class="row between" style="margin-bottom:10px"><h3>Déficit ou surplus ?</h3><span class="small muted num">Maintien ${fmt(m)} kcal</span></div>
    ${head}
    <div class="bj-jauge"><div class="bj-zones"><i class="z-deficit" style="flex:${1000 - band}"></i><i class="z-maintien" style="flex:${2 * band}"></i><i class="z-surplus" style="flex:${1000 - band}"></i></div>
      <span class="bj-objectif" style="left:${pos(goal)}"><b>objectif</b></span>
      ${eaten ? `<span class="bj-curseur" style="left:${pos(eaten)}" aria-label="${fmt(eaten)} kcal mangées"></span>` : ''}</div>
    <div class="row between small muted"><span>Déficit</span><span>Maintien</span><span>Surplus</span></div>
    ${live && eaten ? '<p class="small muted" style="margin:8px 0 0">La journée n’est pas finie : le bilan bouge à chaque repas noté.</p>' : ''}</section>`;
}

function weekCard(end) {
  const dates = Array.from({ length: 7 }, (_, i) => St.addDays(end, -6 + i));
  const today = St.today();
  const dots = dates.map((d) => {
    const eaten = d <= today && !paused(d) ? dayTotals(d).kcal : 0;
    if (!eaten) return `<div class="bj-jour"><span>${shortDay(d)}</span><i class="bj-pastille vide" aria-hidden="true">·</i><span class="num">—</span></div>`;
    const z = E.energyZone(eaten, maintFor(d));
    const live = !counted(d);
    return `<div class="bj-jour${d === end ? ' actif' : ''}"><span>${shortDay(d)}</span><i class="bj-pastille z-${z.zone}${live ? ' encours' : ''}" aria-label="${ZONES[z.zone].label}">${ZONES[z.zone].sym}</i><span class="num">${live ? 'en cours' : signed(z.delta)}</span></div>`;
  }).join('');
  const used = dates.filter(counted).map((d) => ({ d, eaten: dayTotals(d).kcal, maint: maintFor(d) }));
  const wb = E.weekBalance(used);
  let bilan = '<p class="small muted" style="margin:0">Pas encore de journée finie sur ces 7 jours.</p>';
  if (wb) {
    const surplusDays = used.filter((x) => E.energyZone(x.eaten, x.maint).zone === 'surplus');
    const kg = Math.abs(wb.kg) >= 0.05 ? ` Environ ${fmt(Math.abs(wb.kg), 1)} kg de gras en ${wb.kg < 0 ? 'moins' : 'plus'}.` : '';
    const msg = wb.zone === 'surplus' ? `Sur ces jours, tu as mangé plus que ce que tu as dépensé.${kg}`
      : `${surplusDays.length === 1 ? `Ton surplus de ${weekday(surplusDays[0].d)} est déjà compensé par les autres jours. ` : surplusDays.length > 1 ? 'Tes jours en surplus sont déjà compensés par les autres. ' : ''}${wb.zone === 'deficit' ? `Tu restes en déficit.${kg}` : 'Sur ces jours, tu restes stable.'}`;
    bilan = `<p class="legende" style="margin:0">Bilan sur ${plural(wb.days, 'jour')}</p>
      <div class="bj-total z-txt-${wb.zone} num">${ZONES[wb.zone].label} : ${signed(wb.total)} kcal</div><p class="small muted" style="margin:2px 0 0">${msg}</p>`;
  }
  return `<section class="card"><div class="row between" style="margin-bottom:10px"><h3>Ma semaine</h3><span class="small muted">par rapport au maintien</span></div>
    <div class="bj-semaine">${dots}</div><div class="bj-bilan">${bilan}</div></section>`;
}

function macroBar(label, val, target, unit = 'g', invert = false) {
  const pct = Math.min(100, (val / Math.max(1, target)) * 100);
  const trop = !invert && val > target * 1.08;
  return `<div class="macro"><div class="row between small"><span>${label}</span><span class="num muted">${fmt(val)} / ${fmt(target)} ${unit}</span></div>
    <div class="barre"><i class="${trop ? 'trop' : ''}" style="width:${pct}%"></i></div></div>`;
}

function itemLine(it, mealId, idx) {
  const f = foods[it.foodId];
  if (!f) return '';
  const n = E.nutrients(f, it.grams);
  const qty = it.sprays ? `${it.sprays} pulv.` : f.cat === 'cheat' ? (it.grams === 100 ? 'repas' : `${fmt(it.grams / 100, 1)} repas`) : `${fmt(it.grams)} g`;
  return `<li><span class="nom">${esc(f.name)}</span><span class="num muted">${qty}</span><span class="num">${fmt(n.kcal)}</span>
    <button class="x" data-action="remove-item" data-meal="${mealId}" data-idx="${idx}" aria-label="Retirer">×</button></li>`;
}

function renderJour() {
  const day = St.getDay(S, viewDate);
  const t = targetsFor(viewDate);
  const tot = dayTotals(viewDate);
  const q = quotasFor(viewDate);
  const rest = t.kcal - tot.kcal;
  const rem = reminders();
  const enPause = paused(viewDate);

  const meals = mealsOf(viewDate).map((m) => {
    if (m.id === 'gouter' && gouterSaute(viewDate)) {
      const g = gouterPart();
      return `<section class="card repas vide saute"><div class="repas-tete"><h3>${m.label}</h3>
        <label class="coche"><input type="checkbox" data-action="gouter-toggle"> Goûter aujourd’hui</label></div>
        <p class="small muted">Pas de goûter aujourd’hui : ${g.kcal ? `+${fmt(Math.round(g.kcal / 2))} kcal et +${fmt(Math.ceil(g.p / 2))} g de protéines au midi et au soir.` : 'sa part va au midi et au soir.'}</p></section>`;
    }
    const items = day.meals[m.id] || [];
    const sum = E.sumItems(items, foods);
    const tpl = templateFor(m.id);
    let quota = '';
    if (enPause) quota = '';
    else if (m.composable) {
      const qq = q[m.id];
      quota = ` / ${fmt(qq.propose ?? qq.kcal)}${qq.cheat ? ' · repas libre' : ''}`;
    } else if (tpl) quota = ` / ${fmt(E.sumItems(tpl.items, foods).kcal)}`;
    const actions = [];
    if (!items.length && tpl) actions.push(`<button class="btn-primaire" data-action="add-template" data-meal="${m.id}">+ ${esc(tpl.name)}</button>`);
    if (m.composable && !enPause) actions.push(`<a class="btn ${items.length ? '' : 'btn-primaire'}" href="#composer" data-action="go-composer" data-meal="${m.id}">Composer</a>`);
    actions.push(`<button data-action="open-add" data-meal="${m.id}">+ Aliment</button>`);
    const same = tpl && JSON.stringify(items.map((x) => [x.foodId, x.grams])) === JSON.stringify(tpl.items.map((x) => [x.foodId, x.grams]));
    if (!m.composable && m.id !== 'extra' && items.length && !same) actions.push(`<button class="btn-lien small" data-action="save-template" data-meal="${m.id}">En faire mon repas type</button>`);
    const favs = m.id === 'extra' ? favorites('extra', viewDate).slice(0, 4).map((f) =>
      `<button class="chip" data-action="quick-add" data-meal="extra" data-food="${f.id}">+ ${esc(f.unit ? '1 ' + f.unit.label : '')} ${esc(f.name)}</button>`).join('') : '';
    const qn = m.composable && !enPause ? q[m.id] : null;
    const note = qn?.propose && !items.length ? `<p class="small ecart">${ecartTexte(qn, true)}. ${m.label} calé sur ${fmt(qn.propose)} kcal au lieu de ${fmt(qn.kcal)}, pour rester dans ta journée.</p>` : '';
    return `<section class="card repas ${items.length ? 'rempli' : 'vide'}">
      <div class="repas-tete"><h3>${m.label}</h3><span class="num muted">${fmt(sum.kcal)}${quota} kcal · ${fmt(sum.p)} g P</span></div>
      ${m.id === 'gouter' ? '<label class="coche"><input type="checkbox" data-action="gouter-toggle" checked> Goûter aujourd’hui</label>' : ''}
      ${note}<ul class="items">${items.map((it, i) => itemLine(it, m.id, i)).join('')}</ul>
      ${favs ? `<div class="actions">${favs}</div>` : ''}<div class="actions">${actions.join('')}</div></section>`;
  }).join('');

  if (enPause) {
    app.innerHTML = `
    <div class="head"><div><p class="legende">En pause</p><h1>${esc(dateLabel(viewDate))}</h1></div>
      <div class="daynav"><button data-action="day" data-d="-1" aria-label="Jour précédent">‹</button><button data-action="day" data-d="1" aria-label="Jour suivant">›</button></div></div>
    ${S.restoreOffer ? restoreBanner() : ''}${departCard()}
    ${viewDate <= St.today() && S.pause.fin >= St.today() ? pauseCard() : ''}
    <details class="card"${tot.kcal ? ' open' : ''}><summary>Noter un repas quand même</summary>${meals}</details>`;
    return;
  }

  app.innerHTML = `
  <div class="head"><div><p class="legende">${t.cheat ? 'Jour de repas libre' : day.type === 'on' ? 'Jour de séance' : day.type === 'off' ? 'Jour de repos' : 'Type de jour à choisir'}</p><h1>${esc(dateLabel(viewDate))}</h1></div>
    <div class="daynav"><button data-action="day" data-d="-1" aria-label="Jour précédent">‹</button><button data-action="day" data-d="1" aria-label="Jour suivant">›</button></div></div>
  ${S.restoreOffer ? restoreBanner() : ''}${departCard()}
  ${rem.length ? `<div class="rappel"><ul>${rem.map(([b, txt, btn]) => `<li><b>${esc(b)}</b> · ${esc(txt)}${btn ? ` ${btn}` : ''}</li>`).join('')}</ul></div>` : ''}
  <section class="card${day.type ? '' : ' alerte'}"><div class="row between"><span>Séance ce matin ?</span>
    <div class="segment"><button class="${day.type === 'on' ? 'on' : ''}" data-action="set-type" data-type="on">Oui</button><button class="${day.type === 'off' ? 'on' : ''}" data-action="set-type" data-type="off">Non</button></div></div>
    ${day.seance ? `<p class="small muted" style="margin:8px 0 0">⌚ Montre : séance de ${fmt(day.seance.minutes)} min${day.seance.kcal ? ` · ${fmt(day.seance.kcal)} kcal` : ''}${day.typeSource === 'montre' && day.type === 'on' ? ' · jour passé en séance tout seul (touche « Non » si c’est faux)' : day.type === 'off' ? ' · tu as répondu « Non » : touche « Oui » si c’était bien une séance' : ''}.</p>` : ''}</section>
  <section class="card"><div class="jauge">${ring(tot.kcal, t.kcal)}
    <div><div class="grand num ${rest < 0 ? 'ecart' : ''}">${fmt(Math.abs(rest))}</div><div class="legende">${rest >= 0 ? 'kcal restantes' : 'kcal de trop'} sur ${fmt(t.kcal)}</div>
    ${t.smoothing ? `<div class="small muted">−${fmt(t.smoothing)} kcal : ${t.smoothingWhy}</div>` : ''}</div></div>
    ${macroBar('Protéines', tot.p, t.protein)}${macroBar('Glucides', tot.g, t.carbs)}${macroBar('Lipides', tot.l, t.fat)}${macroBar('Fibres', tot.f, 30, 'g', true)}
  </section>
  ${balanceCard(viewDate)}
  ${weekCard(viewDate)}
  ${meals}
  <section class="card"><h3>Ce soir</h3><p class="legende">${Montre.Health ? 'Lu sur ta Garmin via Health Connect.' : 'Lu sur la montre, chaque soir.'}</p>
    ${Montre.Health ? '<button class="btn-plein" style="margin-bottom:12px" data-action="montre">⌚ Remplir depuis la montre</button>' : ''}
    <div class="grille3">
      <div class="champ"><label for="steps">Pas</label><input id="steps" inputmode="numeric" data-bind="steps" value="${day.steps ?? ''}"></div>
      <div class="champ"><label for="active">Cal. actives</label><input id="active" inputmode="numeric" data-bind="activeKcal" value="${day.activeKcal ?? ''}"></div>
      <div class="champ"><label for="sleep">Sommeil (h)</label><input id="sleep" inputmode="decimal" data-bind="sleep" value="${day.sleep ?? ''}"></div>
    </div>
    <label class="row" style="margin-top:12px;font-size:14px;color:var(--velin)"><input type="checkbox" style="width:auto" data-bind="done" ${day.done ? 'checked' : ''}> Journée saisie en entier (sert au recalage)</label>
  </section>
  ${overshootCard(day, rest)}`;
}

// ---------- Écran Repas (constructeur) ----------

// Huile d'olive ajoutée d'office à chaque repas composé, pour ne pas l'oublier.
function withOil(items) {
  const n = S.profile.huileRepas ?? 5;
  if (!(n > 0) || items.some((i) => i.foodId === 'huile_olive')) return items;
  return [...items, { foodId: 'huile_olive', grams: Math.round(n * S.profile.sprayGrams * 10) / 10, sprays: n, locked: true }];
}

const CAT_TAG = {
  proteine: ['Protéine', '#F08A45'], feculent: ['Féculent', '#D9B27C'], legume: ['Légume', '#8DB77A'],
  gras: ['Gras', '#E0C35A'], laitier: ['Laitier', '#A9C4D9'], fruit: ['Fruit', '#D98AA0'], boisson: ['Boisson', '#8A8279'], autre: ['Autre', '#8A8279'], cheat: ['Cheat meal', '#D9A441'],
};
const STEP = { proteine: 10, feculent: 10, legume: 25, laitier: 10, fruit: 10, gras: 5, boisson: 50, autre: 5, cheat: 100 };

function composerState() {
  if (!S.draft || S.draft.date !== viewDate) {
    S.draft = { date: viewDate, meal: S.draft?.meal || 'midi', items: withOil([]) };
    reprendreRepas(S.draft);
  }
  return S.draft;
}

// Repas déjà noté : le compositeur repart de ce qui a été mangé, chaque aliment dans son mode
// (« Auto » s'il était calculé, « Fixé » sinon), pour ajouter un ingrédient oublié sans tout refaire.
function reprendreRepas(d) {
  const noted = St.getDay(S, d.date).meals[d.meal] || [];
  d.items = noted.length ? noted.map(({ auto, ...i }) => (auto ? i : { ...i, locked: true })) : withOil([]);
  d.repris = noted.length > 0;
}

// Tout ce qui compte hors du repas composé : ce qui est noté, plus les repas fixes prévus mais pas encore notés.
function restOfDay(date, mealId) {
  const day = St.getDay(S, date);
  const items = [], reserved = [], keep = [];
  const cheat = cheatOn(date), quotas = quotasFor(date);
  for (const m of mealsOf(date)) {
    if (m.id === mealId || (m.id === 'gouter' && gouterSaute(date))) continue;
    const list = day.meals[m.id] || [];
    if (list.length) items.push(...list);
    else if (cheat && cheat.meal === m.id) keep.push({ label: `${m.label} (repas libre)`, kcal: cheat.kcal, p: cheat.kcal * 0.12 / 4, l: cheat.kcal * 0.35 / 9 });
    else if (m.composable) keep.push({ label: m.label, kcal: quotas[m.id].kcal, p: quotas[m.id].protein, l: quotas[m.id].kcal * 0.25 / 9 });
    else if (templateFor(m.id)) {
      const tpl = templateFor(m.id).items;
      items.push(...tpl);
      reserved.push({ label: m.label, kcal: Math.round(E.sumItems(tpl, foods).kcal) });
    }
  }
  // Repas libre ou grand repas pas encore notés : leur part est gardée.
  const eaten = E.sumItems(items, foods);
  for (const k of keep) { eaten.kcal += k.kcal; eaten.p += k.p; eaten.l += k.l; reserved.push({ label: k.label, kcal: Math.round(k.kcal) }); }
  return { eaten, reserved };
}

function composerQuota(d) {
  const q = quotasFor(d.date)[d.meal];
  if (d.rest && !q.cheat) {
    const { eaten, reserved } = restOfDay(d.date, d.meal);
    return { ...E.restQuota(targetsFor(d.date), eaten, S.profile), rest: true, reserved };
  }
  return { kcal: q.propose ?? q.kcal, protein: q.protein, base: q.kcal, ecart: q.ecart, from: q.from, cheat: q.cheat };
}

function solveDraft() {
  const d = composerState();
  if (!d.items.length) return null;
  const r = E.solveMeal(d.items, composerQuota(d), foods, { sprayGrams: S.profile.sprayGrams });
  d.items = r.items;
  persist();
  return r;
}

function repasTabs() {
  const tab = S.repasTab || 'composer';
  const n = shoppingLines().length;
  return `<div class="head"><div><p class="legende">${esc(dateLabel(viewDate))} · ${dayType(viewDate) === 'on' ? 'jour de séance' : 'jour de repos'}</p><h1>Repas</h1></div></div>
  <div class="segment onglets" style="margin-bottom:12px">${[['composer', 'Composer'], ['idees', 'Idées'], ['courses', `Courses${n ? ' · ' + n : ''}`]]
    .map(([id, l]) => `<button class="${tab === id ? 'on' : ''}" data-action="r-tab" data-tab="${id}">${l}</button>`).join('')}</div>`;
}

function renderRepas() {
  const tab = S.repasTab || 'composer';
  if (tab === 'idees') return renderIdees();
  if (tab === 'courses') return renderCourses();
  return renderComposer();
}

function renderComposer() {
  const d = composerState();
  const quota = composerQuota(d);
  const r = d.items.length ? E.solveMeal(d.items, quota, foods, { sprayGrams: S.profile.sprayGrams }) : null;
  if (r) d.items = r.items;
  const tot = r ? r.totals : { kcal: 0, p: 0, g: 0, l: 0 };
  const habit = habitualMeals(d.meal);
  const equiv = starchEquivalence(dayType(d.date), d.meal);
  const lines = d.items.map((it, i) => {
    const f = foods[it.foodId];
    const n = E.nutrients(f, it.grams);
    const raw = E.rawGrams(f, it.grams);
    const tag = CAT_TAG[f.cat] || CAT_TAG.autre;
    const extra = raw && f.ratio !== 1 && !it.sprays ? ` · ≈ ${fmt(raw)} g cru` : '';
    const fatHint = it.fatAdd ? ` · <span class="ecart">+${it.sprays != null ? `${fmt(Math.round(it.fatAdd / S.profile.sprayGrams))} pulv.` : `${fmt(it.fatAdd)} g`} pour les lipides</span>` : '';
    const unitHint = !it.sprays && f.unit && f.unit.grams >= 20 && it.grams ? ` · ${fmt(it.grams / f.unit.grams, 1)} ${esc(f.unit.label)}` : '';
    const field = it.sprays != null
      ? `<input inputmode="numeric" aria-label="Pulvérisations" data-action="sprays" data-idx="${i}" value="${fmt(it.sprays)}"><span class="unite">pulv.</span>`
      : `<input inputmode="decimal" aria-label="Grammes" data-action="grams" data-idx="${i}" value="${fmt(it.grams)}"><span class="unite">g</span>`;
    return `<div class="ligne-c ${it.locked ? 'fixe' : ''}">
      <div class="lc-info"><div class="lc-nom">${esc(f.name.split(' (')[0])} <span class="tag" style="--tag:${tag[1]}">${tag[0]}</span></div>
        <div class="small muted num">${fmt(n.kcal)} kcal · ${fmt(n.p)} g P${extra}${unitHint}${fatHint}</div></div>
      <div class="lc-ctrl">
        <div class="stepper"><button data-action="c-step" data-idx="${i}" data-dir="-1" aria-label="Moins">−</button>${field}<button data-action="c-step" data-idx="${i}" data-dir="1" aria-label="Plus">+</button></div>
        <button class="mode ${it.locked ? 'on' : ''}" data-action="lock" data-idx="${i}" aria-label="${it.locked ? 'Quantité fixée, toucher pour la laisser calculer' : 'Quantité calculée, toucher pour la fixer'}">${it.locked ? '🔒 Fixé' : 'Auto'}</button>
        <button class="retirer" data-action="c-remove" data-idx="${i}" aria-label="Retirer ${esc(f.name)}">×</button>
      </div></div>`;
  }).join('');
  const delta = r ? Math.round(r.delta) : 0;
  const starches = Object.values(foods).filter((f) => f.cat === 'feculent').slice(0, 14);
  const kOk = r && Math.abs(delta) <= 20, pOk = tot.p >= quota.protein - 2;
  const barre = (val, max, etat) => `<div class="barre-c"><i class="${etat}" style="width:${Math.min(100, max ? (val / max) * 100 : 0)}%"></i></div>`;
  const kEtat = !r ? '' : kOk ? 'ok' : delta > 0 ? 'trop' : 'manque';
  const onlyOil = d.items.every((i) => i.foodId === 'huile_olive');
  const restNote = !quota.rest ? '' : `<p class="small ${quota.clamped ? 'ecart' : 'muted'}">Calé sur le reste de ta journée : ${fmt(quota.raw)} kcal et ${fmt(quota.protein)} g de protéines${quota.fatMin ? `, au moins ${fmt(quota.fatMin)} g de lipides` : ''}.`
    + (quota.reserved.length ? ` Place gardée pour ce qui n’est pas encore noté : ${quota.reserved.map((x) => `${esc(x.label)} ${fmt(x.kcal)} kcal`).join(', ')}.` : '')
    + (quota.clamped === 'bas' ? ` Il reste moins de ${E.REST_MIN} kcal : repas minimum de ${E.REST_MIN} kcal, tu dépasses un peu.` : '')
    + (quota.clamped === 'haut' ? ` Il reste plus de ${fmt(E.REST_MAX)} kcal : repas plafonné, as-tu tout noté ?` : '') + '</p>'
    + (r && quota.fatMin && tot.l < quota.fatMin - 1 ? '<p class="small ecart">Lipides encore courts : ajoute un aliment gras (œuf, avocat, fromage, saumon, oléagineux).</p>' : '');
  const restBox = quotasFor(d.date)[d.meal].cheat ? '' : `<button class="case-reste ${d.rest ? 'on' : ''}" role="checkbox" aria-checked="${!!d.rest}" data-action="c-rest"><span class="boite">${d.rest ? '✓' : ''}</span>Consommer les calories restantes</button>`;
  app.innerHTML = `${repasTabs()}
  <section class="card resume-c">
    <div class="row between"><div class="segment"><button class="${d.meal === 'midi' ? 'on' : ''}" data-action="c-meal" data-meal="midi">Midi</button><button class="${d.meal === 'soir' ? 'on' : ''}" data-action="c-meal" data-meal="soir">Soir</button></div>
      ${r && !onlyOil ? `<span class="etat ${kOk && pOk ? 'ok' : 'ecart'}">${kOk && pOk ? '✓ Repas calé' : !kOk ? `${delta > 0 ? '+' : ''}${fmt(delta)} kcal` : 'Protéines courtes'}</span>` : ''}</div>
    ${restBox}
    <div class="jauge-c"><div class="row between"><span>Calories</span><span class="num"><b>${fmt(tot.kcal)}</b> / ${fmt(quota.kcal)} kcal</span></div>${barre(tot.kcal, quota.kcal, kEtat)}</div>
    <div class="jauge-c"><div class="row between"><span>Protéines</span><span class="num"><b>${fmt(tot.p)}</b> / ${fmt(quota.protein)} g</span></div>${barre(tot.p, quota.protein, !r ? '' : pOk ? 'ok' : 'manque')}</div>
    <div class="small muted num" style="margin-top:6px">Glucides ${fmt(tot.g)} g · Lipides ${fmt(tot.l)} g</div>
    ${quota.cheat ? '<p class="small">Repas libre prévu : quota élargi.</p>' : ''}
    ${restNote}
    ${quota.ecart && !quota.rest ? `<p class="small ecart">Calé sur ta journée : ${ecartTexte(quota, false)} (quota de base ${fmt(quota.base)}).</p>` : ''}
    ${r && !kOk && !onlyOil ? `<p class="small ecart">${delta > 0 ? 'Trop' : 'Pas assez'} : passe un aliment en « Auto » ou ajoute un féculent.</p>` : ''}
    ${r && !pOk && !onlyOil ? '<p class="small ecart">Ajoute ou augmente une protéine.</p>' : ''}
  </section>
  ${habit.length ? `<section class="card"><p class="legende">Tes repas habituels</p><div class="actions">${habit.map((h, i) => `<button class="chip" data-action="c-habit" data-i="${i}">${esc(h.label)}</button>`).join('')}</div></section>` : ''}
  <section class="card">
    <p class="small muted" style="margin:0 0 4px">Ajoute tes aliments : l’appli calcule les quantités en « Auto ». « Fixé » garde la tienne.</p>
    ${onlyOil ? '<p class="muted">Ajoute une protéine, un féculent et un légume, ou pars d’une idée. L’huile de cuisson est déjà comptée ; mets 0 si tu n’en utilises pas.</p>' : ''}${lines}
    <button class="btn-ajout btn-plein" data-action="open-add" data-meal="${d.meal}" data-mode="composer">+ Ajouter un aliment</button>
    <div class="actions secondaires">${d.items.length ? `<button class="btn-lien" data-action="c-assiette">Assiette du programme</button><button class="btn-lien" data-action="c-save-idea">Garder en idée</button><button class="btn-lien" data-action="c-clear">Vider</button>` : ''}<button class="btn-lien" data-action="r-tab" data-tab="idees">Voir les idées</button></div>
    ${d.repris ? '<p class="small muted" style="margin-top:10px">Repris de ce que tu as noté : ajoute ce qui manque, les aliments en « Auto » s’adaptent. Puis valide pour mettre le repas à jour.</p>' : ''}
    ${r && !onlyOil ? `<button class="btn-primaire btn-plein" style="margin-top:14px" data-action="c-eat">${d.repris ? 'Mettre à jour le repas' : 'J’ai mangé ça'}</button>` : ''}
  </section>
  <details class="card"><summary>Équivalences féculents du programme · ${equiv} kcal</summary>
    <p class="small muted">Assiette du programme : 150 g de viande ou poisson cru, 300 g de légumes, et l’une de ces portions de féculents.</p>
    <table class="liste">${starches.map((f) => `<tr><td>${esc(f.name)}</td><td class="num">${fmt(round5(equiv / f.k * 100))} g</td></tr>`).join('')}</table></details>`;
}

function ideaList() {
  return [...(S.recipes || []).map((x) => ({ ...x, mine: true })), ...IDEAS];
}

let ideaTag = '';

function renderIdees() {
  const fridge = new Set(S.fridge || []);
  const all = ideaList().filter((i) => !ideaTag || (i.tags || []).includes(ideaTag));
  const ingredients = [...new Set(all.flatMap((i) => i.foods))].filter((id) => foods[id])
    .sort((a, b) => (CORE.indexOf(foods[a].cat) - CORE.indexOf(foods[b].cat)) || foods[a].name.localeCompare(foods[b].name));
  const ranked = all.map((i) => {
    const missing = i.foods.filter((id) => !fridge.has(id));
    return { ...i, missing, cover: 1 - missing.length / i.foods.length };
  }).sort((a, b) => (fridge.size ? b.cover - a.cover : 0) || (b.mine ? 1 : 0) - (a.mine ? 1 : 0));
  const planned = new Map((S.shopping?.plans || []).map((p) => [p.ideaId, p.portions]));
  app.innerHTML = `${repasTabs()}
  <details class="card" ${fridge.size ? '' : 'open'}><summary>Ce que j’ai sous la main${fridge.size ? ` · ${fridge.size}` : ''}</summary>
    <p class="small muted">Coche ce qu’il y a dans le frigo et les placards : les idées faisables remontent en premier.</p>
    <div class="actions">${ingredients.map((id) => `<button class="chip ${fridge.has(id) ? 'on' : ''}" data-action="fridge" data-food="${id}">${esc(foods[id].name.split(' (')[0])}</button>`).join('')}</div>
    ${fridge.size ? '<button class="btn-lien small" data-action="fridge-clear">Tout décocher</button>' : ''}</details>
  <div class="actions filtres">${[['', `Tout (${ideaList().length})`], ...IDEA_TAGS].map(([t, label]) => `<button class="chip ${ideaTag === t ? 'on' : ''}" data-action="idea-tag" data-tag="${t}">${label}</button>`).join('')}</div>
  ${ranked.map((i) => `<section class="card">
    <div class="idee-haut${photoSrc(i.id) ? ' avec-photo' : ''}"><div>
    <div class="repas-tete"><h3>${esc(i.name)}</h3>${i.mine ? '<span class="small muted">mon menu</span>' : ''}</div>
    ${i.steps ? `<p class="small muted">${esc(i.steps)}</p>` : ''}</div>
    ${photoSrc(i.id) ? `<img class="idee-photo" src="${photoSrc(i.id)}" alt="" loading="lazy" decoding="async" width="320" height="240">` : ''}</div>
    <p class="small">${i.foods.map((id) => `<span class="${fridge.size && !fridge.has(id) ? 'ecart' : ''}">${esc(foods[id]?.name.split(' (')[0] || id)}</span>`).join(' · ')}${i.fixed?.length ? ` · ${i.fixed.map((x) => esc(foods[x.foodId]?.name.split(' (')[0])).join(' · ')}` : ''}</p>
    ${fridge.size && i.missing.length ? `<p class="small ecart">Il te manque : ${i.missing.map((id) => esc(foods[id]?.name.split(' (')[0])).join(', ')}</p>` : ''}
    <div class="actions"><button class="btn-primaire" data-action="idea-compose" data-id="${i.id}">Composer</button>
      <button data-action="idea-shop" data-id="${i.id}">+ Courses${planned.get(i.id) ? ` (${planned.get(i.id)})` : ''}</button>
      ${i.mine ? `<button class="btn-lien" data-action="idea-del" data-id="${i.id}">Supprimer</button>` : ''}</div></section>`).join('')}`;
}

// Quantités d'une idée pour une portion, calculées sur un quota moyen.
function ideaPortion(idea) {
  const p = S.profile;
  const q = E.mealQuotas(E.dailyTargets(p, 'off', viewDate), 'off', fixedFor(viewDate), p).midi;
  const items = [...idea.foods.map((id) => ({ foodId: id, grams: 0 })), ...(idea.fixed || []).map((x) => ({ ...x, locked: true }))];
  return E.solveMeal(items, q, foods).items;
}

function shoppingLines() {
  const sh = S.shopping || { plans: [], extra: [], checked: [] };
  const agg = {};
  const add = (foodId, grams) => { if (foods[foodId] && grams > 0) agg[foodId] = (agg[foodId] || 0) + grams; };
  for (const pl of sh.plans) {
    const idea = ideaList().find((i) => i.id === pl.ideaId);
    if (!idea) continue;
    for (const it of ideaPortion(idea)) {
      const f = foods[it.foodId];
      add(it.foodId, (f.ratio ? it.grams / f.ratio : it.grams) * pl.portions);
    }
  }
  for (const x of sh.extra) add(x.foodId, x.grams);
  return Object.entries(agg).map(([foodId, grams]) => ({ foodId, grams }));
}

function qtyLabel(f, grams) {
  const g = grams >= 1000 ? `${fmt(grams / 1000, 2)} kg` : `${fmt(round5(grams))} g`;
  const n = f.unit ? Math.ceil(grams / f.unit.grams) : 0;
  const lab = f.unit && n > 1 && !/\s|s$|x$/.test(f.unit.label) ? f.unit.label + 's' : f.unit?.label;
  const u = f.unit && !f.unit.spray && grams >= f.unit.grams * 0.75 ? ` · ≈ ${fmt(n)} ${esc(lab)}` : '';
  return g + u + (f.ratio && f.ratio !== 1 ? ' (cru)' : '');
}

function renderCourses() {
  const sh = S.shopping || { plans: [], extra: [], checked: [] };
  const lines = shoppingLines();
  const checked = new Set(sh.checked);
  const byCat = {};
  for (const l of lines) (byCat[foods[l.foodId].cat] ||= []).push(l);
  const plans = sh.plans.map((p) => ({ ...p, idea: ideaList().find((i) => i.id === p.ideaId) })).filter((p) => p.idea);
  app.innerHTML = `${repasTabs()}
  <section class="card"><h3>Repas prévus</h3>
    ${plans.length ? plans.map((p) => `<div class="row between" style="padding:6px 0;border-top:1px solid var(--ligne)"><span>${esc(p.idea.name)}</span>
      <span class="row"><button class="chip" data-action="plan-dec" data-id="${p.ideaId}" aria-label="Une portion de moins">−</button><span class="num">${p.portions}</span><button class="chip" data-action="idea-shop" data-id="${p.ideaId}" aria-label="Une portion de plus">+</button></span></div>`).join('')
      : '<p class="small muted">Ajoute des repas depuis l’onglet Idées : la liste se calcule toute seule, aux grammes près.</p>'}
    <div class="actions"><button data-action="r-tab" data-tab="idees">Choisir des idées</button><button data-action="shop-templates">+ Mes repas types · 7 jours</button><button data-action="open-add" data-meal="extra" data-mode="courses">+ Article</button></div></section>
  ${lines.length ? Object.keys(CATEGORIES).filter((c) => byCat[c]).map((c) => `<section class="card"><h3>${CATEGORIES[c]}</h3>
    <ul class="items">${byCat[c].sort((a, b) => foods[a.foodId].name.localeCompare(foods[b.foodId].name)).map((l) => {
      const f = foods[l.foodId];
      const on = checked.has(l.foodId);
      return `<li style="${on ? 'opacity:.45;text-decoration:line-through' : ''}"><label class="row grow" style="margin:0;color:var(--velin);font-size:14px"><input type="checkbox" style="width:auto" data-action="shop-check" data-food="${l.foodId}" ${on ? 'checked' : ''}><span class="nom">${esc(f.name.replace(/ \((cru|crue|cuit|cuite|cuits|cuites)\)/, ''))}</span></label><span class="num muted">${qtyLabel(f, l.grams)}</span></li>`;
    }).join('')}</ul></section>`).join('') + '<button class="btn-danger btn-plein" style="margin-top:12px" data-action="shop-clear">Vider la liste</button>' : ''}`;
}

// ---------- Écran Corps ----------

function lineChart(points, avg, { h = 150, unit = 'kg', water = new Set() } = {}) {
  if (points.length < 2) return '<p class="small muted">Le graphique apparaît à partir de 2 mesures.</p>';
  const W = 340, H = h, pad = 26;
  const xs = points.map((p) => ord(p.date));
  const all = [...points.map((p) => p.value), ...avg.map((p) => p.value)];
  const min = Math.min(...all) - 0.3, max = Math.max(...all) + 0.3;
  const x = (o) => pad + ((o - xs[0]) / Math.max(1, xs[xs.length - 1] - xs[0])) * (W - pad - 8);
  const y = (v) => 8 + (1 - (v - min) / (max - min)) * (H - pad - 8);
  const path = avg.map((p, i) => `${i ? 'L' : 'M'}${x(ord(p.date)).toFixed(1)},${y(p.value).toFixed(1)}`).join('');
  return `<div class="graph"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Évolution en ${unit}">
    <line x1="${pad}" y1="${H - pad + 4}" x2="${W}" y2="${H - pad + 4}" stroke="#2A2622"/>
    ${points.map((p) => water.has(p.date)
      ? `<circle cx="${x(ord(p.date)).toFixed(1)}" cy="${y(p.value).toFixed(1)}" r="3.2" fill="none" stroke="#8A8279" stroke-width="1.3" stroke-dasharray="2 1.5"/>`
      : `<circle cx="${x(ord(p.date)).toFixed(1)}" cy="${y(p.value).toFixed(1)}" r="2.6" fill="#8A8279"/>`).join('')}
    <path d="${path}" fill="none" stroke="#F08A45" stroke-width="2"/>
    <text x="0" y="${y(max - 0.3) + 4}">${fmt(max - 0.3, 1)}</text><text x="0" y="${y(min + 0.3) + 4}">${fmt(min + 0.3, 1)}</text>
    <text x="${pad}" y="${H - 4}">${shortDay(points[0].date)} ${points[0].date.slice(8)}/${points[0].date.slice(5, 7)}</text>
    <text x="${W - 60}" y="${H - 4}">${points[points.length - 1].date.slice(8)}/${points[points.length - 1].date.slice(5, 7)}</text>
  </svg><p class="small muted">Points : pesées · trait : moyenne sur 7 jours${points.some((p) => water.has(p.date)) ? ' · ○ pesée d’après un écart : de l’eau, hors moyenne et hors calcul' : ''}</p></div>`;
}

// Recompo : ce qui compte, c'est le gras en kg qui baisse et le muscle en kg qui tient, pas le poids.
// On compare la moyenne des 3 dernières pesées complètes à celle des 3 premières (la balance à impédance bouge de ±0,5 kg d'un jour à l'autre).
// Sans masse musculaire (balance de la maison), on suit la masse maigre : poids − gras.
function compoTrend(w) {
  const mus = w.filter((p) => p.fat && p.muscleKg);
  const full = mus.length >= 2 ? mus : w.filter((p) => p.fat);
  const lean = full === mus ? (p) => p.muscleKg : (p) => p.value * (1 - p.fat / 100);
  const leanLabel = full === mus ? 'muscle' : 'masse maigre';
  if (full.length < 2) return '<p class="small muted">Gras et muscle en kg : l’évolution s’affichera dès la 2ᵉ pesée complète.</p>';
  const n = Math.min(3, Math.floor(full.length / 2));
  const mean = (arr, f) => arr.reduce((s, p) => s + f(p), 0) / arr.length;
  const a = full.slice(0, n), b = full.slice(-n);
  const dF = mean(b, (p) => p.value * p.fat / 100) - mean(a, (p) => p.value * p.fat / 100);
  const dM = mean(b, lean) - mean(a, lean);
  const sg = (x) => (x > 0 ? '+' : x < 0 ? '−' : '') + fmt(Math.abs(x), 1);
  const bruit = Math.abs(dF) < 0.5 && Math.abs(dM) < 0.5;
  return `<p class="num" style="margin-top:8px">Depuis ${esc(dateWith(full[0].date, 'le'))} : gras <span class="${dF <= 0 ? '' : 'ecart'}">${sg(dF)} kg</span> · ${leanLabel} <span class="${dM >= -0.3 ? '' : 'ecart'}">${sg(dM)} kg</span></p>
    <p class="small muted">${bruit ? 'Moins de 0,5 kg d’écart : c’est la marge de la balance, rien à conclure encore.' : `Moyenne de tes ${n} premières et ${n} dernières pesées complètes.`}</p>`;
}

// % de gras : la valeur d'une balance à impédance est approximative, mais sa tendance est fiable
// quand on se pèse toujours dans les mêmes conditions. Comparé à la première semaine de la sèche en cours.
function fatCard(ws, water) {
  const ph = E.phaseAt(S.profile, St.today());
  const depuis = ph.type === 'seche' && ph.debut && ph.debut <= St.today() ? ph.debut : null;
  const fp = E.fatProgress(ws.filter((p) => ord(p.date) > ord(St.today()) - 90), depuis, water);
  if (!fp) return '<section class="card"><h3>Masse grasse</h3><p class="small muted">La courbe apparaît dès 2 pesées avec le % de gras.</p></section>';
  const d = fp.delta, sg = (d > 0 ? '+' : d < 0 ? '−' : '') + fmt(Math.abs(d), 1);
  const debutSeche = depuis && ord(fp.from) - ord(depuis) <= 3;
  return `<section class="card"><h3>Masse grasse</h3>
    <p class="num" style="margin-top:4px"><b>${fmt(fp.now, 1)} %</b>${fp.mature ? ` · <span class="${d <= 0 ? '' : 'ecart'}">${sg} point${Math.abs(d) >= 2 ? 's' : ''}</span> depuis ${esc(dateWith(fp.from, 'le'))}${debutSeche ? ' (début de la sèche)' : ''}` : ''}</p>
    ${lineChart(fp.pts, fp.avg, { unit: '%' })}
    <p class="small muted">${fp.mature ? (Math.abs(d) < 0.5 ? 'Moins d’un demi-point : c’est encore la marge de la balance, rien à conclure.' : 'Moyenne sur 7 jours, comparée à ta première semaine.') : 'La comparaison démarre après une semaine de pesées.'}</p></section>`;
}

const scaleTag = (p) => (E.scaleOf(p) === 'basicfit' ? ' <span class="small muted">· Basic-Fit</span>' : p.source === 'hc' ? ' <span class="small muted">· auto</span>' : ' <span class="small muted">· manuel</span>');

function renderCorps() {
  const w = [...S.weights].sort((a, b) => a.date.localeCompare(b.date));
  const ref = E.refWeights(w), mixed = ref.length < w.length;
  const recent = ref.filter((p) => ord(p.date) > ord(St.today()) - 90);
  const water = waterSet();
  const avg = E.movingAverage(recent.filter((p) => !water.has(p.date)));
  const lastM = w.filter((p) => E.scaleOf(p) === 'maison').at(-1);
  const waist = [...S.waist].sort((a, b) => a.date.localeCompare(b.date));
  const first = waist[0], last = waist[waist.length - 1];
  app.innerHTML = `
  <div class="head"><div><p class="legende">Pesée et mensurations</p><h1>Corps</h1></div></div>
  <section class="card"><h3>Pesée du matin</h3>${Montre.Health ? `<p class="legende">À jeun, sur la balance de la maison : Forge lit le poids tout seul dans Health Connect.</p>
    <p class="small muted" style="margin-top:6px">${S.pesesAuto ? `✓ Lecture automatique à chaque ouverture${lastM ? ` · dernière pesée ${esc(dateWith(lastM.date, 'le'))} : ${fmt(lastM.value, 2)} kg${lastM.fat ? `, ${fmt(lastM.fat, 1)} % de gras` : ''}` : ''}.` : 'Touche le bouton une fois pour autoriser la lecture : ensuite, plus rien à saisir.'}</p>
    <button class="btn-plein" style="margin-top:10px" data-action="pesees">${S.pesesAuto ? 'Relire les pesées' : 'Activer la lecture des pesées'}</button>` : '<p class="legende">Dans l’appli Android, les pesées arrivent toutes seules depuis Health Connect.</p>'}
    <details style="margin-top:12px"><summary class="small muted">Saisie manuelle (secours)</summary>
      <div class="grille2" style="margin-top:10px">
        <div><label for="w-date">Date</label><input type="date" id="w-date" value="${St.today()}"></div>
        <div><label for="w-kg">Poids (kg)</label><input id="w-kg" inputmode="decimal" placeholder="69,0"></div>
        <div><label for="w-fat">Masse grasse (%)</label><input id="w-fat" inputmode="decimal" placeholder="facultatif"></div>
      </div>
      <button class="btn-primaire btn-plein" style="margin-top:12px" data-action="save-weight">Enregistrer</button>
      <p class="small muted">Pour un jour où la balance n’a pas synchronisé : même balance, à jeun. Une pesée automatique du même jour la remplace.</p></details></section>
  <section class="card"><h3>Poids</h3>${lineChart(recent, avg, { water })}${mixed ? '<p class="small muted">Courbe et calculs : balance de la maison seulement. Les pesées Basic-Fit n’ont pas le même zéro, elles restent dans l’historique.</p>' : ''}${compoTrend(ref)}
    <table class="liste">${w.slice(-6).reverse().map((p) => `<tr><td>${esc(dateLabel(p.date))}</td><td class="num">${fmt(p.value, E.scaleOf(p) === 'maison' ? 2 : 1)} kg${scaleTag(p)}${water.has(p.date) ? ' <span class="small muted">· eau</span>' : ''}${p.fat ? ` · MG ${fmt(p.fat, 1)} % (${fmt(p.value * p.fat / 100, 1)} kg)` : ''}${p.muscleKg ? ` · M ${fmt(p.muscleKg, 1)} kg` : p.muscle ? ` · M ${fmt(p.muscle, 1)} %` : ''}${p.water ? ` · eau ${fmt(p.water, 1)} %` : ''}</td><td><button class="x btn-lien" data-action="del-weight" data-date="${esc(p.date)}" aria-label="Supprimer">×</button></td></tr>`).join('')}</table></section>
  ${fatCard(ref, water)}
  <section class="card"><h3>Tour de taille</h3><p class="legende">Le lundi, à jeun, au nombril, ventre relâché.</p>
    ${first ? `<p class="num">${fmt(last.value, 1)} cm${waist.length > 1 ? ` · <span class="${last.value <= first.value ? '' : 'ecart'}">${last.value - first.value > 0 ? '+' : ''}${fmt(last.value - first.value, 1)} cm depuis le départ</span>` : ' · mesure de départ'}</p>` : '<p class="ecart small">Mesure de départ manquante.</p>'}
    <div class="row" style="margin-top:10px"><input type="date" id="t-date" value="${St.today()}" style="flex:1"><input id="t-cm" inputmode="decimal" placeholder="cm" style="width:90px"><button class="btn-primaire" data-action="save-waist">OK</button></div>
    <table class="liste">${waist.slice(-6).reverse().map((p) => `<tr><td>${esc(dateLabel(p.date))}</td><td class="num">${fmt(p.value, 1)} cm</td><td><button class="x btn-lien" data-action="del-waist" data-date="${esc(p.date)}" aria-label="Supprimer">×</button></td></tr>`).join('')}</table></section>`;
}

// ---------- Écran Bilan ----------

function weekBars(dates) {
  const W = 340, H = 150, pad = 20;
  const data = dates.map((d) => ({ d, eaten: dayTotals(d).kcal, target: targetsFor(d).kcal, type: dayType(d) }));
  const max = Math.max(2400, ...data.map((x) => Math.max(x.eaten, x.target))) * 1.05;
  const bw = (W - 10) / 7;
  const y = (v) => H - pad - (v / max) * (H - pad - 10);
  return `<div class="graph"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Calories des 7 derniers jours">
    ${data.map((x, i) => {
      const cx = 5 + i * bw;
      const over = x.eaten > x.target + 50;
      return `<rect x="${cx + 8}" y="${y(x.eaten)}" width="${bw - 16}" height="${H - pad - y(x.eaten)}" rx="3" fill="${over ? '#B5573A' : x.eaten ? '#F08A45' : '#2A2622'}" opacity="${x.eaten ? 1 : 0.6}"/>
        <line x1="${cx + 4}" x2="${cx + bw - 4}" y1="${y(x.target)}" y2="${y(x.target)}" stroke="#E9E1D3" stroke-width="1.5" stroke-dasharray="3 2"/>
        <text x="${cx + bw / 2}" y="${H - 5}" text-anchor="middle">${shortDay(x.d)}${x.type === 'on' ? ' ●' : ''}</text>`;
    }).join('')}
  </svg><p class="small muted">Barres : mangé · pointillés : cible · ● jour de séance</p></div>`;
}

function weightAvgAround(date, water = waterSet()) {
  const pts = E.refWeights(S.weights).filter((p) => ord(p.date) <= ord(date) && ord(p.date) > ord(date) - 7 && !water.has(p.date));
  return pts.length ? pts.reduce((s, p) => s + p.value, 0) / pts.length : null;
}

function analysis(ecarts = ecartDates()) {
  const end = St.today();
  const days = Array.from({ length: 28 }, (_, i) => St.addDays(end, -27 + i));
  // Une pause coupe l'historique : on ne mesure pas la dépense à cheval sur des jours non notés.
  const apres = S.pause && S.pause.debut <= end ? S.pause.fin : '';
  const complete = days.filter((d) => d > apres && S.days[d]?.done).map((d) => ({ date: d, kcal: dayTotals(d).kcal }));
  // Une seule balance dans le calcul : la maison dès qu'elle a des pesées (un autre zéro fausserait la pente).
  const weights = E.refWeights(S.weights).filter((p) => ord(p.date) > ord(end) - 28 && p.date > apres).sort((a, b) => a.date.localeCompare(b.date));
  const est = E.estimateTdee(complete, weights, { exclude: E.waterDates(ecarts) });
  const avgTarget = complete.length ? complete.reduce((s, d) => s + targetsFor(d.date, { withCheat: false }).kcal, 0) / complete.length : 0;
  // Juste après un écart, la balance ment : pas de proposition tant que l'eau n'est pas repartie.
  // Après un changement de phase, les cibles des 28 jours ne sont plus comparables : 14 jours de pause.
  const ph = E.phaseAt(S.profile, end);
  const phaseWait = ph.debut && ord(end) - ord(ph.debut) < 14 ? St.addDays(ph.debut, 14) : null;
  const pauseWait = paused(end) ? St.addDays(S.pause.fin, 1) : null;
  const wait = pauseWait || phaseWait || (est && !est.fallback ? E.waitAfterEcart(weights.at(-1)?.date, ecarts) : null);
  const prop = wait ? null : E.proposeAdjustment(S.profile, est, avgTarget, end);
  return { complete, weights, est, prop, wait, pauseWait: !!pauseWait, phaseWait: !!phaseWait };
}

function verdict(week, avgK, avgP, avgT, target, wNow, wPrev, water = waterSet()) {
  if (paused(St.today())) return ['En pause : pas de verdict. Profite, on reprend après.'];
  const out = [];
  const pt = targetsFor(St.today()).protein;
  const incomplete = week.filter((d) => d >= S.startDate && d < St.today() && !paused(d) && !S.days[d]?.done).length;
  if (incomplete >= 3) out.push(`${incomplete} journées non complètes cette semaine : le bilan est à moitié aveugle. Saisis tout, même le Coca zéro.`);
  if (avgP && avgP < pt - 10) out.push(`Protéines à ${fmt(avgP)} g par jour au lieu de ${fmt(pt)}. C’est elles qui protègent ton muscle pendant la sèche : monte-les.`);
  if (avgK && avgK > avgT + 100) out.push(`Tu manges ${fmt(avgK - avgT)} kcal de plus que ta cible chaque jour en moyenne. Sur la semaine, c’est ${fmt((avgK - avgT) * 7)} kcal : la bouée reste.`);
  const lastW = [...S.weights].sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  if (lastW && water.has(lastW.date) && ord(St.today()) - ord(lastW.date) <= 3) {
    out.push(`Ta pesée ${dateWith(lastW.date, '', true)} suit un écart : si elle monte, c’est de l’eau (glycogène, sel), pas de la graisse. Elle est mise de côté et repart en 2 à 4 jours.`);
  }
  const ph = E.phaseAt(S.profile, St.today()).type;
  if (wNow && wPrev && ph === 'surplus') {
    const diff = wNow - wPrev;
    if (diff > 0.4) out.push(`+${fmt(diff, 1)} kg en 7 jours : trop rapide, c’est surtout du gras. Enlève 100 kcal si ça continue.`);
    else if (diff >= 0.1) out.push(`+${fmt(diff, 1)} kg sur la moyenne : bon rythme de prise. Cherche la progression aux séances.`);
    else out.push('Le poids ne monte pas : le surplus est trop faible. Le recalage le corrigera à 14 jours.');
  } else if (wNow && wPrev && ph === 'maintien') {
    const diff = wNow - wPrev;
    if (Math.abs(diff) <= 0.3) out.push('Poids stable : maintien réussi.');
    else out.push(`${diff > 0 ? '+' : '−'}${fmt(Math.abs(diff), 1)} kg sur la moyenne : regarde le sel et les écarts avant de toucher à la cible.`);
  } else if (wNow && wPrev) {
    const diff = wNow - wPrev;
    if (diff < -0.0075 * wPrev) out.push(`Perte de ${fmt(-diff, 1)} kg en 7 jours : trop rapide, tu risques de perdre du muscle. Remonte un peu si ça continue.`);
    else if (diff <= -0.2) out.push(`−${fmt(-diff, 1)} kg sur la moyenne de 7 jours : c’est le bon rythme. Continue exactement pareil.`);
    else if (diff > 0.3) out.push(`+${fmt(diff, 1)} kg sur la moyenne : regarde d’abord le sel et les glucides de la veille avant de paniquer, puis les oublis de saisie.`);
    else out.push('Poids stable sur la semaine. Une semaine ne suffit pas pour juger : le recalage tranchera à 14 jours.');
  }
  if (!out.length) out.push('Pas encore assez de données pour un verdict. Saisis tes repas et tes pesées, je te dirai la vérité dimanche.');
  return out;
}

// Objectif de sèche : reste à perdre, et signal de fin (cible atteinte ou tour de taille bloqué).
function objectifCard(end, wNow, water) {
  const p = S.profile;
  if (E.phaseAt(p, end).type !== 'seche') return '';
  const tNow = [...S.waist].sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.value;
  const fin = E.finSeche(S.waist, p.tourDeTailleCible, (d) => weightAvgAround(d, water));
  const nx = E.nextPhase(p, end), left = nx ? ord(nx.debut) - ord(end) : null;
  const reste = (now, cible, u) => (now && cible ? `${fmt(now, 1)} → ${fmt(cible, 1)} ${u} · reste ${fmt(Math.max(0, now - cible), 1)}` : '—');
  const msg = fin === 'cible' ? 'Tour de taille cible atteint : la sèche est finie. 2 semaines de maintien, puis le surplus.'
    : fin === 'plateau' ? 'Tour de taille bloqué depuis 3 semaines alors que le poids baisse : tu perds du muscle ou tu es au bout. Termine la sèche.' : null;
  return `<section class="card ${msg ? 'alerte' : ''}"><h3>Objectif</h3>
    <div class="grille2 num"><div><div class="legende">Tour de taille</div>${reste(tNow, p.tourDeTailleCible, 'cm')}</div>
      <div><div class="legende">Poids moyen</div>${reste(wNow, p.poidsCible, 'kg')}</div></div>
    ${msg ? `<p>${msg}</p><div class="actions"><button class="btn-primaire" data-action="fin-seche">Terminer la sèche</button></div>`
      : left != null && left <= 7 ? `<p class="small muted">Fin de sèche dans ${left} jour${left > 1 ? 's' : ''} : Forge passera seul en ${E.PHASES[nx.type].toLowerCase()}.</p>` : ''}</section>`;
}

function renderBilan() {
  const end = St.today();
  const week = Array.from({ length: 7 }, (_, i) => St.addDays(end, -6 + i));
  // Journées comptées : celles saisies, sauf aujourd'hui tant qu'il n'est pas marqué complet.
  const logged = week.filter((d) => !paused(d) && dayTotals(d).kcal > 0 && (d !== end || S.days[d]?.done));
  const avgK = logged.length ? logged.reduce((s, d) => s + dayTotals(d).kcal, 0) / logged.length : 0;
  const avgP = logged.length ? logged.reduce((s, d) => s + dayTotals(d).p, 0) / logged.length : 0;
  const avgT = logged.length ? logged.reduce((s, d) => s + targetsFor(d).kcal, 0) / logged.length : 0;
  const ecarts = ecartDates(), water = E.waterDates(ecarts);
  const wNow = weightAvgAround(end, water), wPrev = weightAvgAround(St.addDays(end, -7), water);
  const sessions = week.filter((d) => S.days[d]?.type === 'on').length;
  const a = analysis(ecarts);
  const decidedRecently = S.adjustments.some((x) => ord(end) - ord(x.date) < 7);
  const ph = E.phaseAt(S.profile, end), nx = E.nextPhase(S.profile, end);
  const weekNum = Math.floor((ord(end) - ord(ph.debut || S.startDate)) / 7) + 1;
  const upcoming = S.cheats.filter((c) => c.date >= end).sort((x, y) => x.date.localeCompare(y.date));
  app.innerHTML = `
  <div class="head"><div><p class="legende">${E.PHASES[ph.type]} · semaine ${weekNum}${nx ? ` · ${E.PHASES[nx.type].toLowerCase()} ${esc(dateWith(nx.debut, 'le'))}` : ''}</p><h1>Bilan</h1></div></div>
  ${objectifCard(end, wNow, water)}
  ${weekCard(end)}
  <section class="card"><h3>7 derniers jours</h3>${weekBars(week)}
    <div class="grille3 num" style="margin-top:8px">
      <div><div class="legende">Moyenne</div>${logged.length ? fmt(avgK) : '—'} kcal</div>
      <div><div class="legende">Protéines</div>${logged.length ? fmt(avgP) : '—'} g/j</div>
      <div><div class="legende">Séances</div>${sessions} / 3</div>
    </div>
    <div class="grille2 num" style="margin-top:10px">
      <div><div class="legende">Poids moyen</div>${wNow ? fmt(wNow, 1) + ' kg' : '—'}${wNow && wPrev ? ` <span class="small muted">(${wNow - wPrev > 0 ? '+' : ''}${fmt(wNow - wPrev, 1)})</span>` : ''}</div>
      <div><div class="legende">Tour de taille</div>${S.waist.length ? fmt([...S.waist].sort((x, y) => x.date.localeCompare(y.date)).at(-1).value, 1) + ' cm' : '—'}</div>
    </div></section>
  <section class="card note"><h3>Le verdict du coach</h3>${verdict(week, avgK, avgP, avgT, null, wNow, wPrev, water).map((v) => `<p>${esc(v)}</p>`).join('')}</section>
  ${a.prop && !decidedRecently ? `<section class="card alerte"><h3>Proposition d’ajustement</h3>
      <p>Sur ${a.complete.length} journées complètes, tu as mangé en moyenne ${fmt(a.est.avgIntake)} kcal et ton poids a bougé de ${a.est.kgPerWeek > 0 ? '+' : ''}${fmt(a.est.kgPerWeek, 2)} kg par semaine${a.est.excluded ? ` (${a.est.excluded} pesée${a.est.excluded > 1 ? 's' : ''} d’après un écart mise${a.est.excluded > 1 ? 's' : ''} de côté)` : ''}${a.est.fallback ? ' (peu de pesées hors écart : toutes comptées, avec un calcul qui amortit les pics)' : ''}. Ta vraie dépense est donc d’environ ${fmt(a.prop.tdee)} kcal.</p>
      <p><b>Je propose ${a.prop.change > 0 ? '+' : ''}${fmt(a.prop.change)} kcal par jour</b> sur ta cible. Rien ne change sans ton accord.</p>
      <div class="actions"><button class="btn-primaire" data-action="adj" data-ok="1" data-change="${a.prop.change}">Accepter</button><button data-action="adj" data-ok="0" data-change="${a.prop.change}">Refuser</button></div></section>`
    : `<section class="card"><h3>Recalage de la cible</h3><p class="small muted">${a.wait ? `Recalage en pause jusqu’${dateWith(a.wait, 'au') === 'demain' ? 'à demain' : esc(dateWith(a.wait, 'au'))} : ${a.pauseWait ? 'Forge est en pause.' : a.phaseWait ? 'la phase vient de changer, les 28 derniers jours ne suivaient pas la même cible.' : 'on attend que l’eau de ton dernier écart reparte avant de lire la balance.'}` : a.est ? `Ta cible colle à tes résultats : aucun ajustement proposé cette semaine.${a.est.excluded ? ` ${a.est.excluded} pesée${a.est.excluded > 1 ? 's' : ''} d’après un écart mise${a.est.excluded > 1 ? 's' : ''} de côté.` : ''}` : `Il faut 14 journées complètes et au moins 4 pesées sur 4 semaines. Pour l’instant : ${a.complete.length} journées, ${a.weights.length} pesées.`}${a.est?.fallback ? ' Peu de pesées hors écart : toutes comptées, avec un calcul qui amortit les pics.' : ''}${S.profile.ajustement ? ` Ajustement en cours : ${S.profile.ajustement > 0 ? '+' : ''}${fmt(S.profile.ajustement)} kcal.` : ''}</p></section>`}
  <section class="card"><h3>Repas libre</h3><p class="legende">Un par semaine, prévu jusqu’à 7 jours avant. Par défaut, l’excédent est lissé sur les jours d’avant, jamais sur les protéines.</p>
    ${upcoming.map((c) => `<div class="row between" style="margin-top:8px"><span>${esc(dateLabel(c.date))} · ${esc(c.meal)} · ~${fmt(c.kcal)} kcal</span><button class="btn-lien" data-action="del-cheat" data-date="${esc(c.date)}">Annuler</button></div>
      <p class="small muted">−${fmt(c.perDay)} kcal par jour sur ${c.days} jour${c.days > 1 ? 's' : ''} avant${c.after ? ` et ${c.after} jour${c.after > 1 ? 's' : ''} après` : ''}${c.uncovered ? ` · ${fmt(c.uncovered)} kcal non compensés` : ''}.</p>`).join('')}
    <div class="grille3" style="margin-top:10px">
      <div><label for="ch-date">Jour</label><input type="date" id="ch-date" min="${St.addDays(end, 1)}" max="${St.addDays(end, 7)}" value="${St.addDays(end, 6)}"></div>
      <div><label for="ch-meal">Repas</label><select id="ch-meal"><option value="soir">Soir</option><option value="midi">Midi</option></select></div>
      <div><label for="ch-kcal">kcal estimées</label><input id="ch-kcal" inputmode="numeric" value="1600"></div>
    </div>
    <label class="row" style="margin-top:10px;gap:8px"><input type="checkbox" id="ch-apres" style="width:auto"> Étaler aussi après le repas</label>
    <div class="grille2" id="ch-periode" style="margin-top:8px" hidden>
      <div><label for="ch-avant">Jours avant</label><select id="ch-avant">${[1, 2, 3, 4, 5, 6].map((n) => `<option${n === 3 ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
      <div><label for="ch-nb-apres">Jours après</label><select id="ch-nb-apres">${[1, 2, 3, 4, 5, 6].map((n) => `<option${n === 3 ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
    </div>
    <button class="btn-plein" style="margin-top:10px" data-action="plan-cheat">Prévoir et lisser</button>
    <details style="margin-top:12px"><summary>Idées de repas libres malins</summary>
      <p class="small muted">Le repas entier, boisson comprise quand elle est citée. Touche une idée pour reprendre son estimation.</p>
      ${CHEAT_IDEAS.map((c, i) => `<div class="idee-libre"><div class="row between"><b>${esc(c.name)}</b><button class="chip" data-action="cheat-idea" data-i="${i}">~${fmt(c.kcal)} kcal</button></div>
        <p class="small muted">${esc(c.tip)}${c.resto > c.kcal ? ` Version resto ou fast-food : ~${fmt(c.resto)} kcal.` : ''}</p></div>`).join('')}
    </details></section>`;
  const cb = document.getElementById('ch-apres');
  cb.addEventListener('change', () => { document.getElementById('ch-periode').hidden = !cb.checked; });
}

// ---------- Écran Réglages ----------

function renderReglages() {
  const p = S.profile;
  const now = St.today(), ph = E.phaseAt(p, now);
  const on = E.dailyTargets(p, 'on', now), off = E.dailyTargets(p, 'off', now);
  const phases = [...(p.phases || [])].sort((a, b) => a.debut.localeCompare(b.debut));
  const field = (k, label, mode = 'decimal') => `<div><label for="p-${k}">${label}</label><input id="p-${k}" inputmode="${mode}" data-prof="${k}" value="${p[k]}"></div>`;
  app.innerHTML = `
  <div class="head"><div><p class="legende">Profil, sauvegarde, rappels</p><h1>Réglages</h1></div></div>
  ${pauseReglages()}
  <section class="card"><h3>Profil</h3>
    <div class="grille3" style="margin-top:10px">${field('age', 'Âge', 'numeric')}${field('taille', 'Taille (cm)', 'numeric')}${field('poids', 'Poids (kg)')}</div>
    <div class="grille3" style="margin-top:10px">${field('coefActivite', 'Coef. activité')}${field('deficit', 'Déficit sèche (kcal)', 'numeric')}${field('proteinesParKg', 'Protéines g/kg')}</div>
    <p class="small muted" style="margin-top:10px">Cibles (${E.PHASES[ph.type].toLowerCase()}) : <b class="num">${fmt(off.kcal)}</b> kcal jour de repos, <b class="num">${fmt(on.kcal)}</b> jour de séance · ${on.protein} g P · ${on.fat} g L · ${off.carbs}–${on.carbs} g G.</p>
    <p class="small muted">Maintien estimé : <b class="num">${fmt(E.maintenance(p, 'off'))}</b> kcal jour de repos, <b class="num">${fmt(E.maintenance(p, 'on'))}</b> jour de séance (marge de ±${E.MAINTIEN_BAND} kcal).</p>
    <p class="small muted">Métabolisme de base (Mifflin-St Jeor) : ${fmt(E.bmr(p))} kcal. Changer ces valeurs change tes cibles : c’est toi qui décides.</p></section>
  <section class="card"><h3>Phases et objectif</h3><p class="legende">Forge change de cibles tout seul à chaque date.</p>
    ${phases.map((x) => `<div class="row between" style="padding:6px 0;border-top:1px solid var(--ligne)"><span>${esc(dateLabel(x.debut))} · ${E.PHASES[x.type]}${x.debut === ph.debut ? ' <b>· en cours</b>' : ''}</span><button class="x btn-lien" data-action="del-phase" data-debut="${esc(x.debut)}">✕</button></div>`).join('')}
    <div class="row" style="margin-top:10px"><input type="date" id="ph-date" value="${now}" style="flex:1"><select id="ph-type">${Object.entries(E.PHASES).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select><button class="btn-primaire" data-action="add-phase">Ajouter</button></div>
    <div class="grille3" style="margin-top:10px">${field('tourDeTailleCible', 'Taille cible (cm)')}${field('poidsCible', 'Poids cible (kg)')}${field('surplus', 'Surplus (kcal)', 'numeric')}</div></section>
  <section class="card"><h3>Huile en spray</h3><p class="legende">Étalonnage : pèse le flacon, fais 10 pulvérisations, repèse.</p>
    <div class="grille2" style="margin-top:8px"><div><label for="p-spray">Grammes par pulvérisation</label><input id="p-spray" inputmode="decimal" data-prof="sprayGrams" value="${p.sprayGrams}"></div>
      <div><label for="p-huile">Pulvérisations par repas composé</label><input id="p-huile" inputmode="numeric" data-prof0="huileRepas" value="${p.huileRepas ?? 5}"></div></div>
    <p class="small muted">Ajoutées d’office au midi et au soir dans Composer (${fmt((p.huileRepas ?? 5) * p.sprayGrams, 1)} g, ${fmt((p.huileRepas ?? 5) * p.sprayGrams * 9)} kcal). 0 pour désactiver.</p></section>
  <section class="card"><h3>Repas types</h3>
    ${S.templates.map((t) => { const s = E.sumItems(t.items, foods); return `<div class="row between" style="padding:6px 0;border-top:1px solid var(--ligne)"><span>${esc(t.name)}</span><span class="num muted">${fmt(s.kcal)} kcal · ${fmt(s.p)} g P</span></div>`; }).join('')}
    <p class="small muted">Pour modifier un repas type : saisis le repas du jour, puis « En faire mon repas type ».</p></section>
  ${(S.favHidden || []).length ? `<section class="card row between"><span class="small">${S.favHidden.length} favori${S.favHidden.length > 1 ? 's' : ''} masqué${S.favHidden.length > 1 ? 's' : ''}</span><button data-action="fav-reset">Rétablir</button></section>` : ''}
  <section class="card"><h3>Sauvegarde</h3>${Montre.Health ? `<p class="small muted">Copie automatique chaque jour dans <b>Documents/Forge</b> du téléphone (14 jours gardés), en dehors des données de l’appli. ${S.lastAutoBackup ? `Dernière copie : ${esc(dateLabel(S.lastAutoBackup).toLowerCase())}.` : 'Première copie à la prochaine ouverture.'}</p>
    ${S.autoBackupError ? `<p class="small ecart">La dernière copie automatique a échoué : ${esc(S.autoBackupError)}</p>` : ''}
    <p class="small muted">Pour revenir en arrière : « Importer », puis le fichier voulu dans Documents/Forge.</p>` : ''}
    <p class="small muted">Copie hors du téléphone : ${S.lastBackup ? esc(dateLabel(S.lastBackup).toLowerCase()) : 'jamais'}. « Sauvegarder » ouvre le partage d’Android : choisis Drive ou Gmail.</p>
    <p class="small ${storageSafe ? '' : 'muted'}">${storageSafe ? '✓ Stockage protégé : Android ne videra pas tes données pour faire de la place.' : storageSafe === false ? 'Stockage non protégé : Android pourrait vider les données si le téléphone manque de place. Ajoute Forge à l’écran d’accueil et utilise-la régulièrement, ou sauvegarde souvent.' : ''}</p>
    <div class="actions"><button class="btn-primaire" data-action="export">Sauvegarder</button><label class="btn" style="margin:0;color:var(--velin);font-size:15px">Importer<input type="file" accept="application/json" data-action="import" hidden></label></div></section>
  <section class="card"><h3>Claude</h3><p class="legende">Lecture d’étiquettes. Modèle Opus 5.5, facturé à l’usage par Anthropic.</p>
    ${(() => { const m = claudeMonthCost(), b = S.claudeBudget || 10, list = claudeMonth(), last = (S.claudeUsage || []).at(-1);
      const by = {}; list.forEach((u) => { by[u.feature] = (by[u.feature] || 0) + u.cost; });
      return `<div class="row between num" style="margin-top:8px"><span>Ce mois</span><span class="${m >= b ? 'ecart' : ''}">${m.toFixed(2)} $ / ${fmt(b)} $</span></div>
      <div class="macro"><div class="barre"><i class="${m >= b * 0.8 ? 'trop' : ''}" style="width:${Math.min(100, (m / b) * 100)}%"></i></div></div>
      <p class="small muted">${list.length} demande${list.length > 1 ? 's' : ''}${Object.keys(by).length ? ' · ' + Object.entries(by).map(([k, v]) => `${esc(k)} ${v.toFixed(2)} $`).join(' · ') : ''}${last ? ` · dernière : ${last.cost.toFixed(3)} $` : ''}. La facture Anthropic fait foi.</p>`; })()}
    <div class="grille2" style="margin-top:8px"><div><label for="api">Clé API</label><input id="api" type="password" autocomplete="off" data-apikey placeholder="${apiKey() ? '•••• enregistrée' : 'sk-ant-…'}"></div>
      <div><label for="p-budget">Budget du mois ($)</label><input id="p-budget" inputmode="decimal" data-budget value="${S.claudeBudget || 10}"></div></div>
    <p class="small muted">La clé reste uniquement sur ce téléphone et n’est pas incluse dans l’export. Elle se crée sur console.anthropic.com.</p></section>
  <section class="card"><h3>Rappels</h3>
    ${Rappels.Notif ? `<p class="small muted">Notifications du téléphone, à heure fixe. Touche un rappel pour l’activer ou le couper.</p>
    ${notifState === 'refus' ? '<p class="small ecart">Notifications non autorisées : les rappels ne sonneront pas.</p><button class="btn-primaire" data-action="rappel-allow">Autoriser les notifications</button>' : ''}
    ${Rappels.RAPPELS.map((r) => { const c = S.rappels[r.key]; return `<div class="row between" style="margin-top:8px;gap:8px">
      <button class="chip ${c.on ? 'on' : ''}" data-action="rappel-toggle" data-key="${r.key}">${esc(r.label)}</button>
      <input type="time" data-rappel-heure="${r.key}" value="${esc(c.heure)}" ${c.on ? '' : 'disabled'} style="width:110px"></div>`; }).join('')}`
    : '<p class="small muted">Les rappels à heure fixe (saisie du soir, tour de taille, sauvegarde, pesée, repas libre) fonctionnent dans l’appli Android Forge, à partir de la version 1.3. Ici, les rappels s’affichent en haut de l’écran Jour.</p>'}</section>
  ${Montre.Health ? `<section class="card"><h3>Séances de la montre</h3><p class="small muted">Un renforcement, de la callisthénie ou un HIIT de 20 min et plus, lu dans Health Connect, répond « Oui » à « Séance ce matin ? » si tu n’as pas encore répondu. Ta réponse l’emporte toujours.</p>
    <button class="chip ${S.profile.autoSeance === false ? '' : 'on'}" data-action="auto-seance">Détecter mes séances Garmin</button></section>` : ''}
  <details class="card"><summary>Crédits photos</summary>
    <p class="small muted">Photos des idées repas trouvées via Openverse, sous licences Creative Commons ou domaine public, recadrées. Merci aux photographes.</p>
    <ul class="credits">${IDEAS.filter((i) => PHOTOS[i.id]).map((i) => { const c = PHOTOS[i.id]; return `<li><b>${esc(i.name)}</b> : <a href="${esc(c.u)}" target="_blank" rel="noopener">${esc(c.t || 'photo')}</a>, ${esc(c.a)} · ${esc(c.l)}</li>`; }).join('')}</ul></details>
  <section class="card"><button class="btn-danger btn-plein" data-action="reset">Effacer toutes les données</button></section>`;
}

// ---------- Scan, étiquette et fiche produit ----------

const apiKey = () => localStorage.getItem('carnet.apikey') || '';
const monthKey = () => St.today().slice(0, 7);
function claudeMonth() { return (S.claudeUsage || []).filter((u) => u.date.startsWith(monthKey())); }
function claudeMonthCost() { return claudeMonth().reduce((s, u) => s + u.cost, 0); }

function recordUsage(feature, usage, cost) {
  (S.claudeUsage ||= []).push({ date: St.today(), feature, in: usage?.input_tokens || 0, out: usage?.output_tokens || 0, cost });
  persist();
  const b = S.claudeBudget || 10, m = claudeMonthCost();
  if (m >= b * 0.8 && m - cost < b * 0.8) toast(`Claude : 80 % du budget du mois atteint (${m.toFixed(2)} $ / ${b} $).`);
}

function renderScanViews() {
  const c = sheetCtx;
  const head = (t) => `<div class="row between"><h3>${t}</h3><button class="btn-lien" data-action="sheet-back">Retour</button></div>`;
  if (c.view === 'scan') {
    return `${head('Code-barres')}
      ${canDetect() ? '<video id="scan-video" playsinline muted style="width:100%;border-radius:12px;margin-top:10px;background:#000;aspect-ratio:4/3;object-fit:cover"></video><p class="small muted">Vise le code-barres, il se lit tout seul.</p>'
        : '<p class="small muted" style="margin-top:10px">La lecture par la caméra n’est pas disponible dans ce navigateur (elle l’est dans Chrome sur Android). Tape le code :</p>'}
      <div class="row" style="margin-top:8px"><input id="scan-code" inputmode="numeric" placeholder="Code à 8 ou 13 chiffres" value="${esc(c.code || '')}"><button class="btn-primaire" data-action="scan-lookup">Chercher</button></div>
      ${c.busy ? '<p class="legende">Recherche dans Open Food Facts…</p>' : ''}`;
  }
  if (c.view === 'unknown') {
    return `${head('Produit introuvable')}
      <p class="small" style="margin-top:8px">${esc(c.reason || 'Ce code-barres n’est pas dans Open Food Facts.')}</p>
      <div class="stack" style="margin-top:12px">
        <label class="btn btn-primaire btn-plein" style="margin:0;color:var(--encre);font-size:15px">Photographier l’étiquette nutritionnelle<input type="file" accept="image/*" capture="environment" data-action="label-file" hidden></label>
        <p class="small muted">Claude lit le tableau des valeurs (≈ 1 centime). Tu vérifies avant d’enregistrer.</p>
        <button class="btn-plein" data-action="manual-form">Saisir l’étiquette à la main</button></div>`;
  }
  if (c.view === 'cheat') {
    const d = c.draft;
    const fld = (k, label) => `<div><label for="cm-${k}">${label}</label><input id="cm-${k}" inputmode="decimal" data-pf="${k}" value="${d[k] ?? ''}"></div>`;
    return `${head('Cheat meal')}
      <p class="small muted" style="margin-top:4px">Le repas entier en une ligne. Décris-le à Claude : il te donne les calories et les macros.</p>
      <div style="margin-top:8px"><label for="cm-name">Nom</label><input id="cm-name" data-pf="name" value="${esc(d.name || '')}"></div>
      <p class="legende" style="margin:10px 0 4px">Pour le repas entier</p>
      <div class="grille2">${fld('k', 'kcal')}${fld('p', 'Protéines (g)')}${fld('g', 'Glucides (g)')}${fld('l', 'Lipides (g)')}</div>
      <button class="btn-primaire btn-plein" style="margin-top:12px" data-action="cheat-save">Ajouter au repas</button>`;
  }
  if (c.view === 'reading') return `${head('Lecture de l’étiquette')}<p class="legende" style="margin-top:12px">Claude lit le tableau nutritionnel…</p>`;
  if (c.view === 'product') {
    const d = c.draft;
    const fld = (k, label, mode = 'decimal') => `<div><label for="pf-${k}">${label}</label><input id="pf-${k}" inputmode="${mode}" data-pf="${k}" value="${d[k] ?? ''}"></div>`;
    return `${head('Vérifie l’aliment')}
      <p class="small muted" style="margin-top:4px">Source : ${esc(c.source)}${c.cost ? ` · coût ${c.cost.toFixed(3)} $` : ''}${c.code ? ` · code ${esc(c.code)}` : ''}</p>
      ${c.note ? `<p class="small ecart">${esc(c.note)}</p>` : ''}
      <div style="margin-top:8px"><label for="pf-name">Nom</label><input id="pf-name" data-pf="name" value="${esc(d.name || '')}"></div>
      <p class="legende" style="margin:10px 0 4px">Pour 100 g</p>
      <div class="grille3">${fld('k', 'kcal')}${fld('p', 'Protéines')}${fld('g', 'Glucides')}${fld('l', 'Lipides')}${fld('f', 'Fibres')}${fld('portion', 'Portion (g)')}</div>
      <div style="margin-top:10px"><label for="pf-cat">Catégorie</label><select id="pf-cat" data-pf="cat">${Object.entries(CATEGORIES).map(([k, v]) => `<option value="${k}" ${d.cat === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      <button class="btn-primaire btn-plein" style="margin-top:12px" data-action="product-save">Enregistrer et choisir la quantité</button>
      ${c.source === 'Open Food Facts' ? '<label class="btn btn-plein" style="margin-top:8px;color:var(--velin);font-size:15px">Valeurs fausses ? Lire l’étiquette avec Claude<input type="file" accept="image/*" capture="environment" data-action="label-file" hidden></label>' : ''}`;
  }
  return '';
}

async function doLookup(code) {
  code = String(code || '').replace(/\D/g, '');
  if (code.length < 8) { toast('Code-barres invalide.'); return; }
  const known = Object.values(foods).find((f) => f.barcode === code);
  if (known) { stopScan(); sheetCtx.view = null; sheetCtx.food = known; renderSheet(); return; }
  sheetCtx.code = code; sheetCtx.busy = true; renderSheet();
  try {
    const r = await lookupBarcode(code);
    sheetCtx.busy = false;
    if (!sheetCtx) return;
    if (r && r.complete) {
      sheetCtx.view = 'product'; sheetCtx.source = 'Open Food Facts'; sheetCtx.note = null;
      sheetCtx.draft = { ...r, k: Math.round(r.k), cat: 'autre' };
    } else {
      sheetCtx.view = 'unknown';
      sheetCtx.partial = r;
      sheetCtx.reason = r ? 'Produit trouvé, mais ses valeurs nutritionnelles sont incomplètes.' : null;
    }
  } catch (e) {
    sheetCtx.busy = false; sheetCtx.view = 'unknown'; sheetCtx.reason = 'Pas de réseau ou Open Food Facts indisponible.';
  }
  renderSheet();
}

async function doReadLabel(file) {
  const key = apiKey();
  if (!key) {
    toast('Ajoute ta clé Claude dans Réglages. En attendant, saisis à la main.');
    actions['manual-form'](); return;
  }
  const budget = S.claudeBudget || 10;
  if (claudeMonthCost() >= budget && !confirm(`Budget Claude du mois atteint (${claudeMonthCost().toFixed(2)} $ / ${budget} $). Continuer quand même ?`)) return;
  sheetCtx.view = 'reading'; renderSheet();
  try {
    const b64 = await imageToBase64(file);
    const r = await readLabel(key, b64);
    if (r.usage) recordUsage('Étiquette', r.usage, r.cost);
    if (!sheetCtx) return;
    if (r.error) { sheetCtx.view = 'unknown'; sheetCtx.reason = r.error; renderSheet(); return; }
    sheetCtx.view = 'product'; sheetCtx.source = 'étiquette lue par Claude'; sheetCtx.cost = r.cost; sheetCtx.note = r.note;
    sheetCtx.draft = { ...r.food, k: Math.round(r.food.k), cat: sheetCtx.draft?.cat || 'autre' };
  } catch (e) {
    sheetCtx.view = 'unknown';
    sheetCtx.reason = /401|authentication/i.test(String(e?.status || e?.message)) ? 'Clé Claude refusée : vérifie-la dans Réglages.' : `Lecture impossible : ${e?.message || 'erreur réseau'}.`;
  }
  renderSheet();
}

// ---------- Feuille « Ajouter un aliment » ----------

let sheetCtx = null;

function openAdd(mealId, mode = 'day') {
  sheetCtx = { mealId, mode, query: '', food: null };
  renderSheet();
}

// Nombre de portions entières saisies (0 si les grammes ne tombent pas sur un multiple).
function unitCount() {
  const u = sheetCtx.food?.unit, g = sheetCtx.grams;
  if (!u || !g) return 0;
  const n = Math.round(g / u.grams);
  return n > 0 && Math.abs(n * u.grams - g) < 0.5 ? n : 0;
}

function renderSheet() {
  if (!sheetCtx) { sheet.hidden = true; return; }
  const { mealId, food } = sheetCtx;
  const meal = E.MEALS.find((m) => m.id === mealId);
  sheet.hidden = false;
  if (sheetCtx.view) {
    sheet.innerHTML = `<div class="panneau">${renderScanViews()}</div>`;
    if (sheetCtx.view === 'scan' && canDetect() && !sheetCtx.busy) {
      const v = document.getElementById('scan-video');
      startScan(v, (code) => doLookup(code)).catch(() => toast('Caméra refusée ou indisponible : tape le code.'));
    }
    return;
  }
  if (food) {
    const isSpray = food.unit?.spray;
    const grams = sheetCtx.grams ?? (isSpray ? 8 * S.profile.sprayGrams : food.unit?.grams ?? 100);
    const n = E.nutrients(food, grams);
    sheet.innerHTML = `<div class="panneau"><div class="row between"><h3>${esc(food.name)}</h3><button class="btn-lien" data-action="sheet-back">Retour</button></div>
      <p class="small muted">Pour 100 g : ${fmt(food.k)} kcal · P ${fmt(food.p, 1)} · G ${fmt(food.g, 1)} · L ${fmt(food.l, 1)}${food.state ? ` · pesé ${food.state}` : ''}</p>
      ${isSpray ? `<div class="row" style="margin-top:10px"><div class="grow"><label for="s-sprays">Pulvérisations</label><input id="s-sprays" inputmode="numeric" data-action="s-sprays" value="${sheetCtx.sprays ?? 8}"></div><div class="grow"><label for="s-grams">ou grammes</label><input id="s-grams" inputmode="decimal" data-action="s-grams" value="${fmt(grams, 1)}"></div></div>`
        : `<div class="row" style="margin-top:10px"><div class="grow"><label for="s-grams">Grammes</label><input id="s-grams" inputmode="decimal" data-action="s-grams" value="${fmt(grams, 1)}"></div>
          ${food.unit ? (() => { const n = unitCount(); return `<button class="chip" data-action="s-unit" style="align-self:flex-end">${n ? `${n} ${esc(n > 1 && !/[sx]$|\s/.test(food.unit.label) ? food.unit.label + 's' : food.unit.label)} · +1` : `1 ${esc(food.unit.label)} = ${fmt(food.unit.grams)} g`}</button>`; })() : ''}</div>`}
      <p class="num" style="margin:12px 0" id="s-live">${fmt(n.kcal)} kcal · ${fmt(n.p, 1)} g P</p>
      <button class="btn-primaire btn-plein" data-action="sheet-add">Ajouter${sheetCtx.mode === 'composer' ? ' au repas' : sheetCtx.mode === 'courses' ? ' aux courses' : ` · ${esc(meal.label)}`}</button></div>`;
    return;
  }
  const favs = favorites(mealId, viewDate);
  const results = searchFoods(sheetCtx.query, foods).slice(0, 40);
  sheet.innerHTML = `<div class="panneau"><div class="row between"><h3>${sheetCtx.mode === 'courses' ? 'Ajouter aux courses' : `Ajouter · ${esc(meal.label)}`}</h3><button class="btn-lien" data-action="sheet-close">Fermer</button></div>
    <input id="s-q" placeholder="Rechercher un aliment" autocomplete="off" value="${esc(sheetCtx.query)}" style="margin-top:10px">
    <div class="actions"><button data-action="scan-open">Scanner un code-barres</button><label class="btn" style="margin:0;color:var(--velin);font-size:15px">Photo d’étiquette<input type="file" accept="image/*" capture="environment" data-action="label-file" hidden></label></div>
    ${favs.length && !sheetCtx.query && sheetCtx.mode !== 'courses' ? `<div class="row between" style="margin-top:12px"><p class="legende" style="margin:0">Tes favoris ici</p><button class="btn-lien small" data-action="fav-manage">${sheetCtx.manage ? 'Terminé' : 'Gérer'}</button></div>
      <div class="actions">${favs.map((f) => sheetCtx.manage
        ? `<span class="chip" style="display:inline-flex;gap:6px;border:1px solid var(--bord)">${esc(f.name.split(' (')[0])}<button class="btn-lien" style="padding:0 2px" data-action="fav-pin" data-food="${f.id}" aria-label="Épingler">${(S.favPinned || []).includes(f.id) ? '★' : '☆'}</button><button class="btn-lien" style="padding:0 2px;color:var(--sanguine)" data-action="fav-hide" data-food="${f.id}" aria-label="Masquer">×</button></span>`
        : `<button class="chip" data-action="pick" data-food="${f.id}">${(S.favPinned || []).includes(f.id) ? '★ ' : ''}${esc(f.name.split(' (')[0])}</button>`).join('')}</div>` : ''}
    <ul class="resultats">${results.map((f) => `<li><button data-action="pick" data-food="${f.id}"><span>${esc(f.name)}</span><span class="small muted">${f.id === 'cheat_meal' ? 'calories et macros à saisir' : `${esc(CATEGORIES[f.cat])} · ${fmt(f.k)} kcal`}</span></button></li>`).join('')}</ul></div>`;
}

function sheetGrams() {
  const f = sheetCtx.food;
  if (sheetCtx.grams != null) return sheetCtx.grams;
  return f.unit?.spray ? 8 * S.profile.sprayGrams : f.unit?.grams ?? 100;
}

function updateLive() {
  const n = E.nutrients(sheetCtx.food, sheetGrams());
  const el = document.getElementById('s-live');
  if (el) el.textContent = `${fmt(n.kcal)} kcal · ${fmt(n.p, 1)} g P`;
}

function addItem(mealId, item) {
  const day = St.getDay(S, viewDate);
  (day.meals[mealId] ||= []).push(item);
  persist();
}

const num = E.parseNum;

// ---------- Actions ----------

const actions = {
  'day': (el) => { viewDate = St.addDays(viewDate, +el.dataset.d); render(); },
  'hier-complet': () => { St.getDay(S, St.addDays(St.today(), -1)).done = true; persist(); render(); toast('Hier compté pour le recalage.'); },
  'hier-non': () => { St.getDay(S, St.addDays(St.today(), -1)).doneAsked = true; persist(); render(); },
  'restore-prev': () => {
    const prev = St.previousCopy(); if (!prev) return;
    const lost = lostDays(prev.state);
    const msg = `Reprendre la version d’${dateLabel(prev.date).toLowerCase()} ?`
      + (lost ? `\n⚠ ${plural(lost, 'jour')} saisi${lost > 1 ? 's' : ''} depuis ne s’y trouve${lost > 1 ? 'nt' : ''} pas.` : '')
      + (blockSave ? '\nLes données abîmées seront gardées en copie si le téléphone a la place ; sinon, rien ne sera remplacé.' : '\nLe carnet actuel est gardé en copie sur le téléphone.');
    if (!confirm(msg)) return;
    delete prev.state.restoreOffer;
    // Sauvegarde bloquée : le stockage contient encore les données abîmées brutes, c'est elles qu'on garde.
    const copy = blockSave ? localStorage.getItem('carnet.v1') || '' : St.exportJson(S);
    if (replaceState(prev.state, 'carnet.v1.avant-reprise', copy)) toast('Dernière version saine reprise.');
  },
  'restore-dismiss': () => { if (!confirm(St.rescueSaved() ? 'Repartir d’un carnet vide ? La copie brute reste gardée sur le téléphone.' : 'Repartir d’un carnet vide ? Aucune copie n’a pu être gardée : les anciennes données seront perdues.')) return; delete S.restoreOffer; blockSave = false; persist(); render(); },
  'set-type': (el) => { const d = St.getDay(S, viewDate); d.type = el.dataset.type; d.typeSource = 'manuel'; persist(); render(); },
  'gouter-toggle': () => {
    const day = St.getDay(S, viewDate);
    if (day.sansGouter) delete day.sansGouter;
    else {
      if ((day.meals.gouter || []).length && !confirm('Retirer le goûter déjà noté ? Sa part ira au midi et au soir.')) { render(); return; }
      day.sansGouter = true; delete day.meals.gouter;
    }
    persist(); render();
  },
  'add-template': (el) => {
    const t = templateFor(el.dataset.meal);
    St.getDay(S, viewDate).meals[el.dataset.meal] = structuredClone(t.items);
    persist(); render(); toast(`${t.name} ajouté.`);
  },
  'save-template': (el) => {
    const meal = el.dataset.meal;
    const items = structuredClone(St.getDay(S, viewDate).meals[meal]);
    const t = templateFor(meal);
    if (t) t.items = items; else S.templates.push({ id: meal, name: 'Mon ' + E.MEALS.find((m) => m.id === meal).label.toLowerCase(), meal, items });
    persist(); render(); toast('Repas type mis à jour.');
  },
  'remove-item': (el) => {
    const list = St.getDay(S, viewDate).meals[el.dataset.meal];
    list.splice(+el.dataset.idx, 1); persist(); render();
  },
  'quick-add': (el) => {
    const f = foods[el.dataset.food];
    addItem(el.dataset.meal, { foodId: f.id, grams: f.unit?.grams ?? 100 });
    render(); toast(`${f.name} ajouté.`);
  },
  'open-add': (el) => openAdd(el.dataset.meal, el.dataset.mode || 'day'),
  'go-composer': (el) => { const d = composerState(); if (d.meal !== el.dataset.meal || St.getDay(S, d.date).meals[el.dataset.meal]?.length) { d.meal = el.dataset.meal; reprendreRepas(d); } persist(); },
  'sheet-close': () => { stopScan(); sheetCtx = null; renderSheet(); },
  'scan-open': () => { sheetCtx.view = 'scan'; sheetCtx.code = ''; renderSheet(); },
  'scan-lookup': () => { stopScan(); doLookup(document.getElementById('scan-code').value); },
  'manual-form': () => {
    const p = sheetCtx.partial || {};
    sheetCtx.view = 'product'; sheetCtx.source = 'saisie à la main'; sheetCtx.note = null; sheetCtx.cost = null;
    sheetCtx.draft = { name: p.name || '', k: p.k != null ? Math.round(p.k) : '', p: p.p ?? '', g: p.g ?? '', l: p.l ?? '', f: p.f ?? '', portion: p.portion ?? '', cat: 'autre' };
    renderSheet();
  },
  'product-save': () => {
    const d = sheetCtx.draft;
    const vals = ['k', 'p', 'g', 'l'].map((k) => num(d[k]));
    if (!String(d.name || '').trim() || vals.some((v) => v == null || v < 0)) { toast('Nom, kcal, protéines, glucides et lipides sont obligatoires.'); return; }
    if (vals[0] > 950) { toast('Plus de 950 kcal pour 100 g : vérifie la valeur.'); return; }
    const id = 'perso-' + (sheetCtx.code || Date.now());
    const portion = num(d.portion);
    const food = { id, name: String(d.name).trim(), cat: d.cat || 'autre', k: vals[0], p: vals[1], g: vals[2], l: vals[3], f: num(d.f) || 0,
      ...(sheetCtx.code ? { barcode: sheetCtx.code } : {}), ...(portion ? { unit: { label: 'portion', grams: portion } } : {}), source: sheetCtx.source };
    S.customFoods = [...(S.customFoods || []).filter((f) => f.id !== id), food];
    foods = foodIndex(S.customFoods); persist();
    sheetCtx.view = null; sheetCtx.food = food; sheetCtx.grams = null; renderSheet();
    toast('Aliment enregistré dans ta base.');
  },
  'cheat-open': () => {
    if (sheetCtx.mode !== 'day') { toast('Le cheat meal s’ajoute depuis l’écran Jour.'); return; }
    sheetCtx.view = 'cheat'; sheetCtx.draft = { name: `Cheat meal du ${viewDate.slice(8)}/${viewDate.slice(5, 7)}`, k: '', p: '', g: '', l: '' };
    renderSheet(); setTimeout(() => document.getElementById('cm-k')?.focus(), 50);
  },
  'cheat-save': () => {
    const d = sheetCtx.draft, name = String(d.name || '').trim() || 'Cheat meal';
    const vals = ['k', 'p', 'g', 'l'].map((k) => num(d[k]));
    if (vals.some((v) => v == null || v < 0)) { toast('Calories, protéines, glucides et lipides sont obligatoires.'); return; }
    if (vals[0] < 50 || vals[0] > 8000) { toast('Calories du repas : entre 50 et 8 000.'); return; }
    // L'alcool apporte des calories sans macros : les macros peuvent compter moins que le total, jamais nettement plus.
    if (vals[1] * 4 + vals[2] * 4 + vals[3] * 9 > vals[0] * 1.15 + 20) { toast('Les macros donnent plus de calories que le total : vérifie.'); return; }
    const food = { id: 'cheat-' + Date.now(), name, cat: 'cheat', k: vals[0], p: vals[1], g: vals[2], l: vals[3], f: 0, unit: { label: 'repas', grams: 100 }, source: 'Cheat meal' };
    S.customFoods = [...(S.customFoods || []), food];
    foods = foodIndex(S.customFoods);
    addItem(sheetCtx.mealId, { foodId: food.id, grams: 100 });
    toast(`${name} ajouté : ${fmt(vals[0])} kcal.`);
    sheetCtx = null; renderSheet(); render();
  },
  'sheet-back': () => { stopScan(); sheetCtx.view = null; sheetCtx.food = null; sheetCtx.grams = null; sheetCtx.sprays = null; renderSheet(); },
  'pick': (el) => {
    const f = foods[el.dataset.food];
    if (f.id === 'cheat_meal') { actions['cheat-open'](); return; }
    if (sheetCtx.mode === 'composer' && CORE.includes(f.cat)) {
      const d = composerState();
      if (!d.items.some((i) => i.foodId === f.id)) d.items.push({ foodId: f.id, grams: 0 });
      sheetCtx = null; renderSheet(); persist(); render(); return;
    }
    sheetCtx.food = f; sheetCtx.grams = null; renderSheet();
    setTimeout(() => document.getElementById(f.unit?.spray ? 's-sprays' : 's-grams')?.select(), 50);
  },
  's-unit': () => { sheetCtx.grams = (unitCount() + 1) * sheetCtx.food.unit.grams; sheetCtx.sprays = null; renderSheet(); },
  'sheet-add': () => {
    const f = sheetCtx.food;
    const grams = sheetGrams();
    if (!(grams > 0)) { toast('Indique une quantité.'); return; }
    const item = { foodId: f.id, grams: Math.round(grams * 10) / 10 };
    if (f.unit?.spray && sheetCtx.sprays != null) item.sprays = sheetCtx.sprays;
    if (sheetCtx.mode === 'composer') {
      composerState().items.push({ ...item, locked: true });
      persist();
    } else if (sheetCtx.mode === 'courses') {
      (S.shopping ||= { plans: [], extra: [], checked: [] }).extra.push(item);
      persist();
    } else addItem(sheetCtx.mealId, item);
    toast(`${f.name} ajouté.`);
    sheetCtx = null; renderSheet(); render();
  },
  'r-tab': (el) => { S.repasTab = el.dataset.tab; persist(); window.scrollTo(0, 0); render(); },
  'c-assiette': () => {
    const d = composerState();
    const cat = (i) => foods[i.foodId].cat;
    const prot = d.items.filter((i) => cat(i) === 'proteine');
    const veg = d.items.filter((i) => cat(i) === 'legume');
    const st = d.items.filter((i) => cat(i) === 'feculent');
    const equiv = starchEquivalence(dayType(d.date), d.meal);
    prot.forEach((i) => { i.grams = round5(150 / prot.length); i.locked = true; });
    veg.forEach((i) => { i.grams = round5(300 / veg.length); i.locked = true; });
    st.forEach((i) => { i.grams = round5(equiv / st.length / foods[i.foodId].k * 100); i.locked = true; });
    persist(); render(); toast('Assiette du programme : 150 g · 300 g de légumes · féculents équivalents.');
  },
  'c-save-idea': () => {
    const d = composerState();
    const name = prompt('Nom de ce menu :');
    if (!name) return;
    const core = d.items.filter((i) => CORE.includes(foods[i.foodId].cat) && !i.locked).map((i) => i.foodId);
    const fixed = d.items.filter((i) => !core.includes(i.foodId)).map(({ foodId, grams, sprays }) => (sprays ? { foodId, grams, sprays } : { foodId, grams }));
    (S.recipes ||= []).push({ id: 'r-' + Date.now(), name: name.trim(), foods: core.length ? core : d.items.map((i) => i.foodId), fixed: core.length ? fixed : [] });
    persist(); toast('Menu ajouté à tes idées.');
  },
  'fridge': (el) => {
    const f = new Set(S.fridge || []);
    f.has(el.dataset.food) ? f.delete(el.dataset.food) : f.add(el.dataset.food);
    S.fridge = [...f]; persist(); render();
  },
  'fridge-clear': () => { S.fridge = []; persist(); render(); },
  'idea-tag': (el) => { ideaTag = el.dataset.tag; render(); window.scrollTo(0, 0); },
  'idea-compose': (el) => {
    const idea = ideaList().find((i) => i.id === el.dataset.id);
    composerState().items = withOil([...idea.foods.map((id) => ({ foodId: id, grams: 0 })), ...(idea.fixed || []).map((x) => ({ ...x, locked: true }))]);
    S.repasTab = 'composer'; persist(); window.scrollTo(0, 0); render();
  },
  'idea-shop': (el) => {
    S.shopping ||= { plans: [], extra: [], checked: [] };
    const pl = S.shopping.plans.find((x) => x.ideaId === el.dataset.id);
    if (pl) pl.portions++; else S.shopping.plans.push({ ideaId: el.dataset.id, portions: 1 });
    persist(); render(); if (S.repasTab === 'idees') toast('Ajouté aux courses.');
  },
  'plan-dec': (el) => {
    const sh = S.shopping; const pl = sh.plans.find((x) => x.ideaId === el.dataset.id);
    if (pl && --pl.portions <= 0) sh.plans = sh.plans.filter((x) => x !== pl);
    persist(); render();
  },
  'idea-del': (el) => {
    if (!confirm('Supprimer ce menu de tes idées ?')) return;
    S.recipes = S.recipes.filter((r) => r.id !== el.dataset.id); persist(); render();
  },
  'shop-templates': () => {
    S.shopping ||= { plans: [], extra: [], checked: [] };
    for (const t of S.templates) {
      const times = t.meal === 'apres_seance' ? 3 : 7;
      for (const it of t.items) S.shopping.extra.push({ foodId: it.foodId, grams: it.grams * times });
    }
    persist(); render(); toast('Petit-déj, goûter (7 jours) et pommes (3 séances) ajoutés.');
  },
  'shop-check': (el) => {
    const c = new Set(S.shopping.checked);
    c.has(el.dataset.food) ? c.delete(el.dataset.food) : c.add(el.dataset.food);
    S.shopping.checked = [...c]; persist(); render();
  },
  'shop-clear': () => {
    if (!confirm('Vider toute la liste de courses ?')) return;
    S.shopping = { plans: [], extra: [], checked: [] }; persist(); render();
  },
  'fav-manage': () => { sheetCtx.manage = !sheetCtx.manage; renderSheet(); },
  'fav-pin': (el) => {
    const p = new Set(S.favPinned || []); p.has(el.dataset.food) ? p.delete(el.dataset.food) : p.add(el.dataset.food);
    S.favPinned = [...p]; persist(); renderSheet();
  },
  'fav-hide': (el) => {
    S.favHidden = [...new Set([...(S.favHidden || []), el.dataset.food])];
    S.favPinned = (S.favPinned || []).filter((x) => x !== el.dataset.food); persist(); renderSheet();
  },
  'fav-reset': () => { S.favHidden = []; persist(); render(); toast('Favoris masqués rétablis.'); },
  'c-meal': (el) => { const d = composerState(); if (d.meal !== el.dataset.meal) { d.meal = el.dataset.meal; reprendreRepas(d); } persist(); render(); },
  'c-habit': (el) => {
    const h = habitualMeals(composerState().meal)[+el.dataset.i];
    composerState().items = withOil(h.ids.map((id) => ({ foodId: id, grams: 0 })));
    persist(); render();
  },
  'c-rest': () => { const d = composerState(); d.rest = !d.rest; persist(); render(); },
  'c-clear': () => { composerState().items = withOil([]); persist(); render(); },
  'c-remove': (el) => { const d = composerState(); d.items.splice(+el.dataset.idx, 1); persist(); render(); },
  'c-step': (el) => {
    const it = composerState().items[+el.dataset.idx]; const f = foods[it.foodId]; const dir = +el.dataset.dir;
    delete it.fatAdd;
    if (it.sprays != null) { it.sprays = Math.max(0, it.sprays + dir); it.grams = it.sprays * S.profile.sprayGrams; }
    else {
      const step = f.unit && f.unit.grams >= 20 ? f.unit.grams : STEP[f.cat] || 10;
      it.grams = Math.max(0, Math.round((it.grams + dir * step) / step) * step);
    }
    it.locked = true; persist(); render();
  },
  'lock': (el) => { const it = composerState().items[+el.dataset.idx]; it.locked = !it.locked; persist(); render(); },
  'c-eat': () => {
    const d = composerState();
    solveDraft();
    // « auto » garde le mode de l'aliment : en reprenant le repas, il redevient calculé.
    const items = d.items.filter((i) => i.grams > 0).map(({ foodId, grams, sprays, locked }) => ({ foodId, grams, ...(sprays ? { sprays } : {}), ...(locked ? {} : { auto: true }) }));
    St.getDay(S, d.date).meals[d.meal] = items;
    const meal = d.meal, repris = d.repris;
    S.draft = { date: d.date, meal: meal === 'midi' ? 'soir' : 'midi' };
    reprendreRepas(S.draft);
    persist(); location.hash = '#jour'; toast(`${meal === 'midi' ? 'Midi' : 'Soir'} ${repris ? 'mis à jour' : 'enregistré'}.`);
  },
  'save-weight': () => {
    const v = num(document.getElementById('w-kg').value);
    const date = document.getElementById('w-date').value;
    if (!v || v < 30 || v > 250 || !date) { toast('Poids invalide.'); return; }
    const fat = num(document.getElementById('w-fat').value) || null;
    if (fat && (fat < 3 || fat > 60)) { toast('Masse grasse en % (entre 3 et 60).'); return; }
    // Saisie de secours : même balance que les pesées automatiques, donc dans la même courbe.
    S.weights = S.weights.filter((w) => w.date !== date);
    S.weights.push({ date, value: v, fat, muscle: null, water: null, scale: 'maison', source: 'manuel' });
    persist(); render(); toast('Pesée enregistrée.');
  },
  'del-weight': (el) => { S.weights = S.weights.filter((w) => w.date !== el.dataset.date); persist(); render(); },
  'save-waist': () => {
    const v = num(document.getElementById('t-cm').value);
    const date = document.getElementById('t-date').value;
    if (!v || v < 40 || v > 200 || !date) { toast('Tour de taille invalide.'); return; }
    S.waist = S.waist.filter((w) => w.date !== date);
    S.waist.push({ date, value: v });
    persist(); render(); toast('Tour de taille enregistré.');
  },
  'add-phase': () => {
    const debut = document.getElementById('ph-date').value, type = document.getElementById('ph-type').value;
    if (!debut || !E.PHASES[type]) { toast('Phase invalide.'); return; }
    S.profile.phases = [...(S.profile.phases || []).filter((x) => x.debut !== debut), { debut, type }];
    persist(); render(); toast(`${E.PHASES[type]} à partir ${dateWith(debut, 'du', true)}.`);
  },
  'del-phase': (el) => { S.profile.phases = (S.profile.phases || []).filter((x) => x.debut !== el.dataset.debut); persist(); render(); },
  'pause-start': () => {
    const debut = document.getElementById('pa-debut').value, fin = document.getElementById('pa-fin').value;
    if (!debut || !fin || fin < debut || fin < St.today()) { toast('Dates de pause invalides.'); return; }
    if (ord(fin) - ord(debut) > 60) { toast('60 jours de pause au maximum.'); return; }
    S.pause = { debut, fin, reset: document.getElementById('pa-reset').checked };
    persist(); render(); syncRappels();
    toast(debut > St.today() ? 'Pause programmée.' : 'Forge est en pause. Profite !');
  },
  'pause-stop': () => {
    const hier = St.addDays(St.today(), -1);
    if (S.pause.debut > hier) S.pause = null; // pas encore commencée, ou commencée aujourd'hui : simple annulation
    else S.pause.fin = hier;
    persist(); render(); syncRappels(); toast(S.pause ? 'C’est reparti.' : 'Pause annulée.');
  },
  'depart': async (el) => {
    const d = departPret(); if (!d) return;
    el.disabled = true;
    const json = St.exportJson(S);
    // Archive durable dans Documents/Forge ; hors appli Android ou en cas d'échec, la copie du téléphone suffit.
    const ok = await Montre.autoBackup(`forge-avant-depart-${d}.json`, json).catch(() => null);
    if (!departPret()) return;
    if (replaceState(St.freshStart(S, d), DEPART_KEY, json)) toast(ok ? 'Nouveau départ ! Ancien carnet archivé dans Documents/Forge.' : 'Nouveau départ ! Ancien carnet archivé dans Forge.');
    else el.disabled = false;
  },
  'depart-non': () => { S.pause.reset = false; persist(); render(); toast('Tes données sont gardées.'); },
  'depart-annuler': () => {
    let old;
    try { old = St.importJson(localStorage.getItem(DEPART_KEY)); } catch { toast('Archive illisible : importe la copie de Documents/Forge.'); return; }
    const lost = lostDays(old);
    if (!confirm(`Reprendre l’ancien carnet ?${lost ? `\n⚠ ${plural(lost, 'jour')} saisi${lost > 1 ? 's' : ''} depuis le nouveau départ ne s’y trouve${lost > 1 ? 'nt' : ''} pas.` : ''}\nLe carnet actuel est gardé en copie sur le téléphone.`)) return;
    if (old.pause) old.pause.reset = false;
    if (replaceState(old, 'carnet.v1.avant-import')) toast('Ancien carnet repris.');
  },
  'fin-seche': () => {
    const t = St.today();
    S.profile.phases = [...(S.profile.phases || []).filter((x) => x.debut < t), { debut: t, type: 'maintien' }, { debut: St.addDays(t, 14), type: 'surplus' }];
    persist(); render(); toast('Sèche terminée : maintien 2 semaines, puis surplus.');
  },
  'del-waist': (el) => { S.waist = S.waist.filter((w) => w.date !== el.dataset.date); persist(); render(); },
  'adj': (el) => {
    const change = +el.dataset.change, ok = el.dataset.ok === '1';
    if (ok) S.profile.ajustement = (S.profile.ajustement || 0) + change;
    S.adjustments.push({ date: St.today(), change, accepted: ok });
    persist(); render(); toast(ok ? `Cible ajustée de ${change > 0 ? '+' : ''}${change} kcal.` : 'Proposition refusée, rien ne change.');
  },
  'plan-cheat': () => {
    const date = document.getElementById('ch-date').value;
    const meal = document.getElementById('ch-meal').value;
    const kcal = num(document.getElementById('ch-kcal').value);
    const diff = date ? ord(date) - ord(St.today()) : 0;
    if (!date || diff < 1 || diff > 7) { toast('Choisis un jour dans les 7 prochains jours.'); return; }
    if (!kcal || kcal < 300) { toast('Estimation en kcal invalide.'); return; }
    if (S.cheats.some((c) => Math.abs(ord(c.date) - ord(date)) < 7)) { toast('Un seul repas libre par semaine.'); return; }
    const normal = quotasFor(date)[meal].kcal;
    const extra = Math.max(0, Math.round(kcal - normal));
    const both = document.getElementById('ch-apres').checked;
    const days = Math.min(6, diff, both ? num(document.getElementById('ch-avant').value) : 6);
    const after = both ? num(document.getElementById('ch-nb-apres').value) : 0;
    const s = E.smoothCheatMeal(extra, days, 200, after);
    S.cheats.push({ date, meal, kcal: Math.round(kcal), extra, perDay: s.perDay, days, after, uncovered: s.uncovered });
    persist(); render(); toast(`Lissé : −${s.perDay} kcal par jour sur ${days} jour${days > 1 ? 's' : ''} avant${after ? ` et ${after} après` : ''}.`);
    syncRappels(); // rappel du matin du jour J
  },
  'ov-spread': (el) => {
    const day = St.getDay(S, viewDate);
    const extra = Math.round(dayTotals(viewDate).kcal - targetsFor(viewDate).kcal);
    const o = E.spreadOptions(extra).find((x) => x.days === +el.dataset.n);
    if (!o) return;
    S.reprises = (S.reprises || []).filter((x) => x.date !== viewDate);
    S.reprises.push({ date: viewDate, extra, perDay: o.perDay, days: o.days });
    day.overshoot = 'spread';
    persist(); render(); toast(`C’est noté : −${fmt(o.perDay)} kcal ${o.days === 1 ? 'demain' : `sur ${o.days} jours`}.`);
  },
  'ov-ignore': () => { St.getDay(S, viewDate).overshoot = 'ignore'; persist(); render(); },
  'ov-cancel': () => {
    S.reprises = (S.reprises || []).filter((x) => x.date !== viewDate);
    delete St.getDay(S, viewDate).overshoot; persist(); render();
  },
  'cheat-idea': (el) => {
    const c = CHEAT_IDEAS[+el.dataset.i];
    const input = document.getElementById('ch-kcal');
    input.value = c.kcal; input.scrollIntoView({ behavior: 'smooth', block: 'center' });
    toast(`${c.name} : ~${fmt(c.kcal)} kcal. Choisis le jour, puis Prévoir et lisser.`);
  },
  'del-cheat': (el) => { S.cheats = S.cheats.filter((c) => c.date !== el.dataset.date); persist(); render(); syncRappels(); },
  'pesees': async (el) => {
    el.disabled = true; el.textContent = 'Lecture de Health Connect…';
    try {
      const n = mergeWeights(await Montre.readWeights()), first = !S.pesesAuto;
      S.pesesAuto = true; persist(); render();
      toast(`${n ? `${n} pesée${n > 1 ? 's' : ''} importée${n > 1 ? 's' : ''}.` : 'Aucune nouvelle pesée : ouvre Renpho Health pour synchroniser la balance.'}${first ? ' Lecture automatique activée.' : ''}`);
    }
    catch (e) { render(); toast(/denied|permission|authoriz/i.test(String(e && e.message)) ? 'Accès refusé : autorise Forge (poids) dans Health Connect.' : 'Lecture des pesées impossible.'); }
  },
  'montre': async (el) => {
    el.disabled = true; el.textContent = 'Lecture de la montre…';
    try {
      const r = await Montre.readDay(viewDate);
      const day = St.getDay(S, viewDate);
      const got = [];
      if (r.steps > 0) { day.steps = r.steps; got.push(`${fmt(r.steps)} pas`); }
      if (r.activeKcal > 0) { day.activeKcal = r.activeKcal; got.push(`${fmt(r.activeKcal)} kcal actives`); }
      if (r.sleep > 0) { day.sleep = r.sleep; got.push(`${String(r.sleep).replace('.', ',')} h de sommeil`); }
      const sc = await detectSeances(true, true);
      const seance = sc?.found?.[viewDate];
      if (seance) got.push(`séance de ${fmt(seance.minutes)} min${sc.changed.includes(viewDate) ? ' (jour passé en séance)' : ''}`);
      if (sc?.error === 'version') got.push('séances : mets à jour Forge (1.4)');
      if (sc?.error === 'refus') got.push('séances : autorise « Exercice » dans Health Connect');
      persist(); render();
      toast(got.length ? `Montre : ${got.join(', ')}.` : 'Rien trouvé pour ce jour : synchronise Garmin Connect, puis réessaie.');
    } catch (e) {
      render();
      const m = String(e && e.message || e);
      toast(m.includes('absent') ? 'Health Connect n’est pas disponible sur ce téléphone.'
        : /denied|permission|authoriz/i.test(m) ? 'Accès refusé : autorise Forge dans Health Connect.' : `Lecture impossible : ${m}`);
    }
  },
  'export': async () => {
    const name = `forge-sauvegarde-${St.today()}.json`;
    const json = St.exportJson(S);
    const file = new File([json], name, { type: 'application/json' });
    let done = false;
    try { done = await Montre.shareBackup(name, json); }
    catch (e) { if (/cancel/i.test(String(e && e.message))) { toast('Sauvegarde annulée.'); return; } }
    if (!done && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Sauvegarde Forge' }); done = true; }
      catch (e) { if (e.name === 'AbortError') { toast('Sauvegarde annulée.'); return; } }
    }
    if (!done) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file); a.download = name;
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
    S.lastBackup = St.today(); persist(); render();
    toast(done ? 'Sauvegarde envoyée.' : 'Sauvegarde téléchargée (dossier Téléchargements).');
  },
  'rappel-toggle': async (el) => {
    const c = S.rappels[el.dataset.key]; c.on = !c.on; persist(); render();
    await syncRappels(c.on);
  },
  'rappel-allow': () => syncRappels(true),
  'auto-seance': async () => {
    S.profile.autoSeance = S.profile.autoSeance === false; persist(); render();
    if (S.profile.autoSeance) {
      const r = await detectSeances(true, true);
      if (r?.error) toast(r.error === 'refus' ? 'Accès aux séances refusé : autorise « Exercice » pour Forge dans Health Connect.' : 'Séances : mets à jour l’appli Android Forge (version 1.4).');
      else if (r) { const n = Object.keys(r.found).length; toast(n ? `${n} jour${n > 1 ? 's' : ''} de séance trouvé${n > 1 ? 's' : ''} sur 7 jours.` : 'Aucune séance de renforcement sur 7 jours : synchronise Garmin Connect.'); }
    }
  },

  'reset': () => {
    if (!confirm('Effacer toutes les données de ce téléphone ? Exporte d’abord une sauvegarde : c’est irréversible.')) return;
    localStorage.removeItem('carnet.v1'); S = St.load(); S.startDate = St.today(); blockSave = false; persist(); render(); syncRappels();
  },
};

document.addEventListener('click', (e) => {
  if (e.target === sheet) { stopScan(); sheetCtx = null; renderSheet(); return; }
  const el = e.target.closest('[data-action]');
  if (!el || el.tagName === 'INPUT') return;
  const fn = actions[el.dataset.action];
  if (fn) fn(el);
});

document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.id === 's-q') { sheetCtx.query = el.value; const pos = el.selectionStart; renderSheet(); const q = document.getElementById('s-q'); q.focus(); q.setSelectionRange(pos, pos); return; }
  if (el.dataset.pf) { sheetCtx.draft[el.dataset.pf] = el.value; return; }
  if (el.dataset.action === 's-grams') { sheetCtx.grams = num(el.value); sheetCtx.sprays = null; updateLive(); return; }
  if (el.dataset.action === 's-sprays') {
    const n = num(el.value); sheetCtx.sprays = n; sheetCtx.grams = n != null ? n * S.profile.sprayGrams : null;
    const g = document.getElementById('s-grams'); if (g) g.value = fmt(sheetCtx.grams, 1);
    updateLive();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'scan-code') { stopScan(); doLookup(e.target.value); }
});

document.addEventListener('change', (e) => {
  const el = e.target;
  // Cases à cocher avec une action (goûter, courses) : le clic les ignore, on agit au changement.
  if (el.type === 'checkbox' && actions[el.dataset.action]) { actions[el.dataset.action](el); return; }
  if (el.dataset.rappelHeure) {
    if (!/^\d{2}:\d{2}$/.test(el.value)) { render(); return; }
    S.rappels[el.dataset.rappelHeure].heure = el.value; persist(); syncRappels(true); return;
  }
  if (el.dataset.bind) {
    const day = St.getDay(S, viewDate);
    day[el.dataset.bind] = el.type === 'checkbox' ? el.checked : num(el.value);
    persist();
    if (el.type === 'checkbox') { render(); if (el.checked) document.getElementById('depassement')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    return;
  }
  if (el.dataset.budget !== undefined) { const v = num(el.value); if (v > 0) { S.claudeBudget = v; persist(); } render(); return; }
  if (el.dataset.prof0) {
    const v = num(el.value);
    if (v == null || v < 0 || v > 40) { toast('Valeur invalide.'); render(); return; }
    S.profile[el.dataset.prof0] = Math.round(v); persist(); render(); return;
  }
  if (el.dataset.prof) {
    const v = num(el.value);
    if (v == null || v <= 0) { toast('Valeur invalide.'); render(); return; }
    S.profile[el.dataset.prof] = v; persist(); render(); return;
  }
  if (el.dataset.action === 'sprays') {
    const it = composerState().items[+el.dataset.idx];
    const v = num(el.value);
    if (v == null || v < 0) { render(); return; }
    delete it.fatAdd; it.sprays = Math.round(v); it.grams = it.sprays * S.profile.sprayGrams; it.locked = true;
    persist(); render(); return;
  }
  if (el.dataset.action === 'grams') {
    const it = composerState().items[+el.dataset.idx];
    const v = num(el.value);
    if (v == null || v < 0) { render(); return; }
    delete it.fatAdd; it.grams = v; it.locked = true;
    if (it.sprays) it.sprays = Math.round(v / S.profile.sprayGrams);
    persist(); render(); return;
  }
  if (el.dataset.pf) { sheetCtx.draft[el.dataset.pf] = el.value; return; }
  if (el.dataset.action === 'label-file' && el.files[0]) { if (!sheetCtx.view) sheetCtx.view = 'unknown'; doReadLabel(el.files[0]); return; }
  if (el.dataset.apikey !== undefined) { el.value.trim() ? localStorage.setItem('carnet.apikey', el.value.trim()) : localStorage.removeItem('carnet.apikey'); toast(el.value.trim() ? 'Clé enregistrée sur ce téléphone.' : 'Clé supprimée.'); render(); return; }
  if (el.dataset.action === 'import' && el.files[0]) {
    const file = el.files[0]; el.value = '';
    file.text().then((txt) => {
      let next;
      try { next = St.importJson(txt); foodIndex(next.customFoods); }
      catch (err) { toast(err instanceof SyntaxError ? 'Ce fichier n’est pas une sauvegarde lisible.' : err.message); return; }
      const dates = Object.keys(next.days).sort(), last = dates.at(-1);
      const saisis = dates.filter((d) => hasEntries(next.days[d])), lost = lostDays(next);
      const msg = `Remplacer le carnet par cette sauvegarde ?\n${plural(saisis.length, 'jour')} saisi${saisis.length > 1 ? 's' : ''}${saisis.length > 1 ? `, du ${dateLabel(saisis[0])} au ${dateLabel(saisis.at(-1))}` : saisis.length ? `, le ${dateLabel(saisis[0])}` : ''}.`
        + (lost ? `\n⚠ ${plural(lost, 'jour')} saisi${lost > 1 ? 's' : ''} sur ce téléphone ne s’y trouve${lost > 1 ? 'nt' : ''} pas et ser${lost > 1 ? 'ont' : 'a'} perdu${lost > 1 ? 's' : ''}.` : '')
        + '\nLe carnet actuel est gardé en copie sur le téléphone.';
      if (!confirm(msg)) return;
      if (replaceState(next, 'carnet.v1.avant-import')) toast('Sauvegarde importée.');
    });
  }
});

// ---------- Routeur ----------

const screens = { jour: renderJour, composer: renderRepas, corps: renderCorps, bilan: renderBilan, reglages: renderReglages };

function render() {
  const tab = (location.hash || '#jour').slice(1);
  (screens[tab] || renderJour)();
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
}

window.addEventListener('hashchange', () => { window.scrollTo(0, 0); render(); });

// Appli restée ouverte en arrière-plan : après minuit, on revient sur le nouveau jour.
let shownToday = St.today();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  syncRappels(); // retour des paramètres Android : l'autorisation a peut-être changé
  detectSeances();
  autoPesees();
  autoBackupJour();
  const now = St.today();
  if (now === shownToday) return;
  const moved = viewDate === shownToday;
  if (moved) viewDate = now;
  shownToday = now;
  if (moved && sheetCtx) { stopScan(); sheetCtx = null; renderSheet(); }
  render();
});
persist();
render();
syncRappels();
detectSeances();
autoPesees();
autoBackupJour();

if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persisted()
    .then((ok) => ok || navigator.storage.persist())
    .then((ok) => { storageSafe = ok; if (location.hash === '#reglages') render(); })
    .catch(() => {});
}

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
