import { bmr, dailyTargets, mealQuotas, solveMeal, sumItems, estimateTdee, proposeAdjustment, movingAverage, smoothCheatMeal, spreadOptions } from './engine.js';
import { foodIndex } from './foods.js';
import { DEFAULT_PROFILE, DEFAULT_TEMPLATES, load } from './store.js';
import { IDEAS } from './ideas.js';
import * as Eng from './engine.js';
import * as St from './store.js';
import * as R from './rappels.js';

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

// ---------- Robustesse des données (revue du 17/12/2026) ----------
function withStorage(fn) {
  const saved = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); saved[k] = localStorage.getItem(k); }
  try { return fn(); } finally { localStorage.clear(); for (const [k, v] of Object.entries(saved)) localStorage.setItem(k, v); }
}
const rescueKeys = () => Object.keys({ ...localStorage }).filter((k) => k.startsWith('carnet.v1.illisible'));

test('Sauvegarde illisible : copie de secours gardée, rien d’écrasé', () => withStorage(() => {
  localStorage.setItem('carnet.v1', '{"version":1,"profile":{"poids":70');
  const s = St.load();
  eq(St.loadError?.(), true, 'erreur signalée');
  eq(rescueKeys().length, 1, 'copie de secours');
  eq(localStorage.getItem(rescueKeys()[0]), '{"version":1,"profile":{"poids":70', 'contenu copié');
  eq(typeof s.days, 'object', 'état utilisable');
}));
test('Sauvegarde « null » : pas de plantage, copie gardée', () => withStorage(() => {
  localStorage.setItem('carnet.v1', 'null');
  St.load();
  eq(St.loadError?.(), true, 'erreur signalée'); eq(rescueKeys().length, 1, 'copie');
}));
test('Chargement normal : pas d’erreur et copie du jour précédent gardée', () => withStorage(() => {
  const raw = JSON.stringify({ version: 1, profile: { ...DEFAULT_PROFILE }, days: { '2026-12-01': { meals: {} } } });
  localStorage.setItem('carnet.v1', raw); localStorage.removeItem('carnet.v1.veille');
  St.load();
  eq(St.loadError?.(), false, 'pas d’erreur');
  eq(JSON.parse(localStorage.getItem('carnet.v1.veille') || '{}').raw, raw, 'copie de la veille');
}));
test('Récupération en attente : la copie de la veille n’est pas écrasée', () => withStorage(() => {
  localStorage.setItem('carnet.v1.veille', JSON.stringify({ date: '2026-01-01', raw: 'BONNE' }));
  localStorage.setItem('carnet.v1', JSON.stringify({ version: 1, profile: {}, restoreOffer: true }));
  St.load();
  eq(JSON.parse(localStorage.getItem('carnet.v1.veille')).raw, 'BONNE', 'copie intacte');
}));
test('Sauvegarde illisible, téléphone plein : signalé, sans copie', () => withStorage(() => {
  localStorage.setItem('carnet.v1', '{abîmé');
  const real = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) { if (k.includes('illisible')) throw new Error('QuotaExceededError'); return real.call(this, k, v); };
  try { St.load(); } finally { Storage.prototype.setItem = real; }
  eq(St.loadError?.(), true, 'erreur'); eq(St.rescueSaved?.(), false, 'copie impossible signalée');
}));
test('Sauvegardes illisibles : seule la plus récente est gardée', () => withStorage(() => {
  localStorage.setItem('carnet.v1.illisible-1', 'ANCIENNE');
  localStorage.setItem('carnet.v1', '{abîmé-2');
  St.load();
  eq(rescueKeys().length, 1, 'une seule copie'); eq(localStorage.getItem(rescueKeys()[0]), '{abîmé-2', 'la plus récente');
  eq(St.rescueSaved?.(), true, 'copie faite');
}));
const bk = (extra) => JSON.stringify({ version: 1, profile: { poids: 70 }, days: {}, ...extra });
const throws = (fn) => { try { fn(); } catch { return true; } return false; };
test('Import : refuse des jours illisibles', () => eq(throws(() => St.importJson(bk({ days: null }))), true));
test('Import : refuse une liste d’aliments perso invalide', () => eq(throws(() => St.importJson(bk({ customFoods: {} }))), true));
test('Import : profil complété avec les valeurs par défaut', () => eq(St.importJson(bk({})).profile.proteinesParKg, DEFAULT_PROFILE.proteinesParKg));

test('Lissage : baisses cumulées plafonnées à 200 kcal par jour', () => eq(Eng.capReduction?.(350, 1740, 1500), 200));
test('Lissage : plancher du jour respecté (ON 1 700)', () => eq(Eng.capReduction?.(350, 1890, 1700), 190));
test('Lissage : petite baisse inchangée', () => eq(Eng.capReduction?.(120, 1740, 1500), 120));

test('Saisie : 1 200 g avec espace des milliers', () => eq(Eng.parseNum?.('1 200'), 1200));
test('Saisie : virgule décimale et champ vide', () => { eq(Eng.parseNum?.('1,5'), 1.5); eq(Eng.parseNum?.(''), null); });

test('Rappels : réglages de départ → soir, tour de taille, sauvegarde', () => {
  const plan = R.planRappels(R.DEFAULT_RAPPELS);
  eq(plan.map((n) => n.id).join(','), '101,102,103', 'rappels actifs');
  const soir = plan.find((n) => n.id === 101);
  eq(soir.schedule.on.hour, 21, 'heure'); eq(soir.schedule.on.minute, 30, 'minute'); eq(soir.schedule.on.weekday, undefined, 'tous les jours');
  eq(plan.find((n) => n.id === 102).schedule.on.weekday, 2, 'lundi');
});
test('Rappels : un rappel coupé n’est pas programmé, une heure modifiée est suivie', () => {
  const plan = R.planRappels({ ...R.DEFAULT_RAPPELS, soir: { on: false, heure: '21:30' }, pesee: { on: true, heure: '06:15' } });
  eq(plan.some((n) => n.id === 101), false, 'soir coupé');
  const p = plan.find((n) => n.id === 104); eq(p.schedule.on.hour, 6); eq(p.schedule.on.minute, 15);
});

test('Import d’une ancienne sauvegarde : réglages des rappels complétés', () => eq(St.importJson(bk({})).rappels?.soir?.heure, R.DEFAULT_RAPPELS.soir.heure));
test('Export : la récupération en attente n’est pas exportée', () => eq(JSON.parse(St.exportJson({ version: 1, profile: {}, restoreOffer: true })).restoreOffer, undefined));
test('Import : une récupération en attente dans le fichier est ignorée', () => eq(St.importJson(bk({ restoreOffer: true })).restoreOffer, undefined));

test('Import : heure de rappel illisible remplacée par celle de départ', () => eq(St.importJson(bk({ rappels: { soir: { on: true, heure: 'xx' } } })).rappels.soir.heure, R.DEFAULT_RAPPELS.soir.heure));
// ---- Consommer les calories restantes ----
const PROF = { ...DEFAULT_PROFILE, poids: 69.9 };
test('Reste de la journée : calories, protéines et plancher de lipides', () => {
  const q = Eng.restQuota?.({ kcal: 1740, protein: 140 }, { kcal: 940, p: 85, l: 30 }, PROF);
  eq(q?.kcal, 800, 'kcal'); eq(q?.protein, 55, 'protéines'); eq(q?.fatMin, 15, 'lipides manquants (plancher 45 g)');
});
test('Reste trop petit : repas d’au moins 250 kcal, signalé', () => {
  const q = Eng.restQuota?.({ kcal: 1740, protein: 140 }, { kcal: 1590, p: 130, l: 60 }, PROF);
  eq(q?.kcal, 250, 'kcal'); eq(q?.clamped, 'bas'); eq(q?.fatMin, 0, 'plancher déjà atteint'); eq(q?.protein, 35, 'protéines minimum d’un repas');
});
test('Reste trop grand : repas plafonné à 1 300 kcal, signalé', () => {
  const q = Eng.restQuota?.({ kcal: 1890, protein: 140 }, { kcal: 300, p: 20, l: 10 }, PROF);
  eq(q?.kcal, 1300); eq(q?.clamped, 'haut');
});
test('Repas calé sur le reste : kcal pile, protéines et lipides atteints', () => {
  const items = [{ foodId: 'poulet', grams: 0 }, { foodId: 'riz', grams: 0 }, { foodId: 'haricots_verts', grams: 0 },
    { foodId: 'huile_olive', grams: 3, sprays: 5, locked: true }];
  const r = solveMeal(items, { kcal: 800, protein: 55, fatMin: 15 }, foods);
  const ok = Math.abs(r.totals.kcal - 800) <= 20 && r.totals.p >= 53 && r.totals.l >= 14.5;
  eq(ok, true, `kcal ${Math.round(r.totals.kcal)}, P ${Math.round(r.totals.p)}, L ${Math.round(r.totals.l)}`);
});
test('Plancher de lipides : jamais plus de 15 g d’huile ajoutée', () => {
  const items = [{ foodId: 'poulet', grams: 0 }, { foodId: 'riz', grams: 0 }, { foodId: 'huile_olive', grams: 3, sprays: 5, locked: true }];
  const r = solveMeal(items, { kcal: 800, protein: 55, fatMin: 40 }, foods);
  eq(r.items.find((i) => i.foodId === 'huile_olive').grams - 3 <= 15, true, 'au plus 15 g en plus des 3 g réglés');
  eq(Math.abs(r.totals.kcal - 800) <= 20, true, 'kcal toujours pile');
});
test('Sans plancher de lipides, l’huile n’est pas touchée', () => {
  const items = [{ foodId: 'poulet', grams: 0 }, { foodId: 'riz', grams: 0 }, { foodId: 'huile_olive', grams: 3, sprays: 5, locked: true }];
  eq(solveMeal(items, { kcal: 600, protein: 40 }, foods).items.find((i) => i.foodId === 'huile_olive').sprays, 5);
});

const oilOf = (r) => r.items.find((i) => i.foodId === 'huile_olive');
const meal = (oil) => [{ foodId: 'poulet', grams: 0 }, { foodId: 'riz', grams: 0 }, { foodId: 'huile_olive', grams: oil * 0.6, sprays: oil, locked: true }];
test('Plancher de lipides retiré : l’huile revient au réglage', () => {
  const r1 = solveMeal(meal(5), { kcal: 800, protein: 55, fatMin: 15 }, foods);
  const r2 = solveMeal(r1.items, { kcal: 800, protein: 55 }, foods);
  eq(oilOf(r2).grams, 3, 'grammes'); eq(oilOf(r2).sprays, 5, 'pulvérisations');
});
test('Plancher de lipides : le fromage ajouté est retiré quand le plancher baisse', () => {
  const items = [{ foodId: 'poulet', grams: 0 }, { foodId: 'riz', grams: 0 }, { foodId: 'emmental', grams: 30 }];
  const r1 = solveMeal(items, { kcal: 800, protein: 55, fatMin: 25 }, foods);
  const r2 = solveMeal(r1.items, { kcal: 800, protein: 55 }, foods);
  eq(r1.items[2].grams > 30, true, 'fromage augmenté'); eq(r2.items[2].grams, 30, 'puis remis');
});
test('Plancher de lipides : 0 pulvérisation choisie reste 0', () => eq(oilOf(solveMeal(meal(0), { kcal: 800, protein: 55, fatMin: 15 }, foods)).grams, 0));
test('Plancher de lipides : une huile déjà généreuse n’est pas réduite', () => eq(oilOf(solveMeal(meal(30), { kcal: 800, protein: 55, fatMin: 5 }, foods)).grams >= 18, true));

// ---- Balance : pics d'eau après un écart ----
const isoDay = (n) => new Date(Date.UTC(2026, 10, 1 + n)).toISOString().slice(0, 10); // 1er nov. + n jours
const descente = (n, pente = -0.05) => Array.from({ length: n }, (_, i) => ({ date: isoDay(i), value: 72 + pente * i }));
test('Pente robuste : deux pesées gonflées par l’eau ne la faussent pas', () => {
  const pts = descente(14); pts[12].value += 1.5; pts[13].value += 1.2;
  const s = Eng.theilSen?.(pts);
  eq(Math.abs(s - -0.05) < 0.01, true, `pente ${s?.toFixed?.(3)} au lieu de −0,050 kg/jour`);
});
test('Pente robuste : pesées peu nombreuses (3 par semaine)', () => {
  const pts = descente(28).filter((_, i) => i % 7 === 0 || i % 7 === 2 || i % 7 === 4); pts[pts.length - 1].value += 1.5;
  eq(Math.abs(Eng.theilSen?.(pts) - -0.05) < 0.012, true);
});
test('Jours d’eau : les 3 jours qui suivent un écart', () => {
  const w = Eng.waterDates?.([isoDay(5)]);
  eq([...(w || [])].sort().join(','), [isoDay(6), isoDay(7), isoDay(8)].join(','));
});
test('Dépense estimée : pesées d’eau mises de côté et comptées', () => {
  const intakes = Array.from({ length: 14 }, (_, i) => ({ date: isoDay(i), kcal: 1800 }));
  const pts = descente(14); pts[11].value += 1.5; pts[12].value += 1.2;
  const est = Eng.estimateTdee(intakes, pts, { exclude: Eng.waterDates?.([isoDay(10)]) });
  eq(est?.excluded, 3, 'pesées des jours 11, 12 et 13 mises de côté');
  eq(Math.abs(est.tdee - (1800 + 0.05 * 7700)) < 60, true, `dépense ${Math.round(est.tdee)} au lieu de 2 185`);
});
test('Pause seulement si la dernière pesée est une pesée d’eau', () => {
  eq(Eng.waitAfterEcart(isoDay(12), [isoDay(3), isoDay(10)]), isoDay(14), 'dernière pesée au jour 12 : attendre le jour 14');
  eq(Eng.waitAfterEcart(isoDay(15), [isoDay(10)]), null, 'pesée propre après l’eau : pas de pause');
  eq(Eng.waitAfterEcart(isoDay(9), [isoDay(10)]), null, 'pesée avant l’écart : pas de pause');
  eq(Eng.waitAfterEcart(null, [isoDay(10)]), null, 'aucune pesée');
});
test('Trop de pesées d’eau : calcul quand même, sur toutes, signalé', () => {
  const intakes = Array.from({ length: 14 }, (_, i) => ({ date: isoDay(i), kcal: 1800 }));
  const pts = [0, 4, 7, 11, 13].map((i) => descente(14)[i]);
  const est = Eng.estimateTdee(intakes, pts, { exclude: new Set([isoDay(4), isoDay(7), isoDay(11)]) });
  eq(est?.fallback, true, 'repli signalé'); eq(est?.used, 5, 'toutes les pesées');
  eq(Math.abs(est.tdee - 2185) < 60, true);
});
test('Écart pour l’eau : +400 kcal au-dessus de la cible de base', () => {
  eq(Eng.isWaterEcart?.(2150, 1740), true); eq(Eng.isWaterEcart?.(1900, 1740), false);
});

// ---- Rappel du repas libre ----
const NOW = new Date('2026-12-17T10:00:00');
test('Rappel repas libre : le matin du jour J, à l’heure réglée', () => {
  const plan = R.planRappels(R.DEFAULT_RAPPELS, { cheats: [{ date: '2026-12-21', meal: 'soir', kcal: 1600 }], now: NOW });
  const n = plan.find((x) => x.id === 201);
  eq(!!n, true, 'programmé');
  eq(n && new Date(n.schedule.at).getTime(), new Date('2026-12-21T08:00:00').getTime(), 'le 21 à 8 h');
  eq(/ce soir/.test(n?.body) && String(n?.body).replace(/\s/g, '').includes('1600kcal'), true, n?.body);
});
test('Rappel repas libre : rien pour un repas passé ou si le rappel est coupé', () => {
  const cheats = [{ date: '2026-12-10', meal: 'soir', kcal: 1600 }, { date: '2026-12-17', meal: 'midi', kcal: 1200 }];
  eq(R.planRappels(R.DEFAULT_RAPPELS, { cheats, now: NOW }).filter((x) => x.id >= 200).length, 0, '8 h déjà passée aujourd’hui');
  eq(R.planRappels({ ...R.DEFAULT_RAPPELS, libre: { on: false, heure: '08:00' } }, { cheats: [{ date: '2026-12-21', meal: 'soir', kcal: 1600 }], now: NOW }).filter((x) => x.id >= 200).length, 0, 'coupé');
});

// ---- Séances lues sur la montre ----
const wk = (type, start, min, kcal) => ({ workoutType: type, startDate: start, endDate: start, duration: min * 60, totalEnergyBurned: kcal });
test('Séance : renforcement ou HIIT de 20 min et plus, pas la marche', () => {
  const d = Eng.seancesByDay?.([wk('strengthTraining', '2026-12-15T18:00:00', 52, 380), wk('walking', '2026-12-16T12:00:00', 60, 250),
    wk('highIntensityIntervalTraining', '2026-12-17T07:00:00', 12, 120), wk('calisthenics', '2026-12-17T18:30:00', 45, 300)]);
  eq(Object.keys(d || {}).sort().join(','), '2026-12-15,2026-12-17', 'jours de séance');
  eq(d?.['2026-12-15']?.minutes, 52); eq(d?.['2026-12-15']?.kcal, 380);
  eq(d?.['2026-12-17']?.minutes, 45, 'HIIT de 12 min ignoré');
});

// ---- Bilan énergétique : déficit, maintien, surplus ----
test('Maintien jour de repos = 2 140 kcal (cible + déficit)', () => eq(Eng.maintenance(p, 'off'), 2140));
test('Maintien jour de séance : séance entière ajoutée (2 440)', () => eq(Eng.maintenance(p, 'on'), 2440));
test('Maintien jour de séance : kcal de la montre si connues', () => eq(Eng.maintenance(p, 'on', 380), 2520));
test('Maintien : ajustement validé repris', () => eq(Eng.maintenance({ ...p, ajustement: -100 }, 'off'), 2040));
test('Zones : déficit, maintien, surplus à ±150 kcal', () => {
  eq(Eng.energyZone(1740, 2140).zone, 'deficit');
  eq(Eng.energyZone(2290, 2140).zone, 'maintien', 'pile à +150');
  eq(Eng.energyZone(2000, 2140).zone, 'maintien');
  eq(Eng.energyZone(2400, 2140).zone, 'surplus');
  eq(Eng.energyZone(2400, 2140).delta, 260);
});
test('Au-dessus de la cible mais sous le maintien : pas un surplus', () => eq(Eng.energyZone(2050, 2140).zone, 'maintien'));
test('Semaine : un jour de surplus compensé par les autres', () => {
  const w = Eng.weekBalance([{ eaten: 1750, maint: 2140 }, { eaten: 1800, maint: 2140 }, { eaten: 2900, maint: 2440 }]);
  eq(w.total, -270); eq(w.zone, 'maintien', 'moyenne −90 par jour'); near(w.kg, -0.035, 0.001);
  eq(Eng.weekBalance([{ eaten: 1750, maint: 2140 }, { eaten: 1800, maint: 2140 }]).zone, 'deficit');
  eq(Eng.weekBalance([]), null);
});

test('Phases : maintien, sèche, surplus selon la date', () => {
  const q = { ...p, ajustement: 0, deficit: 400, surplus: 200 };
  eq(Eng.phaseAt(q, '2026-12-25').type, 'maintien');
  eq(Eng.phaseAt(q, '2027-01-04').type, 'seche');
  eq(Eng.phaseAt(q, '2027-04-01').type, 'surplus');
  eq(Eng.phaseAt(q, '2026-01-01').type, 'seche', 'avant le plan : phase par défaut');
  eq(Eng.nextPhase(q, '2027-01-10').debut, '2027-03-15');
  eq(dailyTargets(q, 'off', '2026-12-25').kcal - dailyTargets(q, 'off', '2027-01-10').kcal, 400);
  eq(dailyTargets(q, 'off', '2027-04-01').kcal - dailyTargets(q, 'off', '2026-12-25').kcal, 200);
  eq(dailyTargets(q, 'off').kcal, 1740, 'sans date : inchangé');
});

test('Fin de sèche : cible atteinte ou tour de taille bloqué', () => {
  const flat = () => 68;
  eq(Eng.finSeche([], 78.5, flat), null);
  eq(Eng.finSeche([{ date: '2027-02-01', value: 78.4 }], 78.5, flat), 'cible');
  const w = [{ date: '2027-02-01', value: 80.2 }, { date: '2027-02-22', value: 80 }];
  eq(Eng.finSeche(w, 78.5, (d) => (d === '2027-02-01' ? 67.5 : 66.8)), 'plateau');
  eq(Eng.finSeche(w, 78.5, flat), null, 'poids stable aussi : pas de plateau');
  eq(Eng.finSeche([{ date: '2027-02-01', value: 82 }, { date: '2027-02-22', value: 80 }], 78.5, (d) => (d === '2027-02-01' ? 67.5 : 66.8)), null);
});

test('Balance maison : la Renpho passe avant Basic-Fit, pesée la plus tôt du jour', () => {
  const kg = [
    { date: '2027-01-05', t: '2027-01-05T05:40:00Z', value: 69.3, src: 'com.basicfit.app' },
    { date: '2027-01-05', t: '2027-01-05T19:00:00Z', value: 69.4, src: 'com.renpho.health' },
    { date: '2027-01-05', t: '2027-01-05T06:10:00Z', value: 68.62, src: 'com.renpho.health' },
    { date: '2027-01-06', t: '2027-01-06T05:50:00Z', value: 69.1, src: 'com.basicfit.app' },
  ];
  const fat = [{ date: '2027-01-05', t: '2027-01-05T05:40:00Z', value: 17, src: 'com.basicfit.app' },
    { date: '2027-01-05', t: '2027-01-05T06:10:00Z', value: 15.04, src: 'com.renpho.health' }];
  const r = Eng.pickDailyWeights(kg, fat, /renpho/i);
  eq(r.length, 2, 'un par jour'); eq(r[0].value, 68.6, 'pesée du matin, arrondie à 50 g'); eq(r[0].fat, 15, 'gras de la même balance');
  eq(r[0].scale, 'maison'); eq(r[1].scale, 'basicfit'); eq(r[1].fat, null);
});
test('Pas de mélange de balances : la maison seule dès qu’elle existe', () => {
  const w = [{ date: '2026-12-10', value: 69.9 }, { date: '2026-12-22', value: 69.2, scale: 'maison' }];
  eq(Eng.refWeights(w).length, 1); eq(Eng.refWeights(w)[0].scale, 'maison'); eq(Eng.refWeights(w.slice(0, 1)).length, 1, 'sans balance maison');
});
test('% de gras : moyenne sur 7 jours comparée à la 1re semaine de sèche', () => {
  const w = [];
  for (let d = 0; d < 28; d++) w.push({ date: St.addDays('2026-12-28', d), value: 69, fat: 16 - Math.max(0, d - 7) * 0.05, scale: 'maison' });
  const fp = Eng.fatProgress(w, '2027-01-04');
  eq(fp.from, '2027-01-04'); near(fp.start, 15.85, 0.001, 'départ'); near(fp.delta, -0.7, 0.001, 'évolution'); eq(fp.mature, true);
  eq(Eng.fatProgress(w).from, '2026-12-28', 'sans sèche : depuis la 1re mesure');
  eq(Eng.fatProgress(w.slice(0, 1)), null);
  eq(Eng.fatProgress(w.slice(0, 3)).mature, false, 'moins d’une semaine');
});

// Calage du soir sur le midi déjà noté (captures du 19/12 : midi 480 pour 460, extras 96).
const qCal = { midi: { kcal: 460, protein: 45 }, soir: { kcal: 458, protein: 45 } };
const midi480 = [{ foodId: 'poulet', grams: 170 }, { foodId: 'pdt', grams: 190 }, { foodId: 'haricots_verts', grams: 275 }, { foodId: 'clementine', grams: 70 }, { foodId: 'huile_olive', grams: 3, sprays: 5 }];
test('Calage : midi et extras séparés dans l’écart du soir', () => {
  const mid = Math.round(sumItems(midi480, foods).kcal), ext = [{ foodId: 'coca_zero', grams: 330 }, { foodId: 'pomme', grams: 180 }];
  const ex = Math.round(sumItems(ext, foods).kcal);
  const q = Eng.calerRepas(qCal, { midi: midi480, extra: ext }, foods);
  eq(q.soir.ecartRepas, mid - 460, 'écart du midi'); eq(q.soir.extras, ex, 'extras');
  eq(q.soir.ecart, q.soir.ecartRepas + q.soir.extras, 'total'); eq(q.soir.propose, 458 - q.soir.ecart, 'soir proposé');
  eq(q.midi.propose, undefined, 'midi inchangé');
});
test('Calage : rien si le soir est déjà noté, ou si l’écart est petit', () => {
  eq(Eng.calerRepas(qCal, { midi: midi480, soir: midi480 }, foods).soir.propose, undefined, 'soir noté');
  const juste = Eng.calerRepas({ midi: { kcal: 400, protein: 0 }, soir: { kcal: 500, protein: 40 } }, { midi: [{ foodId: 'poulet', grams: 360 }] }, foods);
  eq(juste.soir.propose, undefined, 'écart < 30 kcal');
});
test('Calage : soir jamais sous 250 kcal, protéines rattrapées (10 g au plus)', () => {
  const q = Eng.calerRepas({ midi: { kcal: 300, protein: 60 }, soir: { kcal: 400, protein: 40 } }, { midi: [{ foodId: 'huile_olive', grams: 60 }] }, foods);
  eq(q.soir.propose, 250); eq(q.soir.protein, 50);
});

test('Goûter sauté : 160 kcal et 21 g de protéines répartis moitié midi, moitié soir', () => {
  const t = dailyTargets(p, 'off'), fixe = { kcal: 566, p: 36 }, g = { kcal: 160, p: 21 };
  const avec = mealQuotas(t, 'off', { kcal: fixe.kcal + g.kcal, p: fixe.p + g.p }, p);
  const sans = mealQuotas(t, 'off', fixe, p, g);
  eq(sans.midi.kcal - avec.midi.kcal, 80, 'midi'); eq(sans.soir.kcal - avec.soir.kcal, 80, 'soir');
  eq(sans.midi.protein - avec.midi.protein, 11, 'protéines midi'); eq(sans.soir.protein - avec.soir.protein, 11, 'protéines soir');
  eq(sans.midi.kcal + sans.soir.kcal + fixe.kcal, t.kcal, 'journée inchangée');
});
test('Goûter sauté en jour de séance : moitié-moitié aussi (pas la part midi habituelle)', () => {
  const t = dailyTargets(p, 'on'), fixe = { kcal: 700, p: 40 }, g = { kcal: 161, p: 21 };
  const avec = mealQuotas(t, 'on', { kcal: fixe.kcal + g.kcal, p: fixe.p + g.p }, p);
  const sans = mealQuotas(t, 'on', fixe, p, g);
  eq(sans.midi.kcal - avec.midi.kcal, 81); eq(sans.soir.kcal - avec.soir.kcal, 80);
});

test('Pause : bornes comprises', () => {
  const pa = { debut: '2026-12-27', fin: '2027-01-03' };
  eq(Eng.inPause(pa, '2026-12-26'), false); eq(Eng.inPause(pa, '2026-12-27'), true);
  eq(Eng.inPause(pa, '2027-01-03'), true); eq(Eng.inPause(pa, '2027-01-04'), false); eq(Eng.inPause(null, '2027-01-01'), false);
});
test('Nouveau départ : l’avant est retiré, le jour J et les réglages restent, l’original est intact', () => {
  const s = { profile: { poids: 70 }, templates: [1], customFoods: [2], days: { '2027-01-03': {}, '2027-01-04': { done: true } },
    weights: [{ date: '2027-01-03' }, { date: '2027-01-04' }], waist: [{ date: '2026-12-21' }], reprises: [], cheats: [{ date: '2027-01-09' }], adjustments: [{ date: '2026-12-20' }],
    pause: { debut: '2026-12-27', fin: '2027-01-03', reset: true } };
  const n = St.freshStart(s, '2027-01-04');
  eq(Object.keys(n.days).join(), '2027-01-04'); eq(n.weights.length, 1); eq(n.waist.length, 0); eq(n.cheats.length, 1); eq(n.adjustments.length, 0);
  eq(n.profile.poids, 70); eq(n.templates.length, 1); eq(n.pause.reset, false); eq(n.startDate, '2027-01-04');
  eq(Object.keys(s.days).length, 2); eq(s.pause.reset, true);
});
test('Rappels en pause : une seule notification, le matin de la reprise', () => {
  const pause = { debut: '2026-12-27', fin: '2027-01-03', reset: true };
  const r = R.planRappels(R.DEFAULT_RAPPELS, { pause, now: new Date('2026-12-28T10:00:00') });
  eq(r.length, 1); eq(St.iso(r[0].schedule.at), '2027-01-04');
  eq(R.planRappels(R.DEFAULT_RAPPELS, { pause, now: new Date('2027-01-04T10:00:00') }).length > 1, true);
});

const ok = results.filter((r) => r.ok).length;
out.innerHTML = `<h1>${ok} / ${results.length} tests réussis</h1>` + results.map((r) =>
  `<p class="${r.ok ? 'ok' : 'ko'}">${r.ok ? 'OK' : 'ÉCHEC'} — ${r.name}${r.msg ? ' : ' + r.msg : ''}</p>`).join('');
