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

// Cibles d'une journée : calories et macros.
export function dailyTargets(p, dayType) {
  let kcal = bmr(p) * p.coefActivite - p.deficit + (p.ajustement || 0);
  if (dayType === 'on') kcal += p.sportKcal * p.partRendue;
  const plancher = p.sexe === 'F' ? 1200 : 1500;
  kcal = Math.max(plancher, round10(kcal));
  const protein = Math.round(p.proteinesParKg * p.poids);
  const fat = Math.round(p.lipidesParKg * p.poids);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein, fat, carbs };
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
export function mealQuotas(targets, dayType, fixed, p) {
  const remaining = Math.max(0, targets.kcal - fixed.kcal);
  const share = dayType === 'on' ? p.midiShareOn : p.midiShareOff;
  const midi = round5(remaining * share);
  const soir = remaining - midi;
  const remP = Math.max(0, targets.protein - fixed.p);
  const protein = Math.max(p.proteinesMinRepas, Math.ceil(remP / 2));
  return { midi: { kcal: midi, protein }, soir: { kcal: soir, protein } };
}

// Constructeur de repas : calcule les grammes des aliments non verrouillés pour tomber sur le quota.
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
export function estimateTdee(intakes, weights) {
  if (intakes.length < 14) return null;
  const first = intakes.map((d) => d.date).sort()[0];
  const w = weights.filter((x) => x.date >= first);
  if (w.length < 4) return null;
  const span = toOrdinal(w[w.length - 1].date) - toOrdinal(w[0].date);
  if (span < 10) return null;
  const avgIntake = intakes.reduce((s, d) => s + d.kcal, 0) / intakes.length;
  const kgPerDay = slope(w);
  return { tdee: avgIntake - kgPerDay * 7700, avgIntake, kgPerWeek: kgPerDay * 7 };
}

// Proposition d'ajustement de la cible : jamais appliquée sans validation.
export function proposeAdjustment(p, estimate, currentAvgTarget) {
  if (!estimate) return null;
  const desired = estimate.tdee - p.deficit;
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
