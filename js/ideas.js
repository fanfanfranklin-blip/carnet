// Idées de repas de départ. Les grammes des aliments de « foods » sont calculés
// selon le quota du repas ; ceux de « fixed » (sauces, matières grasses) sont fixes.

export const IDEAS = [
  { id: 'i-classique', name: 'Poulet, riz, brocolis', foods: ['poulet', 'riz', 'brocolis'],
    fixed: [{ foodId: 'huile_olive', grams: 3, sprays: 5 }], steps: 'Poulet poêlé aux herbes, riz basmati, brocolis vapeur.' },
  { id: 'i-saumon', name: 'Saumon, patate douce, haricots verts', foods: ['saumon', 'patate_douce', 'haricots_verts'],
    fixed: [], steps: 'Saumon au four 12 min à 200 °C, patate douce rôtie, haricots verts à l’ail.' },
  { id: 'i-bolo', name: 'Pâtes bolognaise maigre', foods: ['boeuf5', 'pates', 'coulis_tomate', 'oignon'],
    fixed: [{ foodId: 'parmesan', grams: 6 }], steps: 'Oignon et bœuf revenus, coulis mijoté 15 min, parmesan à la fin.' },
  { id: 'i-curry', name: 'Curry de poulet au lait de coco', foods: ['poulet', 'riz', 'poivron', 'oignon'],
    fixed: [{ foodId: 'lait_coco', grams: 60 }], steps: 'Poulet en dés, curry, poivron, lait de coco léger, riz.' },
  { id: 'i-cabillaud', name: 'Cabillaud, pommes de terre, épinards', foods: ['cabillaud', 'pdt', 'epinards'],
    fixed: [{ foodId: 'creme_legere', grams: 15 }], steps: 'Cabillaud en papillote, pommes de terre vapeur, épinards à la crème légère.' },
  { id: 'i-wok', name: 'Wok de dinde aux légumes', foods: ['dinde', 'riz', 'legumes_poelee'],
    fixed: [{ foodId: 'sauce_soja', grams: 15 }], steps: 'Dinde en lanières saisie, légumes au wok, sauce soja, riz.' },
  { id: 'i-chili', name: 'Chili con carne', foods: ['boeuf5', 'haricots_rouges', 'riz', 'poivron', 'coulis_tomate'],
    fixed: [], steps: 'Bœuf, oignon, épices (cumin, paprika), haricots rouges et coulis, 20 min.' },
  { id: 'i-omelette', name: 'Omelette champignons, pommes de terre', foods: ['oeuf', 'pdt', 'champignons'],
    fixed: [{ foodId: 'emmental', grams: 15 }], steps: 'Pommes de terre sautées, omelette aux champignons, un peu d’emmental.' },
  { id: 'i-salade-thon', name: 'Salade thon, pois chiches', foods: ['thon', 'pois_chiches', 'tomate', 'concombre'],
    fixed: [{ foodId: 'huile_olive', grams: 3, sprays: 5 }], steps: 'Tout en saladier, vinaigrette citron et huile en spray.' },
  { id: 'i-steak', name: 'Steak, pommes de terre, salade', foods: ['steak', 'pdt', 'salade'],
    fixed: [{ foodId: 'moutarde', grams: 5 }], steps: 'Steak saisi, pommes de terre au four, salade verte.' },
  { id: 'i-crevettes', name: 'Crevettes, quinoa, courgettes au pesto', foods: ['crevettes', 'quinoa', 'courgette'],
    fixed: [{ foodId: 'pesto', grams: 15 }], steps: 'Courgettes poêlées, crevettes, quinoa, une cuillère de pesto.' },
  { id: 'i-dhal', name: 'Dhal de lentilles corail et poulet', foods: ['poulet', 'lentilles_corail', 'epinards'],
    fixed: [{ foodId: 'lait_coco', grams: 40 }], steps: 'Lentilles corail, curry, lait de coco ; poulet grillé à côté.' },
  { id: 'i-wrap', name: 'Wraps poulet crudités', foods: ['poulet', 'wrap', 'salade', 'tomate'],
    fixed: [{ foodId: 'fromage_blanc0', grams: 40 }], steps: 'Sauce fromage blanc, ail et ciboulette ; poulet grillé en lanières.' },
  { id: 'i-tofu', name: 'Tofu sauté, sarrasin, brocolis', foods: ['tofu', 'sarrasin', 'brocolis'],
    fixed: [{ foodId: 'sauce_soja', grams: 15 }], steps: 'Tofu pressé puis doré, sauce soja, sarrasin, brocolis.' },
  { id: 'i-porc', name: 'Filet mignon, purée, haricots verts', foods: ['porc_filet', 'pdt', 'haricots_verts'],
    fixed: [{ foodId: 'lait_ecreme', grams: 50 }], steps: 'Filet mignon rôti 25 min, purée au lait écrémé.' },
  { id: 'i-truite', name: 'Truite, boulgour, ratatouille', foods: ['truite', 'boulgour', 'ratatouille'],
    fixed: [], steps: 'Truite à la poêle, boulgour, ratatouille maison.' },
];

// Équivalences de féculents du programme papier : kcal visées par assiette.
export function starchEquivalence(dayType, meal) {
  return dayType === 'on' && meal === 'midi' ? 265 : 185;
}
