// Moteur nutrition du Carnet : calculs purs, sans accès au stockage ni à l'écran.

export const MEALS = [
  { id: 'petitdej', label: 'Petit-déjeuner' },
  { id: 'apres_seance', label: 'Après séance', onOnly: true },
  { id: 'midi', label: 'Midi', composable: true },
  { id: 'gouter', label: 'Goûter' },
  { id: 'soir', label: 'Soir', composable: true },
  { id: 'extra', label: 'Boissons et extras' },
];

export const round5 = (x) => Math.round(x / 5) * 5;
export const round10 = (x) => Math.round(x / 10) * 10;

// Métabolisme de base, formule de Mifflin-St Jeor.
export function bmr({ sexe, age, taille, poids }) {
  return 10 * poids + 6.25 * taille - 5 * age + (sexe === 'F' ? -161 : 5);
}

// Phases datées : la phase d'un jour est la dernière commencée à cette date (sans date : p.phase).
export const PHASES = { seche: 'Sèche', maintien: 'Maintien', surplus: 'Surplus' };
const byDebut = (a, b) => a.debut.localeCompare(b.debut);
export function phaseAt(p, date) {
  const past = date ? (p.phases || []).filter((x) => x.debut <= date) : [];
  return past.sort(byDebut).at(-1) || { type: p.phase || 'seche', debut: null };
}
export const nextPhase = (p, date) => (p.phases || []).filter((x) => x.debut > date).sort(byDebut)[0] || null;
// Écart à la maintenance : déficit en sèche, rien en maintien, surplus en prise.
export const ecartPhase = (p, type) => (type === 'seche' ? p.deficit : type === 'surplus' ? -(p.surplus ?? 200) : 0);

// Fin de sèche : tour de taille cible atteint, ou bloqué depuis 3 semaines alors que le poids moyen baisse encore.
// poidsAt(date) : moyenne de poids sur 7 jours à cette date.
export function finSeche(waist, cible, poidsAt) {
  const w = [...waist].sort((a, b) => a.date.localeCompare(b.date)), last = w.at(-1);
  if (!last) return null;
  if (cible && last.value <= cible) return 'cible';
  const old = w.filter((x) => toOrdinal(last.date) - toOrdinal(x.date) >= 21).at(-1);
  const pOld = old && poidsAt(old.date), pNow = poidsAt(last.date);
  if (old && old.value - last.value < 0.5 && pOld && pNow && pOld - pNow >= 0.5) return 'plateau';
  return null;
}

// Pause (fêtes, vacances) : { debut, fin, reset }, bornes comprises. Ni cible ni recalage ces jours-là.
export const inPause = (pause, date) => !!pause && date >= pause.debut && date <= pause.fin;

// Cibles d'une journée : calories et macros, selon la phase du jour.
export function dailyTargets(p, dayType, date) {
  let kcal = bmr(p) * p.coefActivite - ecartPhase(p, phaseAt(p, date).type) + (p.ajustement || 0);
  if (dayType === 'on') kcal += p.sportKcal * p.partRendue;
  const plancher = p.sexe === 'F' ? 1200 : 1500;
  kcal = Math.max(plancher, round10(kcal));
  const protein = Math.round(p.proteinesParKg * p.poids);
  const fat = Math.round(p.lipidesParKg * p.poids);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein, fat, carbs };
}

// Bilan énergétique : déficit, maintien ou surplus par rapport à la dépense estimée du jour.
// Maintien = métabolisme × activité + ajustements validés (recalage sur les pesées),
// plus la séance entière les jours de séance (celle lue sur la montre si elle existe).
export const MAINTIEN_BAND = 150;
export function maintenance(p, dayType, seanceKcal = null) {
  let kcal = bmr(p) * p.coefActivite + (p.ajustement || 0);
  if (dayType === 'on') kcal += seanceKcal > 0 ? seanceKcal : p.sportKcal;
  return round10(kcal);
}
const zoneOf = (delta, band) => (delta < -band ? 'deficit' : delta > band ? 'surplus' : 'maintien');
export function energyZone(eaten, maint, band = MAINTIEN_BAND) {
  const delta = Math.round(eaten - maint);
  return { delta, zone: zoneOf(delta, band) };
}
// Semaine : somme des écarts au maintien des journées comptées ; la zone se lit sur l'écart moyen par jour.
export const KCAL_PER_KG_FAT = 7700;
export function weekBalance(days, band = MAINTIEN_BAND) {
  if (!days.length) return null;
  const total = days.reduce((s, d) => s + Math.round(d.eaten - d.maint), 0);
  return { total, days: days.length, zone: zoneOf(total / days.length, band), kg: total / KCAL_PER_KG_FAT };
}

// Apports d'une quantité d'aliment.
export function nutrients(food, grams) {
  const r = grams / 100;
  return { kcal: food.k * r, p: food.p * r, g: food.g * r, l: food.l * r, f: (food.f || 0) * r };
}

export function sumItems(items, foods) {
  const t = { kcal: 0, p: 0, g: 0, l: 0, f: 0 };
  for (const it of items) {
    const food = foods[it.foodId];
    if (!food) continue;
    const n = nutrients(food, it.grams);
    t.kcal += n.kcal; t.p += n.p; t.g += n.g; t.l += n.l; t.f += n.f;
  }
  return t;
}

// Quotas du midi et du soir, une fois retirés les repas fixes de la journée.
// fixed = { kcal, p } des repas types (petit-déj, après séance, goûter).
// saute : repas fixe sauté ce jour-là (le goûter) ; ses calories et protéines vont moitié au midi, moitié au soir.
export function mealQuotas(targets, dayType, fixed, p, saute = null) {
  if (saute && (saute.kcal > 0 || saute.p > 0)) {
    const q = mealQuotas(targets, dayType, { kcal: fixed.kcal + saute.kcal, p: fixed.p + saute.p }, p);
    const k = Math.round(saute.kcal / 2), pr = Math.ceil(saute.p / 2);
    return { midi: { kcal: q.midi.kcal + k, protein: q.midi.protein + pr }, soir: { kcal: q.soir.kcal + Math.round(saute.kcal) - k, protein: q.soir.protein + pr } };
  }
  const remaining = Math.max(0, targets.kcal - fixed.kcal);
  const share = dayType === 'on' ? p.midiShareOn : p.midiShareOff;
  const midi = round5(remaining * share);
  const soir = remaining - midi;
  const remP = Math.max(0, targets.protein - fixed.p);
  const protein = Math.max(p.proteinesMinRepas, Math.ceil(remP / 2));
  return { midi: { kcal: midi, protein }, soir: { kcal: soir, protein } };
}

// Constructeur de repas : calcule les grammes des aliments non verrouillés pour tomber sur le quota.
// Calage sur ce qui est déjà noté : si le midi ou le soir est rempli (et pas l'autre),
// l'autre repas reprend ce qui reste de la journée, extras compris.
// L'écart est détaillé : ecartRepas (le repas noté) + extras = ecart.
export function calerRepas(quotas, meals, foods) {
  const q = { ...quotas };
  const filled = (id) => (meals[id] || []).length > 0;
  const extras = filled('extra') ? sumItems(meals.extra, foods).kcal : 0;
  for (const [done, other] of [['midi', 'soir'], ['soir', 'midi']]) {
    if (!q[done] || !q[other] || !filled(done) || filled(other)) continue;
    const s = sumItems(meals[done], foods);
    const ecart = Math.round(s.kcal - q[done].kcal + extras);
    const manqueP = Math.max(0, Math.round(q[done].protein - s.p));
    if (Math.abs(ecart) >= 30 || manqueP >= 5) {
      q[other] = { ...q[other], propose: Math.max(250, q[other].kcal - ecart), ecart, from: done,
        ecartRepas: Math.round(s.kcal - q[done].kcal), extras: Math.round(extras),
        protein: q[other].protein + Math.min(10, manqueP) };
    }
  }
  return q;
}

export function solveMeal(items, quota, foods, opts = {}) {
  const defaultProtein = opts.defaultProtein ?? 150;
  const defaultVeg = opts.defaultVeg ?? 200;
  // Le gras ajouté pour le plancher de lipides est repris à chaque calcul : jamais cumulé, retiré si le plancher baisse.
  const res = items.map((i) => { const c = { ...i }; if (c.fatAdd) { c.grams = Math.max(0, c.grams - c.fatAdd); delete c.fatAdd; } return c; });
  const cat = (i) => foods[i.foodId].cat;
  const free = res.filter((i) => !i.locked);
  const veg = free.filter((i) => cat(i) === 'legume');
  const prot = free.filter((i) => cat(i) === 'proteine');
  const starch = free.filter((i) => cat(i) === 'feculent');
  const others = free.filter((i) => !['legume', 'proteine', 'feculent'].includes(cat(i)));

  veg.forEach((i) => { i.grams = defaultVeg / veg.length; });
  prot.forEach((i) => { i.grams = defaultProtein / prot.length; });
  others.forEach((i) => { i.grams = i.grams || foods[i.foodId].unit?.grams || 100; });
  starch.forEach((i) => { i.grams = 0; });

  const weights = starch.length === 2 ? [0.7, 0.3] : starch.map(() => 1 / starch.length);
  // Plancher de lipides : un aliment gras laissé en « Auto », sinon l'huile de cuisson (pulvérisations en plus).
  // L'huile ne bouge que si tu en mets (0 pulvérisation = pas d'huile).
  const fatSrc = quota.fatMin > 0 ? (free.filter((i) => !['legume', 'feculent'].includes(cat(i)) && foods[i.foodId].l >= 5)
    .sort((a, b) => foods[b.foodId].l - foods[a.foodId].l)[0] || res.find((i) => i.sprays > 0)) : null;
  const sprayG = (f) => opts.sprayGrams ?? f.unit?.grams ?? 0.6;
  const fillStarch = () => {
    const nonStarch = sumItems(res.filter((i) => !starch.includes(i)), foods);
    const budget = Math.max(0, quota.kcal - nonStarch.kcal);
    starch.forEach((i, idx) => {
      i.grams = (budget * weights[idx]) / foods[i.foodId].k * 100;
    });
  };
  for (let pass = 0; pass < 6; pass++) {
    fillStarch();
    if (fatSrc) {
      const t = sumItems(res, foods);
      const goal = quota.fatMin + 1; // marge pour les arrondis
      if (t.l < goal - 0.5) {
        const f = foods[fatSrc.foodId], oil = fatSrc.sprays != null;
        const base = fatSrc.grams - (fatSrc.fatAdd || 0);
        let add = Math.min(oil ? 15 : 60, (fatSrc.fatAdd || 0) + (goal - t.l) / f.l * 100); // au plus 15 g d'huile ou 60 g d'aliment en plus
        add = oil ? Math.ceil(add / sprayG(f)) * sprayG(f) : Math.ceil(add / 5) * 5;
        fatSrc.fatAdd = Math.round(add * 10) / 10; fatSrc.grams = Math.round((base + add) * 10) / 10;
      }
    }
    const tot = sumItems(res, foods);
    if (tot.p < quota.protein && prot.length) {
      const missing = quota.protein - tot.p;
      prot.forEach((i) => {
        const add = (missing / prot.length) / foods[i.foodId].p * 100;
        i.grams = Math.min(400, i.grams + add);
      });
    }
  }
  fillStarch();
  free.forEach((i) => { i.grams = Math.max(0, round5(i.grams)); });
  const totals = sumItems(res, foods);
  return { items: res, totals, delta: totals.kcal - quota.kcal };
}

// Poids cru équivalent pour un aliment pesé cuit.
export function rawGrams(food, grams) {
  return food.ratio ? grams / food.ratio : null;
}

// Moyenne mobile sur 7 jours glissants (dates ISO).
export function movingAverage(points, days = 7) {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  return sorted.map((pt) => {
    const end = toOrdinal(pt.date);
    const win = sorted.filter((q) => { const o = toOrdinal(q.date); return o <= end && o > end - days; });
    return { date: pt.date, value: win.reduce((s, q) => s + q.value, 0) / win.length };
  });
}

export function toOrdinal(iso) {
  return Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000);
}

// Pente (kg par jour) par moindres carrés.
export function slope(points) {
  const n = points.length;
  if (n < 2) return 0;
  const xs = points.map((pt) => toOrdinal(pt.date));
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = points.reduce((a, pt) => a + pt.value, 0) / n;
  let num = 0, den = 0;
  points.forEach((pt, i) => { num += (xs[i] - mx) * (pt.value - my); den += (xs[i] - mx) ** 2; });
  return den ? num / den : 0;
}

// Dépense réelle estimée à partir des apports saisis et de l'évolution du poids.
// intakes = [{date, kcal}] (journées saisies complètement), weights = [{date, value}].
// Les pesées des jours d'eau (après un écart) sont mises de côté, et la pente est robuste aux pics.
export function estimateTdee(intakes, weights, { exclude = new Set() } = {}) {
  if (intakes.length < 14) return null;
  const first = intakes.map((d) => d.date).sort()[0];
  const inWindow = weights.filter((x) => x.date >= first).sort((a, b) => a.date.localeCompare(b.date));
  const enough = (pts) => pts.length >= 4 && toOrdinal(pts[pts.length - 1].date) - toOrdinal(pts[0].date) >= 10;
  let w = inWindow.filter((x) => !exclude.has(x.date)), fallback = false;
  // Trop peu de pesées propres (3 par semaine, écarts fréquents) : on garde tout, la pente robuste encaisse les pics.
  if (!enough(w) && enough(inWindow)) { w = inWindow; fallback = true; }
  if (!enough(w)) return null;
  const avgIntake = intakes.reduce((s, d) => s + d.kcal, 0) / intakes.length;
  const kgPerDay = theilSen(w);
  return { tdee: avgIntake - kgPerDay * 7700, avgIntake, kgPerWeek: kgPerDay * 7, excluded: inWindow.length - w.length, used: w.length, fallback };
}

// Pente de Theil-Sen : médiane des pentes entre toutes les paires de pesées.
// Un pic d'eau isolé (sel, glycogène, repas libre) ne la fait presque pas bouger, contrairement aux moindres carrés.
export function theilSen(points) {
  const xs = points.map((pt) => toOrdinal(pt.date));
  const slopes = [];
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      if (xs[j] !== xs[i]) slopes.push((points[j].value - points[i].value) / (xs[j] - xs[i]));
    }
  }
  if (!slopes.length) return 0;
  slopes.sort((a, b) => a - b);
  const m = slopes.length >> 1;
  return slopes.length % 2 ? slopes[m] : (slopes[m - 1] + slopes[m]) / 2;
}

// ---------- Deux balances, jamais mélangées ----------
// Deux balances n'ont pas le même zéro (0,5 à 1 kg d'écart) : une courbe ou un calcul qui passe de l'une à l'autre
// verrait une fausse perte ou une fausse prise. scale : 'maison' (balance de la maison, lue dans Health Connect
// ou saisie en secours), 'basicfit' pour tout le reste (anciennes pesées saisies à la main).
export const scaleOf = (w) => w.scale || 'basicfit';
// Pesées de référence : celles de la balance maison dès qu'il y en a, toutes sinon.
export function refWeights(weights) {
  const m = weights.filter((w) => scaleOf(w) === 'maison');
  return m.length ? m : weights;
}

// Une pesée par jour à partir des relevés de Health Connect : kg et fat = [{ date, t (ISO), value, src }].
// La balance maison passe avant les autres, puis la pesée la plus tôt de la journée (à jeun).
// Le % de gras vient de la même balance, au plus près de la pesée retenue.
export function pickDailyWeights(kg, fat, maison) {
  const isM = (s) => maison.test(s.src || '');
  const byDate = {};
  for (const s of kg) (byDate[s.date] ||= []).push(s);
  return Object.keys(byDate).sort().map((date) => {
    const all = byDate[date], pref = all.filter(isM);
    const w = [...(pref.length ? pref : all)].sort((a, b) => a.t.localeCompare(b.t))[0];
    const gap = (x) => Math.abs(new Date(x.t) - new Date(w.t));
    const f = fat.filter((x) => x.date === date && x.src === w.src).sort((a, b) => gap(a) - gap(b))[0];
    return { date, value: Math.round(w.value * 20) / 20, fat: f ? Math.round(f.value * 10) / 10 : null, scale: isM(w) ? 'maison' : 'basicfit', src: w.src || null };
  }).filter((w) => w.value >= 30 && w.value <= 250);
}

// % de gras d'une même balance : la valeur d'une balance à impédance est approximative, sa tendance est fiable.
// Moyenne sur 7 jours, comparée à la première semaine depuis « depuis » (début de la sèche), ou depuis la première mesure.
export function fatProgress(points, depuis = null, exclude = new Set()) {
  const pts = points.filter((p) => p.fat && !exclude.has(p.date)).map((p) => ({ date: p.date, value: p.fat })).sort((a, b) => a.date.localeCompare(b.date));
  if (pts.length < 2) return null;
  const after = depuis ? pts.filter((p) => p.date >= depuis) : [];
  const from = (after.length ? after : pts)[0].date;
  const base = pts.filter((p) => p.date >= from && toOrdinal(p.date) < toOrdinal(from) + 7);
  const start = base.reduce((s, p) => s + p.value, 0) / base.length;
  const avg = movingAverage(pts);
  const now = avg[avg.length - 1].value;
  return { pts, avg, from, start, now, delta: now - start, mature: toOrdinal(pts[pts.length - 1].date) - toOrdinal(from) >= 7 };
}

// Après un écart (repas libre, dépassement), 2 à 4 jours d'eau : glycogène (≈ 3 g d'eau par gramme), sel, digestion.
export const WATER_DAYS = 3, WATER_SURPLUS = 400;
// Un dépassement compte pour l'eau à partir de +400 kcal sur la cible de base (gros apport de glucides et de sel).
export const isWaterEcart = (eaten, baseKcal) => eaten - baseKcal >= WATER_SURPLUS;
export const fromOrdinal = (o) => new Date(o * 86400000).toISOString().slice(0, 10);
export function waterDates(ecarts, days = WATER_DAYS) {
  const out = new Set();
  for (const d of ecarts) for (let k = 1; k <= days; k++) out.add(fromOrdinal(toOrdinal(d) + k));
  return out;
}
// Pause du recalage seulement si la dernière pesée est une pesée d'eau : reprise au premier jour propre.
export function waitAfterEcart(lastWeighDate, ecarts, days = WATER_DAYS) {
  if (!lastWeighDate) return null;
  const t = toOrdinal(lastWeighDate);
  const hit = ecarts.map(toOrdinal).filter((o) => t > o && t - o <= days);
  return hit.length ? fromOrdinal(Math.max(...hit) + days + 1) : null;
}

// Proposition d'ajustement de la cible : jamais appliquée sans validation.
export function proposeAdjustment(p, estimate, currentAvgTarget, date) {
  if (!estimate) return null;
  const desired = estimate.tdee - ecartPhase(p, phaseAt(p, date).type);
  let change = round10(desired - currentAvgTarget);
  change = Math.max(-150, Math.min(150, change));
  if (Math.abs(change) < 50) return null;
  return { change, tdee: Math.round(estimate.tdee), kgPerWeek: estimate.kgPerWeek };
}

// Lissage d'un repas libre prévu : retire l'excédent sur les jours d'avant
// (et, si demandé, sur les jours d'après), plafonné par jour.
export function smoothCheatMeal(extraKcal, daysBefore, capPerDay = 200, daysAfter = 0) {
  const n = Math.max(1, daysBefore + daysAfter);
  const perDay = Math.min(capPerDay, Math.ceil(extraKcal / n / 10) * 10);
  return { perDay, covered: perDay * n, uncovered: Math.max(0, extraKcal - perDay * n) };
}

// Dépassement constaté le soir : options de rattrapage sur les jours suivants.
// Chaque jour ne perd jamais plus que le plafond ; au-delà, le reste n'est pas rattrapé.
export const OVERSHOOT_MIN = 100;
export function spreadOptions(extraKcal, maxDays = 3, capPerDay = 200) {
  const out = [];
  for (let n = 1; n <= maxDays; n++) {
    const perDay = Math.ceil(extraKcal / n / 10) * 10;
    out.push({ days: n, perDay: Math.min(perDay, capPerDay), ok: perDay <= capPerDay });
  }
  if (!out.some((o) => o.ok)) out[maxDays - 1].ok = true; // très gros écart : 3 jours au plafond
  return out;
}

// Baisse du jour (lissage d'écart + reprise) : jamais plus de 200 kcal, jamais sous le plancher.
export const MAX_DAILY_REDUCTION = 200;
export function capReduction(minus, kcal, floor) {
  return Math.max(0, Math.min(MAX_DAILY_REDUCTION, minus, kcal - floor));
}

// Lecture d'un nombre saisi : virgule décimale et espaces des milliers acceptés.
export function parseNum(v) {
  const x = parseFloat(String(v ?? '').replace(/[\s\u00a0\u202f]/g, '').replace(',', '.'));
  return Number.isFinite(x) ? x : null;
}

// « Consommer les calories restantes » : ce que le repas doit apporter pour boucler la journée.
// target = cible du jour ; eaten = tout ce qui est noté ou réservé hors de ce repas.
export const REST_MIN = 250, REST_MAX = 1300;
export function restQuota(target, eaten, p) {
  const raw = Math.round(target.kcal - eaten.kcal);
  const kcal = Math.min(REST_MAX, Math.max(REST_MIN, raw));
  const fatFloor = Math.round(0.65 * p.poids); // ≈ 45 g pour 70 kg : minimum pour les hormones
  return {
    kcal, raw, clamped: raw < REST_MIN ? 'bas' : raw > REST_MAX ? 'haut' : null,
    protein: Math.max(p.proteinesMinRepas, Math.round(target.protein - eaten.p)),
    fatMin: Math.max(0, Math.round(fatFloor - eaten.l)),
  };
}

// Séances lues sur la montre (Health Connect) : renforcement, callisthénie, HIIT… de 20 min et plus.
// La marche, la course ou le vélo ne font pas un « jour de séance » au sens du programme.
export const SEANCE_TYPES = new Set(['strengthTraining', 'traditionalStrengthTraining', 'functionalStrengthTraining', 'calisthenics',
  'weightlifting', 'highIntensityIntervalTraining', 'crossTraining', 'coreTraining', 'bootCamp', 'gymnastics', 'mixedCardio']);
export const SEANCE_MIN = 20;
const localIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function seancesByDay(workouts) {
  const out = {};
  for (const w of workouts || []) {
    const minutes = Math.round((w.duration || 0) / 60);
    if (!SEANCE_TYPES.has(w.workoutType) || minutes < SEANCE_MIN) continue;
    const day = localIso(new Date(w.startDate));
    const o = out[day] || (out[day] = { minutes: 0, kcal: 0, types: [] });
    o.minutes += minutes; o.kcal += Math.round(w.totalEnergyBurned || 0);
    if (!o.types.includes(w.workoutType)) o.types.push(w.workoutType);
  }
  return out;
}
