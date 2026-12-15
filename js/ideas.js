// Idées de repas de départ. Les grammes des aliments de « foods » sont calculés
// selon le quota du repas ; ceux de « fixed » (sauces, matières grasses) sont fixes.
// L'huile en spray est ajoutée automatiquement par l'appli (Réglages).
// tags : volaille | viande | poisson | vege | monde | rapide

export const IDEA_TAGS = [
  ['volaille', 'Volaille'], ['viande', 'Viande'], ['poisson', 'Poisson'],
  ['vege', 'Végé'], ['monde', 'Saveurs du monde'], ['rapide', 'Rapide'],
];

const I = (id, name, tags, foods, fixed, steps) => ({ id, name, tags, foods, fixed, steps });
const fx = (foodId, grams) => ({ foodId, grams });

export const IDEAS = [
  // Volaille
  I('i-classique', 'Poulet, riz, brocolis', ['volaille'], ['poulet', 'riz', 'brocolis'], [],
    'Poulet poêlé aux herbes, riz basmati, brocolis vapeur.'),
  I('i-curry', 'Curry de poulet au lait de coco', ['volaille', 'monde'], ['poulet', 'riz', 'poivron', 'oignon'], [fx('lait_coco', 60)],
    'Poulet en dés, curry, poivron, lait de coco léger, riz.'),
  I('i-wok', 'Wok de dinde aux légumes', ['volaille', 'monde', 'rapide'], ['dinde', 'riz', 'legumes_poelee'], [fx('sauce_soja', 15)],
    'Dinde en lanières saisie, légumes au wok, sauce soja, riz.'),
  I('i-dhal', 'Dhal de lentilles corail et poulet', ['volaille', 'monde'], ['poulet', 'lentilles_corail', 'epinards'], [fx('lait_coco', 40)],
    'Lentilles corail, curry, lait de coco ; poulet grillé à côté.'),
  I('i-wrap', 'Wraps poulet crudités', ['volaille', 'rapide'], ['poulet', 'wrap', 'salade', 'tomate'], [fx('fromage_blanc0', 40)],
    'Sauce fromage blanc, ail et ciboulette ; poulet grillé en lanières.'),
  I('i-tikka', 'Poulet tikka, riz, chou-fleur rôti', ['volaille', 'monde'], ['poulet', 'riz', 'chou_fleur'], [fx('yaourt', 50)],
    'Poulet mariné yaourt, paprika, garam masala, cuit au four ; chou-fleur rôti au cumin.'),
  I('i-cuisses', 'Cuisses de poulet, pommes de terre, carottes au four', ['volaille'], ['cuisse_poulet', 'pdt', 'carottes'], [fx('moutarde', 5)],
    'Tout sur une plaque, moutarde et thym sur le poulet, 40 min à 200 °C.'),
  I('i-dinde-champi', 'Dinde sauce champignons, tagliatelles', ['volaille'], ['dinde', 'pates', 'champignons'], [fx('creme_legere', 20)],
    'Dinde saisie, champignons revenus, une cuillère de crème légère, persil.'),
  I('i-fajitas', 'Fajitas de poulet', ['volaille', 'monde', 'rapide'], ['poulet', 'wrap', 'poivron', 'oignon'], [fx('fromage_blanc0', 40)],
    'Poulet, poivrons et oignons en lanières, épices fajitas ; fromage blanc à la place de la crème.'),
  I('i-basquaise', 'Poulet basquaise, riz', ['volaille'], ['poulet', 'riz', 'poivron', 'tomate', 'oignon'], [],
    'Poulet doré, poivrons, tomates et oignons mijotés 25 min, piment d’Espelette.'),
  I('i-teriyaki', 'Bowl teriyaki au poulet', ['volaille', 'monde'], ['poulet', 'riz', 'brocolis', 'carottes'], [fx('sauce_soja', 15), fx('miel', 5)],
    'Sauce soja, miel, gingembre et ail réduits sur le poulet ; riz, brocolis, carottes râpées.'),
  I('i-cesar', 'Salade César légère', ['volaille', 'rapide'], ['poulet', 'salade', 'pain_complet', 'tomate'], [fx('parmesan', 6), fx('fromage_blanc0', 30)],
    'Poulet grillé, croûtons de pain complet au four, sauce fromage blanc, moutarde, citron, parmesan.'),
  I('i-gnocchis', 'Gnocchis tomate-mozzarella et dinde', ['volaille', 'rapide'], ['dinde', 'gnocchis', 'coulis_tomate'], [fx('mozzarella_light', 30)],
    'Gnocchis poêlés, dinde en dés, coulis, mozzarella allégée fondue, basilic.'),

  // Viande
  I('i-bolo', 'Pâtes bolognaise maigre', ['viande'], ['boeuf5', 'pates', 'coulis_tomate', 'oignon'], [fx('parmesan', 6)],
    'Oignon et bœuf revenus, coulis mijoté 15 min, parmesan à la fin.'),
  I('i-chili', 'Chili con carne', ['viande', 'monde'], ['boeuf5', 'haricots_rouges', 'riz', 'poivron', 'coulis_tomate'], [],
    'Bœuf, oignon, épices (cumin, paprika), haricots rouges et coulis, 20 min.'),
  I('i-steak', 'Steak, pommes de terre, salade', ['viande', 'rapide'], ['steak', 'pdt', 'salade'], [fx('moutarde', 5)],
    'Steak saisi, pommes de terre au four, salade verte.'),
  I('i-porc', 'Filet mignon, purée, haricots verts', ['viande'], ['porc_filet', 'pdt', 'haricots_verts'], [fx('lait_ecreme', 50)],
    'Filet mignon rôti 25 min, purée au lait écrémé.'),
  I('i-boeuf-brocolis', 'Bœuf sauté aux brocolis', ['viande', 'monde', 'rapide'], ['steak', 'riz', 'brocolis'], [fx('sauce_soja', 15)],
    'Bœuf en fines lanières saisi à feu vif, brocolis croquants, sauce soja, ail, gingembre.'),
  I('i-hachis', 'Hachis parmentier maigre', ['viande'], ['boeuf5', 'pdt', 'carottes', 'oignon'], [fx('lait_ecreme', 50), fx('emmental', 10)],
    'Bœuf, oignon et carottes en dessous, purée au lait écrémé dessus, un peu d’emmental, gratiné 20 min.'),
  I('i-boulettes', 'Boulettes de bœuf à la tomate, semoule', ['viande', 'monde'], ['boeuf5', 'semoule', 'coulis_tomate', 'courgette'], [],
    'Boulettes au cumin et persil, mijotées dans le coulis avec les courgettes.'),
  I('i-veau', 'Escalope de veau, champignons, tagliatelles', ['viande'], ['veau', 'pates', 'champignons'], [fx('creme_legere', 15)],
    'Escalope poêlée 2 min par face, champignons, crème légère, citron.'),
  I('i-couscous', 'Couscous d’agneau aux légumes', ['viande', 'monde'], ['agneau', 'semoule', 'carottes', 'courgette', 'pois_chiches'], [],
    'Agneau en cubes, ras-el-hanout, légumes mijotés dans le bouillon, semoule à part.'),
  I('i-magret', 'Magret, purée de patate douce, haricots verts', ['viande'], ['canard', 'patate_douce', 'haricots_verts'], [],
    'Magret sans peau poêlé rosé, patate douce écrasée à la fourchette.'),
  I('i-porc-caramel', 'Porc façon caramel léger, riz', ['viande', 'monde'], ['porc_filet', 'riz', 'haricots_verts'], [fx('sauce_soja', 15), fx('miel', 5)],
    'Porc en dés, miel et soja réduits, gingembre ; haricots verts sautés.'),
  I('i-burger-maison', 'Burger maison léger', ['viande', 'rapide'], ['boeuf5', 'pain_burger', 'salade', 'tomate'], [fx('emmental', 10), fx('ketchup', 10)],
    'Steak haché 5 % maison, pain grillé, salade, tomate, oignon ; une salade à la place des frites.'),
  I('i-lentilles', 'Salade de lentilles, œuf et jambon', ['viande', 'rapide'], ['lentilles', 'oeuf', 'jambon', 'tomate'], [fx('moutarde', 5)],
    'Lentilles tièdes, œuf dur, dés de jambon, échalote, vinaigrette moutarde.'),
  I('i-croque', 'Croque-monsieur léger, salade', ['viande', 'rapide'], ['jambon', 'pain_complet', 'salade'], [fx('emmental', 20)],
    'Pain complet, jambon, emmental, 10 min au four ; grosse salade à côté.'),
  I('i-pizza-maison', 'Pizza maison fine au jambon', ['viande', 'rapide', 'monde'], ['jambon', 'pate_pizza', 'coulis_tomate', 'champignons'], [fx('mozzarella_light', 40)],
    'Pâte fine, coulis, jambon, champignons, mozzarella allégée, origan, 12 min à 250 °C.'),

  // Poisson
  I('i-saumon', 'Saumon, patate douce, haricots verts', ['poisson'], ['saumon', 'patate_douce', 'haricots_verts'], [],
    'Saumon au four 12 min à 200 °C, patate douce rôtie, haricots verts à l’ail.'),
  I('i-cabillaud', 'Cabillaud, pommes de terre, épinards', ['poisson'], ['cabillaud', 'pdt', 'epinards'], [fx('creme_legere', 15)],
    'Cabillaud en papillote, pommes de terre vapeur, épinards à la crème légère.'),
  I('i-salade-thon', 'Salade thon, pois chiches', ['poisson', 'rapide'], ['thon', 'pois_chiches', 'tomate', 'concombre'], [],
    'Tout en saladier, vinaigrette citron et huile en spray.'),
  I('i-crevettes', 'Crevettes, quinoa, courgettes au pesto', ['poisson'], ['crevettes', 'quinoa', 'courgette'], [fx('pesto', 15)],
    'Courgettes poêlées, crevettes, quinoa, une cuillère de pesto.'),
  I('i-truite', 'Truite, boulgour, ratatouille', ['poisson'], ['truite', 'boulgour', 'ratatouille'], [],
    'Truite à la poêle, boulgour, ratatouille maison.'),
  I('i-merlu', 'Merlu, riz, fondue de poireaux', ['poisson'], ['merlu', 'riz', 'poireau'], [fx('creme_legere', 15)],
    'Poireaux fondus à couvert 15 min, merlu poché ou vapeur posé dessus.'),
  I('i-dorade', 'Dorade, quinoa, fenouil rôti', ['poisson'], ['dorade', 'quinoa', 'fenouil'], [],
    'Dorade au four citron et thym, fenouil en quartiers rôti 25 min.'),
  I('i-maquereau', 'Maquereau, pommes de terre, salade', ['poisson', 'rapide'], ['maquereau', 'pdt', 'salade'], [fx('moutarde', 5)],
    'Maquereau grillé, pommes de terre tièdes, vinaigrette moutarde. Riche en oméga-3.'),
  I('i-st-jacques', 'Saint-Jacques, riz, asperges', ['poisson'], ['st_jacques', 'riz', 'asperges'], [fx('beurre', 5)],
    'Noix saisies 1 min par face, une noisette de beurre, asperges vapeur.'),
  I('i-pates-thon', 'Pâtes au thon et à la tomate', ['poisson', 'rapide'], ['thon', 'pates', 'coulis_tomate', 'oignon'], [],
    'Oignon, coulis, thon émietté, câpres ou olives si tu veux, 10 min.'),
  I('i-poke', 'Poke bowl au saumon', ['poisson', 'monde'], ['saumon', 'riz', 'concombre', 'carottes'], [fx('avocat', 30), fx('sauce_soja', 10)],
    'Saumon cru en dés (ou cuit), riz vinaigré, concombre, carottes, un peu d’avocat, sésame.'),
  I('i-nouilles', 'Nouilles sautées aux crevettes', ['poisson', 'monde', 'rapide'], ['crevettes', 'nouilles_riz', 'legumes_poelee'], [fx('sauce_soja', 15)],
    'Légumes au wok, crevettes, nouilles de riz, soja, citron vert, coriandre.'),
  I('i-sardines', 'Tartines de sardines, salade', ['poisson', 'rapide'], ['sardines', 'pain_seigle', 'salade', 'tomate'], [],
    'Sardines écrasées citron et ciboulette sur pain de seigle grillé, grosse salade.'),
  I('i-saumon-fume', 'Saumon fumé, pommes de terre, concombre', ['poisson', 'rapide'], ['saumon_fume', 'pdt', 'concombre'], [fx('fromage_blanc0', 40)],
    'Pommes de terre tièdes, concombre, sauce fromage blanc à l’aneth.'),
  I('i-brandade', 'Brandade légère de cabillaud', ['poisson'], ['cabillaud', 'pdt', 'salade'], [fx('lait_ecreme', 50)],
    'Cabillaud poché émietté dans une purée au lait écrémé et à l’ail, gratiné 10 min.'),
  I('i-wrap-thon', 'Wrap thon-maïs', ['poisson', 'rapide'], ['thon', 'wrap', 'salade', 'mais'], [fx('fromage_blanc0', 40)],
    'Thon, maïs, salade, sauce fromage blanc citron ; roulé serré.'),

  // Végé
  I('i-omelette', 'Omelette champignons, pommes de terre', ['vege', 'rapide'], ['oeuf', 'pdt', 'champignons'], [fx('emmental', 15)],
    'Pommes de terre sautées, omelette aux champignons, un peu d’emmental.'),
  I('i-tofu', 'Tofu sauté, sarrasin, brocolis', ['vege', 'monde'], ['tofu', 'sarrasin', 'brocolis'], [fx('sauce_soja', 15)],
    'Tofu pressé puis doré, sauce soja, sarrasin, brocolis.'),
  I('i-chili-seitan', 'Chili végé au seitan', ['vege', 'monde'], ['seitan', 'haricots_rouges', 'riz', 'coulis_tomate', 'poivron'], [],
    'Seitan émietté, épices chili, haricots rouges, coulis, 20 min.'),
  I('i-omelette-feta', 'Omelette épinards et feta, pommes de terre', ['vege', 'rapide'], ['oeuf', 'blanc_oeuf', 'pdt', 'epinards'], [fx('feta', 15)],
    'Moitié œufs entiers, moitié blancs ; épinards et feta émiettée.'),
  I('i-tempeh', 'Tempeh, sarrasin, choux de Bruxelles', ['vege'], ['tempeh', 'sarrasin', 'chou_bruxelles'], [fx('sauce_soja', 10)],
    'Tempeh en tranches doré, choux de Bruxelles rôtis, sarrasin.'),
  I('i-shakshuka', 'Shakshuka', ['vege', 'monde'], ['oeuf', 'blanc_oeuf', 'coulis_tomate', 'poivron', 'pain_complet'], [],
    'Poivrons et tomate au cumin, œufs pochés dedans à couvert, pain complet pour saucer.'),
  I('i-buddha', 'Buddha bowl tofu et pois chiches', ['vege'], ['tofu', 'quinoa', 'pois_chiches', 'betterave', 'salade'], [],
    'Tofu grillé, quinoa, pois chiches rôtis au paprika, betterave, sauce citron.'),
  I('i-polenta', 'Polenta, œufs, ratatouille', ['vege'], ['blanc_oeuf', 'oeuf', 'polenta', 'ratatouille'], [fx('parmesan', 6)],
    'Polenta crémeuse, ratatouille, œufs brouillés (entiers et blancs).'),
];

// Repas libres malins : le repas entier en kcal estimées (kcal), ce que coûte
// souvent la version resto ou fast-food (resto), et comment en payer moins.
export const CHEAT_IDEAS = [
  { name: 'Big King et petite frite (Burger King)', kcal: 720, resto: 1050, tip: 'Big King 482 kcal, petite frite 239 kcal, avec un soda zéro ou de l’eau. Le menu avec frite moyenne et soda classique monte vers 1 050 kcal.' },
  { name: 'Burger maison et frites au four', kcal: 850, resto: 1300, tip: 'Pain burger, steak 15 %, cheddar, sauce maison, 150 g de frites au four.' },
  { name: 'Pizza maison généreuse', kcal: 900, resto: 1200, tip: 'Pâte fine, bonne garniture, une mozzarella entière. Une pizza de pizzeria fait souvent 1 100 à 1 300 kcal.' },
  { name: 'Pizza en pizzeria et 2 demis', kcal: 1400, resto: 1400, tip: 'Prends une pâte fine, évite l’huile pimentée, bois de l’eau entre les bières.' },
  { name: 'Tacos ou fajitas garnis', kcal: 800, resto: 1100, tip: 'Trois tortillas, poulet ou bœuf, guacamole, fromage, crème. Le fromage et la crème font vite monter.' },
  { name: 'Assiette kebab maison', kcal: 850, resto: 1200, tip: 'Poulet mariné, frites au four, salade, sauce blanche au yaourt. Le sandwich kebab-frites du snack dépasse souvent 1 100 kcal.' },
  { name: 'Sushis et makis (15 à 18 pièces)', kcal: 750, resto: 750, tip: 'Bon choix. Les rolls frits, à la mayonnaise ou au fromage ajoutent vite 200 kcal.' },
  { name: 'Pâtes carbonara', kcal: 850, resto: 1100, tip: 'Lardons dégraissés, œuf, parmesan, pas de crème. Au resto, la portion est souvent double.' },
  { name: 'Raclette raisonnable', kcal: 1100, resto: 1500, tip: '4 tranches de fromage, pommes de terre, charcuterie maigre, cornichons. Le vin et le pain en plus font exploser le total.' },
  { name: 'Tartiflette et salade', kcal: 1000, resto: 1300, tip: 'Une part avec une salade verte. Version maline : lardons dégraissés, moitié du reblochon.' },
  { name: 'Curry indien et naan', kcal: 1000, resto: 1300, tip: 'Un tikka (grillé) plutôt qu’un korma ou un butter chicken (crème) économise environ 200 kcal.' },
  { name: 'Fish and chips', kcal: 950, resto: 1200, tip: 'Version maison : poisson pané et frites au four, environ 750 kcal.' },
  { name: 'Brasserie : croque, frites, tarte', kcal: 1100, resto: 1100, tip: 'Prends la salade à la place des frites : environ 300 kcal de moins.' },
  { name: 'Barbecue', kcal: 1000, resto: 1000, tip: 'Brochettes de poulet et une saucisse plutôt que trois saucisses, salade de pommes de terre.' },
  { name: 'Brunch', kcal: 1100, resto: 1300, tip: 'Œufs, bacon, pancakes, jus. Les pancakes au sirop et la viennoiserie sont les plus chers.' },
  { name: 'Repas de famille et dessert', kcal: 1300, resto: 1300, tip: 'Sers-toi une seule fois du plat, choisis entre le fromage et le dessert.' },
];

// Équivalences de féculents du programme papier : kcal visées par assiette.
export function starchEquivalence(dayType, meal) {
  return dayType === 'on' && meal === 'midi' ? 265 : 185;
}
