import { bmr, dailyTargets, mealQuotas, solveMeal, sumItems, estimateTdee, proposeAdjustment, movingAverage, smoothCheatMeal, spreadOptions } from './engine.js';
import { foodIndex } from './foods.js';
import { DEFAULT_PROFILE, DEFAULT_TEMPLATES, load } from './store.js';
import { IDEAS } from './ideas.js';

const results = [];
function test(name, fn) {
  try { fn(); results.push({ name, ok: true }); }
  catch (e) { results.push({ name, ok: false, msg: e.message }); }
}
function eq(a, b, msg = '') { if (a !== b) throw new Error(`${msg} attendu ${b}, obtenu ${a}`); }
function near(a, b, tol, msg = '') { if (Math.abs(a - b) > tol) throw new Error(`${msg} attendu ${b} ± ${tol}, obtenu ${a.toFixed(1)}`); }

const foods = foodIndex();
const p = DEFAULT_PROFILE;

test('Métabolisme de base du profil (Mifflin-St Jeor)', () => near(bmr(p), 1586.5, 0.01));
test('Cible jour OFF = 1 740 kcal', () => eq(dailyTargets(p, 'off').kcal, 1740));
test('Cible jour ON = 1 890 kcal', () => eq(dailyTargets(p, 'on').kcal, 1890));
test('Protéines = 2 g/kg = 140 g', () => eq(dailyTargets(p, 'off').protein, 140));
test('Lipides = 0,8 g/kg = 56 g', () => eq(dailyTargets(p, 'off').fat, 56));
test('Plancher 1 500 kcal respecté', () => eq(dailyTargets({ ...p, deficit: 2000 }, 'off').kcal, 1500));
test('Ajustement validé appliqué', () => eq(dailyTargets({ ...p, ajustement: -100 }, 'off').kcal, 1640));

const tpl = (id) => DEFAULT_TEMPLATES.find((t) => t.id === id);
test('Petit-déjeuner type ≈ 565 kcal et 36 g de protéines', () => {
  const t = sumItems(tpl('pdj').items, foods);
  near(t.kcal, 565, 10, 'kcal'); near(t.p, 36, 2, 'protéines');
});
test('Goûter type (HiPro + 1 œuf) ≈ 160 kcal et 21 g de protéines', () => {
  const t = sumItems(tpl('gouter').items, foods);
  near(t.kcal, 160, 5, 'kcal'); near(t.p, 21, 1, 'protéines');
});
test('Pomme après séance ≈ 95 kcal', () => near(sumItems(tpl('pomme').items, foods).kcal, 95, 3));

test('Quotas jour ON : midi ≈ 570, soir ≈ 500', () => {
  const fixed = sumItems([...tpl('pdj').items, ...tpl('pomme').items, ...tpl('gouter').items], foods);
  const q = mealQuotas(dailyTargets(p, 'on'), 'on', { kcal: fixed.kcal, p: fixed.p }, p);
  near(q.midi.kcal, 570, 15, 'midi'); near(q.soir.kcal, 500, 15, 'soir');
  eq(q.midi.protein >= 35, true, 'protéines mini');
});

test('Constructeur : riz, poulet, brocolis, maïs + verrouillés tombent sur 640 kcal', () => {
  const items = [
    { foodId: 'riz' }, { foodId: 'poulet' }, { foodId: 'brocolis' }, { foodId: 'mais' },
    { foodId: 'fromage_blanc0', grams: 100, locked: true }, { foodId: 'huile_olive', grams: 5, locked: true },
  ];
  const r = solveMeal(items, { kcal: 640, protein: 35 }, foods);
  near(r.totals.kcal, 640, 12, 'kcal');
  eq(r.items.find((i) => i.foodId === 'poulet').grams, 150, 'poulet');
  eq(r.items.find((i) => i.foodId === 'fromage_blanc0').grams, 100, 'verrouillé');
  eq(r.items.every((i) => i.grams % 5 === 0 || i.locked), true, 'arrondi 5 g');
});

test('Constructeur : la viande monte si les protéines manquent', () => {
  const r = solveMeal([{ foodId: 'riz' }, { foodId: 'cabillaud' }], { kcal: 600, protein: 50 }, foods, { defaultProtein: 100 });
  eq(r.totals.p >= 48, true, `protéines ${r.totals.p.toFixed(0)}`);
});

test('Moyenne mobile 7 jours', () => {
  const pts = [{ date: '2026-12-01', value: 72 }, { date: '2026-12-03', value: 71 }, { date: '2026-12-10', value: 70 }];
  const m = movingAverage(pts);
  near(m[1].value, 71.5, 0.01); near(m[2].value, 70, 0.01);
});

test('Recalage : perte trop lente → proposition de baisse', () => {
  const intakes = [], weights = [];
  for (let d = 1; d <= 21; d++) {
    const date = `2026-11-${String(d).padStart(2, '0')}`;
    intakes.push({ date, kcal: 2050 });
    if (d % 3 === 0) weights.push({ date, value: 71 - d * 0.005 });
  }
  const est = estimateTdee(intakes, weights);
  const prop = proposeAdjustment(p, est, 1800);
  eq(prop !== null, true, 'proposition'); eq(prop.change < 0, true, 'baisse'); eq(prop.change >= -150, true, 'plafond');
});

test('Recalage : pas assez de données → aucune proposition', () => eq(estimateTdee([{ date: '2026-12-01', kcal: 2000 }], []), null));

test('Lissage repas libre : 1 000 kcal sur 6 jours = 170 kcal/jour', () => {
  const s = smoothCheatMeal(1000, 6); eq(s.perDay, 170); eq(s.uncovered, 0);
});
test('Lissage plafonné à 200 kcal/jour', () => eq(smoothCheatMeal(2000, 6).perDay, 200));
test('Lissage avant + après : 1 200 kcal sur 3 + 3 jours = 200 kcal/jour', () => {
  const s = smoothCheatMeal(1200, 3, 200, 3); eq(s.perDay, 200); eq(s.uncovered, 0);
});

test('Idées : tous les aliments existent dans la base', () => {
  const missing = IDEAS.flatMap((i) => [...i.foods, ...i.fixed.map((x) => x.foodId)]).filter((id) => !foods[id]);
  eq(missing.join(','), '', 'manquants');
});
test('Idées : chaque idée tombe sur le quota du midi', () => {
  for (const i of IDEAS) {
    const items = [...i.foods.map((id) => ({ foodId: id })), ...i.fixed.map((x) => ({ ...x, locked: true }))];
    const r = solveMeal(items, { kcal: 600, protein: 35 }, foods);
    near(r.totals.kcal, 600, 40, i.name);
  }
});

test('Migration : le profil de départ v1 passe au recalage', () => {
  localStorage.setItem('carnet.v1.test', '1');
  const old = { version: 1, profile: { ...DEFAULT_PROFILE, poids: 71, coefActivite: 1.5, proteinesParKg: 1.8, lipidesParKg: 0.85 } };
  const key = 'carnet.v1', backup = localStorage.getItem(key);
  localStorage.setItem(key, JSON.stringify(old));
  const s1 = load();
  localStorage.setItem(key, JSON.stringify({ ...old, profile: { ...old.profile, poids: 80 } }));
  const s2 = load();
  backup == null ? localStorage.removeItem(key) : localStorage.setItem(key, backup);
  localStorage.removeItem('carnet.v1.test');
  eq(s1.profile.coefActivite, 1.35, 'migré'); eq(s1.profile.poids, 69.9, 'poids');
  eq(s2.profile.coefActivite, 1.5, 'profil modifié à la main conservé');
});

test('Dépassement de 300 kcal : 2 ou 3 jours proposés, pas 1 (plafond 200)', () => {
  const o = spreadOptions(300);
  eq(o[0].ok, false, '1 jour'); eq(o[1].perDay, 150, '2 jours'); eq(o[2].perDay, 100, '3 jours');
});
test('Très gros dépassement : 3 jours au plafond', () => {
  const o = spreadOptions(1200).filter((x) => x.ok);
  eq(o.length, 1); eq(o[0].days, 3); eq(o[0].perDay, 200);
});

const out = document.getElementById('out');
test('Migration : petit-déj et goûter types remplacés', () => {
  const key = 'carnet.v1', backup = localStorage.getItem(key);
  const oldTpl = [{ id: 'pdj', name: 'Mon petit-déjeuner', meal: 'petitdej', items: [{ foodId: 'blanc_oeuf', grams: 33 }] },
    { id: 'gouter', name: 'Mon goûter', meal: 'gouter', items: [{ foodId: 'oeuf', grams: 100 }] }];
  localStorage.setItem(key, JSON.stringify({ version: 1, profileVersion: 2, profile: { ...DEFAULT_PROFILE }, templates: oldTpl }));
  const s1 = load();
  backup == null ? localStorage.removeItem(key) : localStorage.setItem(key, backup);
  const pdj = s1.templates.find((t) => t.meal === 'petitdej'), go = s1.templates.find((t) => t.meal === 'gouter');
  eq(pdj.items.some((i) => i.foodId === 'blanc_oeuf'), false, 'blanc retiré');
  eq(go.items.find((i) => i.foodId === 'oeuf').grams, 50, '1 œuf');
  eq(s1.templatesVersion, 2, 'version');
});

const ok = results.filter((r) => r.ok).length;
out.innerHTML = `<h1>${ok} / ${results.length} tests réussis</h1>` + results.map((r) =>
  `<p class="${r.ok ? 'ok' : 'ko'}">${r.ok ? 'OK' : 'ÉCHEC'} — ${r.name}${r.msg ? ' : ' + r.msg : ''}</p>`).join('');
