import { bmr, dailyTargets, mealQuotas, solveMeal, sumItems, estimateTdee, proposeAdjustment, movingAverage, smoothCheatMeal } from './engine.js';
import { foodIndex } from './foods.js';
import { DEFAULT_PROFILE, DEFAULT_TEMPLATES } from './store.js';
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

test('Métabolisme de base du profil (Mifflin-St Jeor)', () => near(bmr(p), 1597.5, 0.01));
test('Cible jour OFF = 2 000 kcal', () => eq(dailyTargets(p, 'off').kcal, 2000));
test('Cible jour ON = 2 150 kcal', () => eq(dailyTargets(p, 'on').kcal, 2150));
test('Protéines = 1,8 g/kg = 128 g', () => eq(dailyTargets(p, 'off').protein, 128));
test('Lipides = 0,85 g/kg = 60 g', () => eq(dailyTargets(p, 'off').fat, 60));
test('Plancher 1 500 kcal respecté', () => eq(dailyTargets({ ...p, deficit: 2000 }, 'off').kcal, 1500));
test('Ajustement validé appliqué', () => eq(dailyTargets({ ...p, ajustement: -100 }, 'off').kcal, 1900));

const tpl = (id) => DEFAULT_TEMPLATES.find((t) => t.id === id);
test('Petit-déjeuner type ≈ 610 kcal et 45 g de protéines', () => {
  const t = sumItems(tpl('pdj').items, foods);
  near(t.kcal, 610, 15, 'kcal'); near(t.p, 45, 3, 'protéines');
});
test('Goûter type ≈ 235 kcal', () => near(sumItems(tpl('gouter').items, foods).kcal, 235, 10));
test('Pomme après séance ≈ 95 kcal', () => near(sumItems(tpl('pomme').items, foods).kcal, 95, 3));

test('Quotas jour ON : midi ≈ 640, soir ≈ 570', () => {
  const fixed = sumItems([...tpl('pdj').items, ...tpl('pomme').items, ...tpl('gouter').items], foods);
  const q = mealQuotas(dailyTargets(p, 'on'), 'on', { kcal: fixed.kcal, p: fixed.p }, p);
  near(q.midi.kcal, 640, 15, 'midi'); near(q.soir.kcal, 570, 15, 'soir');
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
  const prop = proposeAdjustment(p, est, 2060);
  eq(prop !== null, true, 'proposition'); eq(prop.change < 0, true, 'baisse'); eq(prop.change >= -150, true, 'plafond');
});

test('Recalage : pas assez de données → aucune proposition', () => eq(estimateTdee([{ date: '2026-12-01', kcal: 2000 }], []), null));

test('Lissage repas libre : 1 000 kcal sur 6 jours = 170 kcal/jour', () => {
  const s = smoothCheatMeal(1000, 6); eq(s.perDay, 170); eq(s.uncovered, 0);
});
test('Lissage plafonné à 200 kcal/jour', () => eq(smoothCheatMeal(2000, 6).perDay, 200));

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

const out = document.getElementById('out');
const ok = results.filter((r) => r.ok).length;
out.innerHTML = `<h1>${ok} / ${results.length} tests réussis</h1>` + results.map((r) =>
  `<p class="${r.ok ? 'ok' : 'ko'}">${r.ok ? 'OK' : 'ÉCHEC'} — ${r.name}${r.msg ? ' : ' + r.msg : ''}</p>`).join('');
