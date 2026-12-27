// Base d'aliments de départ, valeurs pour 100 g (ou 100 ml), approchées de la table Ciqual.
// k = kcal, p = protéines, g = glucides, l = lipides, f = fibres (g).
// cat : proteine | feculent | legume | fruit | laitier | gras | boisson | autre | cheat
// cheat : un repas d'écart entier, saisi en une fois (valeurs du repas pour « 100 g » = 1 repas).
// ratio = poids cuit / poids cru ; unit = portion usuelle.
// À remplacer par l'import complet de la table Ciqual.

const F = (id, name, cat, k, p, g, l, f, extra = {}) => ({ id, name, cat, k, p, g, l, f, ...extra });

export const FOODS = [
  // Protéines
  F('poulet', 'Blanc de poulet (cru)', 'proteine', 110, 23, 0, 1.5, 0, { state: 'cru' }),
  F('dinde', 'Escalope de dinde (crue)', 'proteine', 105, 23, 0, 1.2, 0, { state: 'cru' }),
  F('boeuf5', 'Bœuf haché 5 % (cru)', 'proteine', 125, 21, 0, 5, 0, { state: 'cru' }),
  F('boeuf15', 'Bœuf haché 15 % (cru)', 'proteine', 210, 18, 0, 15, 0, { state: 'cru' }),
  F('steak', 'Steak de bœuf (cru)', 'proteine', 140, 22, 0, 5.5, 0, { state: 'cru' }),
  F('saumon', 'Saumon (cru)', 'proteine', 200, 20, 0, 13, 0, { state: 'cru' }),
  F('cabillaud', 'Cabillaud (cru)', 'proteine', 80, 18, 0, 0.7, 0, { state: 'cru' }),
  F('thon', 'Thon au naturel (conserve)', 'proteine', 115, 26, 0, 1, 0),
  F('crevettes', 'Crevettes cuites', 'proteine', 95, 21, 0, 1, 0),
  F('jambon', 'Jambon blanc', 'proteine', 115, 20, 1, 3.5, 0, { unit: { label: 'tranche', grams: 40 } }),
  F('tofu', 'Tofu nature', 'proteine', 120, 13, 1.5, 7, 0.5),
  F('oeuf', 'Œuf entier', 'proteine', 140, 12.5, 0.7, 9.8, 0, { unit: { label: 'œuf', grams: 50 } }),
  F('blanc_oeuf', "Blanc d'œuf", 'proteine', 48, 10.5, 0.7, 0.2, 0, { unit: { label: 'blanc', grams: 33 } }),
  F('whey', 'Whey (poudre)', 'proteine', 380, 78, 6, 6, 0, { unit: { label: 'dose', grams: 30 } }),

  // Féculents (pesés cuits sauf mention)
  F('riz', 'Riz basmati (cuit)', 'feculent', 130, 2.7, 28, 0.3, 0.4, { state: 'cuit', ratio: 3 }),
  F('pates', 'Pâtes (cuites)', 'feculent', 150, 5.5, 30, 0.9, 1.8, { state: 'cuit', ratio: 2.4 }),
  F('pdt', 'Pomme de terre (cuite)', 'feculent', 80, 2, 17, 0.1, 1.8, { state: 'cuit', ratio: 1 }),
  F('patate_douce', 'Patate douce (cuite)', 'feculent', 86, 1.6, 20, 0.1, 3, { state: 'cuit', ratio: 1 }),
  F('semoule', 'Semoule (cuite)', 'feculent', 112, 3.8, 23, 0.2, 1.4, { state: 'cuit', ratio: 2.5 }),
  F('quinoa', 'Quinoa (cuit)', 'feculent', 120, 4.4, 21, 1.9, 2.8, { state: 'cuit', ratio: 2.8 }),
  F('lentilles', 'Lentilles (cuites)', 'feculent', 116, 9, 17, 0.4, 8, { state: 'cuit', ratio: 2.5 }),
  F('haricots_rouges', 'Haricots rouges (cuits)', 'feculent', 115, 8.5, 15, 0.5, 7, { state: 'cuit', ratio: 2.5 }),
  F('pois_chiches', 'Pois chiches (cuits)', 'feculent', 140, 8, 19, 2.6, 7, { state: 'cuit', ratio: 2.5 }),
  F('mais', 'Maïs doux (conserve)', 'feculent', 103, 3, 18, 1.2, 2.5),
  F('pain_complet', 'Pain complet', 'feculent', 245, 9, 43, 3.3, 7, { unit: { label: 'tranche', grams: 35 } }),
  F('baguette', 'Baguette', 'feculent', 270, 9, 55, 1.5, 3),
  F('farine', 'Farine de blé', 'feculent', 350, 10, 72, 1.2, 3),
  F('farine_avoine', "Farine / flocons d'avoine", 'feculent', 370, 13, 60, 7, 10),
  F('maizena', 'Maïzena (fécule de maïs)', 'feculent', 355, 0.3, 87, 0.1, 0.9, { unit: { label: 'c. à soupe', grams: 10 } }),

  // Légumes
  F('brocolis', 'Brocolis (cuits)', 'legume', 34, 2.8, 4, 0.4, 3),
  F('haricots_verts', 'Haricots verts (cuits)', 'legume', 30, 2, 4.5, 0.2, 3.5),
  F('courgette', 'Courgette', 'legume', 17, 1.2, 2.5, 0.3, 1.2),
  F('carottes', 'Carottes', 'legume', 36, 0.8, 7, 0.2, 2.7),
  F('epinards', 'Épinards (cuits)', 'legume', 23, 2.9, 1.5, 0.4, 2.5),
  F('tomate', 'Tomate', 'legume', 19, 0.9, 3, 0.2, 1.2),
  F('poivron', 'Poivron', 'legume', 30, 1, 5, 0.3, 2),
  F('salade', 'Salade verte', 'legume', 15, 1.3, 1.5, 0.2, 1.3),

  // Fruits
  F('banane', 'Banane', 'fruit', 90, 1.1, 20, 0.3, 2, { unit: { label: 'banane', grams: 120 } }),
  F('pomme', 'Pomme', 'fruit', 53, 0.3, 11.6, 0.2, 2, { unit: { label: 'pomme', grams: 180 } }),
  F('orange', 'Orange', 'fruit', 45, 0.9, 9, 0.2, 2, { unit: { label: 'orange', grams: 150 } }),
  F('fruits_rouges', 'Fruits rouges', 'fruit', 45, 1, 7, 0.4, 5),

  // Laitiers
  F('fromage_blanc0', 'Fromage blanc 0 %', 'laitier', 46, 7.6, 4, 0.1, 0),
  F('skyr', 'Skyr nature 0 %', 'laitier', 60, 10.5, 4, 0.2, 0),
  F('hipro_banane', 'HiPro saveur banane (pot 160 g)', 'laitier', 56, 9.4, 4.4, 0.1, 0, { unit: { label: 'pot', grams: 160 } }),
  F('yaourt', 'Yaourt nature', 'laitier', 50, 4, 5, 1.2, 0, { unit: { label: 'pot', grams: 125 } }),
  F('lait', 'Lait demi-écrémé', 'laitier', 46, 3.3, 4.8, 1.6, 0),
  F('emmental', 'Emmental', 'laitier', 380, 28, 0, 29, 0),
  F('mozzarella', 'Mozzarella', 'laitier', 250, 18, 1, 19, 0),

  // Matières grasses et oléagineux
  F('huile_olive', "Huile d'olive", 'gras', 900, 0, 0, 100, 0, { unit: { label: 'pulvérisation', grams: 0.6, spray: true } }),
  F('beurre', 'Beurre', 'gras', 740, 0.7, 0.6, 82, 0),
  F('chia', 'Graines de chia', 'gras', 490, 17, 8, 31, 34, { unit: { label: 'c. à café', grams: 5 } }),
  F('amandes', 'Amandes', 'gras', 600, 21, 9, 53, 12),
  F('beurre_cacahuete', 'Beurre de cacahuète', 'gras', 600, 25, 15, 50, 6),

  // Boissons (pour 100 ml)
  F('coca_zero', 'Coca zéro', 'boisson', 0.3, 0, 0, 0, 0, { unit: { label: 'canette', grams: 330 } }),
  F('coca', 'Coca', 'boisson', 42, 0, 10.6, 0, 0, { unit: { label: 'canette', grams: 330 } }),
  F('biere', 'Bière blonde', 'boisson', 43, 0.4, 3.5, 0, 0, { unit: { label: 'demi', grams: 250 }, alcool: true }),
  F('vin', 'Vin rouge', 'boisson', 85, 0.1, 0.5, 0, 0, { unit: { label: 'verre', grams: 120 }, alcool: true }),

  // Autres
  F('chocolat_noir', 'Chocolat noir 70 %', 'autre', 570, 8, 33, 42, 11, { unit: { label: 'carré', grams: 10 } }),
  F('miel', 'Miel', 'autre', 320, 0.4, 80, 0, 0, { unit: { label: 'c. à café', grams: 8 } }),

  // Ajouts : protéines
  F('cuisse_poulet', 'Cuisse de poulet sans peau (crue)', 'proteine', 120, 19.5, 0, 4.5, 0, { state: 'cru' }),
  F('porc_filet', 'Filet mignon de porc (cru)', 'proteine', 120, 21.5, 0, 3.5, 0, { state: 'cru' }),
  F('veau', 'Escalope de veau (crue)', 'proteine', 105, 22, 0, 1.8, 0, { state: 'cru' }),
  F('canard', 'Magret de canard sans peau (cru)', 'proteine', 130, 20, 0, 5.5, 0, { state: 'cru' }),
  F('agneau', "Gigot d'agneau (cru)", 'proteine', 165, 20, 0, 9.5, 0, { state: 'cru' }),
  F('merlu', 'Merlu (cru)', 'proteine', 80, 17.5, 0, 1, 0, { state: 'cru' }),
  F('truite', 'Truite (crue)', 'proteine', 140, 20, 0, 6.5, 0, { state: 'cru' }),
  F('maquereau', 'Maquereau (cru)', 'proteine', 190, 18.5, 0, 13, 0, { state: 'cru' }),
  F('sardines', "Sardines à l'huile (égouttées)", 'proteine', 210, 24, 0, 12.5, 0),
  F('dorade', 'Dorade (crue)', 'proteine', 105, 20, 0, 2.8, 0, { state: 'cru' }),
  F('st_jacques', 'Noix de Saint-Jacques (crues)', 'proteine', 75, 15, 2.5, 0.5, 0, { state: 'cru' }),
  F('surimi', 'Surimi', 'proteine', 105, 8, 15, 1, 0),
  F('poulet_roti', 'Poulet rôti (cuit, sans peau)', 'proteine', 165, 28, 0, 6, 0),
  F('jambon_cru', 'Jambon cru dégraissé', 'proteine', 180, 29, 0.5, 7, 0, { unit: { label: 'tranche', grams: 20 } }),
  F('blanc_dinde_tr', 'Blanc de dinde en tranches', 'proteine', 105, 20, 1, 2, 0, { unit: { label: 'tranche', grams: 30 } }),
  F('tempeh', 'Tempeh', 'proteine', 190, 19, 9, 11, 0),
  F('seitan', 'Seitan', 'proteine', 120, 24, 4, 1.5, 0.5),

  // Ajouts : féculents
  F('riz_complet', 'Riz complet (cuit)', 'feculent', 125, 2.8, 25, 1, 1.8, { state: 'cuit', ratio: 2.7 }),
  F('pates_completes', 'Pâtes complètes (cuites)', 'feculent', 140, 5.5, 26, 1, 4, { state: 'cuit', ratio: 2.4 }),
  F('boulgour', 'Boulgour (cuit)', 'feculent', 95, 3.2, 18.5, 0.3, 4.5, { state: 'cuit', ratio: 2.6 }),
  F('sarrasin', 'Sarrasin (cuit)', 'feculent', 95, 3.4, 19, 0.6, 2.7, { state: 'cuit', ratio: 2.5 }),
  F('gnocchis', 'Gnocchis (cuits)', 'feculent', 150, 3.5, 32, 0.6, 1.5),
  F('polenta', 'Polenta (cuite)', 'feculent', 70, 1.6, 15, 0.3, 0.8, { state: 'cuit', ratio: 4 }),
  F('pain_seigle', 'Pain de seigle', 'feculent', 230, 7, 44, 1.5, 8, { unit: { label: 'tranche', grams: 35 } }),
  F('wrap', 'Galette de blé (wrap)', 'feculent', 300, 8.5, 50, 7, 3, { unit: { label: 'galette', grams: 60 } }),
  F('flocons_avoine', "Flocons d'avoine", 'feculent', 370, 13, 60, 7, 10),
  F('lentilles_corail', 'Lentilles corail (cuites)', 'feculent', 110, 8, 17, 0.5, 4, { state: 'cuit', ratio: 2.5 }),
  F('feves', 'Fèves (cuites)', 'feculent', 90, 7.5, 11, 0.4, 6),
  F('petits_pois', 'Petits pois (cuits)', 'feculent', 75, 5, 10, 0.4, 5.5),
  F('frites_four', 'Frites au four', 'feculent', 200, 3, 30, 7, 3),
  F('nouilles_riz', 'Nouilles de riz (cuites)', 'feculent', 110, 1.8, 25, 0.2, 1, { state: 'cuit', ratio: 2.5 }),
  F('soba', 'Nouilles soba, sarrasin (cuites)', 'feculent', 99, 5, 21.5, 0.1, 1.5, { state: 'cuit', ratio: 2.4 }),
  F('udon', 'Nouilles udon (cuites)', 'feculent', 105, 2.6, 21.5, 0.4, 0.8, { state: 'cuit' }),
  F('pain_hot_dog', 'Pain à hot-dog', 'feculent', 270, 8.5, 50, 4, 2.5, { unit: { label: 'pain', grams: 55 } }),
  F('bagel', 'Bagel nature', 'feculent', 260, 10, 50, 1.5, 2.5, { unit: { label: 'bagel', grams: 90 } }),
  F('pain_pita', 'Pain pita', 'feculent', 275, 9, 55, 1.2, 2.2, { unit: { label: 'pita', grams: 60 } }),
  F('pain_burger', 'Pain à burger', 'feculent', 270, 9, 48, 4.5, 2.5, { unit: { label: 'pain', grams: 75 } }),
  F('pate_pizza', 'Pâte à pizza fine (crue)', 'feculent', 280, 7.5, 50, 5, 2.5),
  F('saucisse_volaille', 'Saucisse de volaille', 'proteine', 165, 15, 2, 11, 0, { unit: { label: 'saucisse', grams: 50 } }),
  F('saumon_fume', 'Saumon fumé', 'proteine', 180, 22, 0, 10, 0, { unit: { label: 'tranche', grams: 25 } }),
  F('mozzarella_light', 'Mozzarella allégée', 'laitier', 160, 18, 1.5, 9, 0),

  // Ajouts : légumes
  F('chou_fleur', 'Chou-fleur (cuit)', 'legume', 25, 2, 2.5, 0.3, 2.4),
  F('aubergine', 'Aubergine (cuite)', 'legume', 30, 1, 4.5, 0.3, 2.5),
  F('champignons', 'Champignons de Paris', 'legume', 22, 3, 1, 0.3, 1.5),
  F('poireau', 'Poireau (cuit)', 'legume', 25, 1, 4, 0.3, 2.5),
  F('oignon', 'Oignon', 'legume', 40, 1.2, 7.5, 0.2, 1.7),
  F('concombre', 'Concombre', 'legume', 14, 0.6, 2.2, 0.1, 0.6),
  F('asperges', 'Asperges (cuites)', 'legume', 25, 2.5, 2.5, 0.2, 2),
  F('chou_bruxelles', 'Choux de Bruxelles (cuits)', 'legume', 40, 3, 4.5, 0.5, 3.5),
  F('fenouil', 'Fenouil', 'legume', 25, 1.2, 3, 0.2, 2.5),
  F('potiron', 'Potiron (cuit)', 'legume', 25, 1, 4.5, 0.1, 1.5),
  F('betterave', 'Betterave (cuite)', 'legume', 45, 1.7, 8, 0.1, 2.5),
  F('edamame', 'Edamame écossés (cuits)', 'legume', 121, 11.9, 8.9, 5.2, 5.2),
  F('legumes_poelee', 'Poêlée de légumes nature (surgelée)', 'legume', 40, 1.8, 5.5, 0.6, 3),
  F('ratatouille', 'Ratatouille', 'legume', 60, 1.2, 5.5, 3.5, 2),

  // Ajouts : fruits
  F('kiwi', 'Kiwi', 'fruit', 60, 1, 11, 0.6, 3, { unit: { label: 'kiwi', grams: 75 } }),
  F('poire', 'Poire', 'fruit', 55, 0.4, 12, 0.2, 3, { unit: { label: 'poire', grams: 170 } }),
  F('clementine', 'Clémentine', 'fruit', 45, 0.8, 9.5, 0.2, 1.7, { unit: { label: 'clémentine', grams: 70 } }),
  F('raisin', 'Raisin', 'fruit', 70, 0.7, 16, 0.2, 1.4),
  F('ananas', 'Ananas', 'fruit', 50, 0.5, 11, 0.2, 1.4),
  F('mangue', 'Mangue', 'fruit', 65, 0.6, 14, 0.3, 1.8),
  F('fraises', 'Fraises', 'fruit', 35, 0.7, 6, 0.3, 2),
  F('avocat', 'Avocat', 'gras', 200, 1.6, 1, 20, 4.5, { unit: { label: 'demi-avocat', grams: 75 } }),

  // Ajouts : laitiers
  F('fromage_blanc3', 'Fromage blanc 3 %', 'laitier', 75, 7, 3.5, 3.2, 0),
  F('cottage', 'Cottage cheese', 'laitier', 95, 11, 3, 4.3, 0),
  F('feta', 'Feta', 'laitier', 265, 15, 1, 22, 0),
  F('parmesan', 'Parmesan', 'laitier', 395, 33, 0, 29, 0, { unit: { label: 'c. à soupe râpée', grams: 6 } }),
  F('chevre', 'Fromage de chèvre frais', 'laitier', 210, 11, 3, 17, 0),
  F('creme_legere', 'Crème fraîche légère 15 %', 'laitier', 165, 3, 4, 15, 0, { unit: { label: 'c. à soupe', grams: 15 } }),
  F('lait_ecreme', 'Lait écrémé', 'laitier', 34, 3.4, 4.8, 0.1, 0),
  F('boisson_amande', "Boisson à l'amande sans sucre", 'laitier', 14, 0.5, 0.2, 1.1, 0.3),

  // Ajouts : gras, sauces, divers
  F('noix', 'Noix', 'gras', 700, 15, 7, 65, 6),
  F('noix_cajou', 'Noix de cajou', 'gras', 590, 19, 27, 46, 3),
  F('huile_colza', 'Huile de colza', 'gras', 900, 0, 0, 100, 0, { unit: { label: 'c. à soupe', grams: 10 } }),
  F('pesto', 'Pesto', 'gras', 480, 5, 5, 48, 2, { unit: { label: 'c. à soupe', grams: 15 } }),
  F('miso', 'Pâte miso', 'autre', 199, 12.8, 26.5, 6, 5.4, { unit: { label: 'c. à soupe', grams: 17 } }),
  F('sauce_soja', 'Sauce soja', 'autre', 60, 8, 5, 0, 0, { unit: { label: 'c. à soupe', grams: 15 } }),
  F('moutarde', 'Moutarde', 'autre', 150, 7, 5, 11, 3, { unit: { label: 'c. à café', grams: 5 } }),
  F('ketchup', 'Ketchup', 'autre', 110, 1.2, 25, 0.2, 0.5, { unit: { label: 'c. à soupe', grams: 15 } }),
  F('mayonnaise', 'Mayonnaise', 'gras', 700, 1.5, 1.5, 77, 0, { unit: { label: 'c. à soupe', grams: 15 } }),
  F('coulis_tomate', 'Coulis de tomate', 'legume', 35, 1.5, 5.5, 0.3, 1.5),
  F('lait_coco', 'Lait de coco léger', 'gras', 75, 0.7, 2, 7, 0),
  F('confiture', 'Confiture', 'autre', 250, 0.4, 60, 0, 1, { unit: { label: 'c. à café', grams: 10 } }),
  F('sucre', 'Sucre', 'autre', 400, 0, 100, 0, 0, { unit: { label: 'morceau', grams: 5 } }),
  F('pizza', 'Pizza margherita', 'autre', 240, 10, 30, 8.5, 2),
  F('burger', 'Hamburger (fast-food)', 'autre', 250, 13, 26, 10, 1.5, { unit: { label: 'burger', grams: 220 } }),
  // Burger King France, valeurs par portion (482 kcal le Big King, 239 kcal la petite frite) ;
  // poids de portion estimés : c'est le nombre de portions qui compte.
  F('bk_big_king', 'Big King (Burger King)', 'autre', 241, 13.5, 15, 14, 1, { unit: { label: 'burger', grams: 200 } }),
  F('bk_petite_frite', 'Petite frite (Burger King)', 'autre', 299, 3.75, 45, 12.5, 3.75, { unit: { label: 'petite frite', grams: 80 } }),
  F('croissant', 'Croissant', 'autre', 410, 8, 45, 21, 2, { unit: { label: 'croissant', grams: 55 } }),
  // Japonais et buffet asiatique : valeurs moyennes pour 100 g, portion = pièce ou assiette de buffet usuelle.
  F('sushi_saumon', "Sushi saumon (nigiri)", 'autre', 160, 7, 25, 3.5, 0.3, { unit: { label: 'pièce', grams: 35 } }),
  F('sushi_thon', "Sushi thon (nigiri)", 'autre', 140, 8, 24, 1.2, 0.3, { unit: { label: 'pièce', grams: 35 } }),
  F('sushi_crevette', "Sushi crevette (nigiri)", 'autre', 135, 7, 24, 1, 0.3, { unit: { label: 'pièce', grams: 35 } }),
  F('maki_saumon', "Maki saumon", 'autre', 150, 5.5, 26, 2.5, 0.8, { unit: { label: 'pièce', grams: 20 } }),
  F('maki_concombre', "Maki concombre", 'autre', 125, 2.8, 27, 0.5, 1, { unit: { label: 'pièce', grams: 20 } }),
  F('california', "California roll saumon-avocat", 'autre', 175, 5, 26, 5.5, 1.5, { unit: { label: 'pièce', grams: 30 } }),
  F('sashimi_saumon', "Sashimi saumon", 'autre', 200, 20, 0, 13, 0, { unit: { label: 'tranche', grams: 15 } }),
  F('yakitori_poulet', "Brochette yakitori poulet", 'autre', 170, 18, 8, 7, 0, { unit: { label: 'brochette', grams: 40 } }),
  F('yakitori_boeuf_fromage', "Brochette bœuf-fromage", 'autre', 260, 20, 4, 18.5, 0, { unit: { label: 'brochette', grams: 40 } }),
  F('nem', "Nem (frit)", 'autre', 230, 8, 22, 12, 1.5, { unit: { label: 'nem', grams: 50 } }),
  F('rouleau_printemps', "Rouleau de printemps", 'autre', 120, 5.5, 20, 2, 1.2, { unit: { label: 'rouleau', grams: 110 } }),
  F('samoussa', "Samoussa", 'autre', 260, 6, 26, 14.5, 2, { unit: { label: 'samoussa', grams: 40 } }),
  F('beignet_crevette', "Beignet de crevette", 'autre', 260, 9, 25, 13.5, 1, { unit: { label: 'beignet', grams: 25 } }),
  F('tempura_legumes', "Tempura de légumes", 'autre', 230, 3.5, 25, 13, 2, { unit: { label: 'pièce', grams: 25 } }),
  F('har_gow', "Ravioli vapeur crevette (dim sum)", 'autre', 150, 7, 22, 3.5, 1, { unit: { label: 'ravioli', grams: 20 } }),
  F('siu_mai', "Bouchée vapeur porc (dim sum)", 'autre', 200, 10, 15, 11, 0.8, { unit: { label: 'bouchée', grams: 20 } }),
  F('gyoza', "Gyoza grillé", 'autre', 210, 8, 24, 9, 1.5, { unit: { label: 'gyoza', grams: 25 } }),
  F('riz_cantonais', "Riz cantonais", 'autre', 170, 5, 26, 5, 0.8, { unit: { label: 'bol', grams: 200 } }),
  F('nouilles_sautees', "Nouilles sautées (buffet)", 'autre', 160, 5, 24, 4.8, 1.5, { unit: { label: 'portion', grams: 200 } }),
  F('poulet_aigre_doux', "Poulet frit sauce aigre-douce", 'autre', 220, 11, 22, 10, 0.8, { unit: { label: 'portion', grams: 150 } }),
  F('poulet_coco', "Poulet curry-coco", 'autre', 160, 12, 6, 10, 1, { unit: { label: 'portion', grams: 150 } }),
  F('boeuf_oignons', "Bœuf aux oignons", 'autre', 150, 13, 6, 8, 1, { unit: { label: 'portion', grams: 150 } }),
  F('crevettes_sel_poivre', "Crevettes sel et poivre (frites)", 'autre', 230, 14, 14, 13, 0.5, { unit: { label: 'portion', grams: 100 } }),
  F('ailes_poulet', "Ailes de poulet frites", 'autre', 260, 18, 8, 17.5, 0.3, { unit: { label: 'aile', grams: 40 } }),
  F('porc_laque', "Porc laqué (char siu)", 'autre', 230, 20, 12, 11, 0, { unit: { label: 'portion', grams: 100 } }),
  F('salade_chou_jap', "Salade de chou japonaise", 'autre', 90, 1, 8, 6, 2, { unit: { label: 'ramequin', grams: 80 } }),
  F('wakame', "Salade d’algues wakamé", 'autre', 120, 1.5, 14, 6, 4, { unit: { label: 'ramequin', grams: 60 } }),
  F('soupe_miso', "Soupe miso", 'autre', 30, 2, 3, 1, 0.5, { unit: { label: 'bol', grams: 200 } }),
  F('sauce_sucree', "Sauce soja sucrée (sushi)", 'autre', 240, 3, 56, 0.5, 0, { unit: { label: 'c. à soupe', grams: 15 } }),
  F('sauce_aigre_douce', "Sauce aigre-douce", 'autre', 150, 0.3, 36, 0.3, 0.3, { unit: { label: 'c. à soupe', grams: 15 } }),
  F('perle_coco', "Perle de coco", 'autre', 230, 3, 40, 6.5, 2, { unit: { label: 'perle', grams: 40 } }),
  F('beignet_fruit', "Beignet de banane ou d’ananas", 'autre', 250, 2.5, 35, 11, 1.5, { unit: { label: 'beignet', grams: 50 } }),
  F('nougat_chinois', "Nougat chinois", 'autre', 470, 9, 60, 21, 3, { unit: { label: 'pièce', grams: 15 } }),
  F('litchis_sirop', "Litchis au sirop", 'autre', 70, 0.5, 17, 0.1, 0.5, { unit: { label: 'ramequin', grams: 100 } }),
  // Boulangerie-pâtisserie : valeurs moyennes pour 100 g, portion = pièce ou part de boulangerie usuelle.
  F('flan_patissier', 'Flan pâtissier', 'autre', 175, 4.5, 27, 5.5, 0.3, { unit: { label: 'part', grams: 130 } }),
  F('pain_chocolat', 'Pain au chocolat', 'autre', 420, 7.5, 46, 22, 2.5, { unit: { label: 'pain au chocolat', grams: 65 } }),
  F('pain_raisins', 'Pain aux raisins', 'autre', 330, 6, 46, 13, 1.8, { unit: { label: 'pain aux raisins', grams: 110 } }),
  F('pain_suisse', 'Pain suisse', 'autre', 370, 7, 45, 18, 2, { unit: { label: 'pain suisse', grams: 100 } }),
  F('chausson_pommes', 'Chausson aux pommes', 'autre', 300, 4, 36, 15, 1.8, { unit: { label: 'chausson', grams: 110 } }),
  F('croissant_amandes', 'Croissant aux amandes', 'autre', 440, 9, 42, 26, 3, { unit: { label: 'croissant', grams: 100 } }),
  F('brioche', 'Brioche', 'autre', 360, 8, 49, 14, 2, { unit: { label: 'part', grams: 50 } }),
  F('kouign_amann', 'Kouign-amann', 'autre', 470, 5, 50, 28, 1.5, { unit: { label: 'part', grams: 80 } }),
  F('eclair', 'Éclair (chocolat ou café)', 'autre', 260, 6, 33, 11.5, 1, { unit: { label: 'éclair', grams: 90 } }),
  F('religieuse', 'Religieuse', 'autre', 270, 5.5, 33, 13, 0.8, { unit: { label: 'religieuse', grams: 110 } }),
  F('paris_brest', 'Paris-Brest', 'autre', 410, 7, 34, 27, 1.8, { unit: { label: 'part', grams: 100 } }),
  F('millefeuille', 'Millefeuille', 'autre', 330, 4.5, 37, 18, 0.8, { unit: { label: 'part', grams: 120 } }),
  F('tarte_pommes', 'Tarte aux pommes', 'autre', 240, 3, 33, 10.5, 1.8, { unit: { label: 'part', grams: 120 } }),
  F('tarte_fraises', 'Tarte aux fraises', 'autre', 230, 3.5, 30, 10.5, 1.5, { unit: { label: 'part', grams: 120 } }),
  F('tarte_citron', 'Tarte au citron meringuée', 'autre', 320, 4, 46, 13, 0.8, { unit: { label: 'part', grams: 120 } }),
  F('fraisier', 'Fraisier', 'autre', 290, 4, 33, 15.5, 1, { unit: { label: 'part', grams: 110 } }),
  F('tropezienne', 'Tarte tropézienne', 'autre', 360, 6, 40, 19, 1, { unit: { label: 'part', grams: 110 } }),
  F('baba', 'Baba au rhum', 'autre', 240, 3, 40, 6, 0.8, { unit: { label: 'baba', grams: 100 } }),
  F('galette_rois', 'Galette des rois frangipane', 'autre', 450, 7.5, 42, 28, 2.5, { unit: { label: 'part', grams: 100 } }),
  F('canele', 'Cannelé', 'autre', 310, 5, 50, 9.5, 0.5, { unit: { label: 'cannelé', grams: 50 } }),
  F('financier', 'Financier', 'autre', 430, 7, 45, 24, 1.8, { unit: { label: 'financier', grams: 40 } }),
  F('madeleine', 'Madeleine', 'autre', 440, 6, 55, 21, 1.3, { unit: { label: 'madeleine', grams: 25 } }),
  F('chouquette', 'Chouquette', 'autre', 370, 9, 43, 17, 1, { unit: { label: 'chouquette', grams: 10 } }),
  F('macaron', 'Macaron', 'autre', 420, 7, 60, 16, 2, { unit: { label: 'macaron', grams: 15 } }),
  F('palmier', 'Palmier', 'autre', 540, 6, 56, 32, 1.8, { unit: { label: 'palmier', grams: 60 } }),
  F('beignet', 'Beignet fourré', 'autre', 360, 6, 45, 17, 1.5, { unit: { label: 'beignet', grams: 80 } }),
  F('cookie', 'Cookie de boulangerie', 'autre', 470, 5.5, 62, 22, 2.5, { unit: { label: 'cookie', grams: 80 } }),
  F('muffin', 'Muffin au chocolat', 'autre', 410, 5.5, 50, 20, 2, { unit: { label: 'muffin', grams: 100 } }),
  F('brownie', 'Brownie', 'autre', 440, 5.5, 52, 23, 2.5, { unit: { label: 'part', grams: 70 } }),
  F('barre_prot', 'Barre protéinée', 'autre', 350, 33, 30, 11, 6, { unit: { label: 'barre', grams: 60 } }),

  // Ajouts : boissons
  F('cafe', 'Café noir', 'boisson', 1, 0.1, 0, 0, 0, { unit: { label: 'tasse', grams: 100 } }),
  F('the', 'Thé', 'boisson', 1, 0, 0.2, 0, 0, { unit: { label: 'tasse', grams: 250 } }),
  F('jus_orange', "Jus d'orange", 'boisson', 45, 0.7, 10, 0.2, 0.2, { unit: { label: 'verre', grams: 200 } }),
  F('eau_gazeuse', 'Eau gazeuse', 'boisson', 0, 0, 0, 0, 0, { unit: { label: 'verre', grams: 250 } }),
  F('boisson_zero', 'Soda zéro (autre)', 'boisson', 0.5, 0, 0.1, 0, 0, { unit: { label: 'canette', grams: 330 } }),
  F('biere_sans', 'Bière sans alcool', 'boisson', 25, 0.3, 5, 0, 0, { unit: { label: 'canette', grams: 330 } }),
  // Cheat meal : pas de valeurs, Forge demande les calories et les macros du repas entier.
  F('cheat_meal', 'Cheat meal', 'cheat', 0, 0, 0, 0, 0),
  F('vin_blanc', 'Vin blanc', 'boisson', 80, 0.1, 0.6, 0, 0, { unit: { label: 'verre', grams: 120 }, alcool: true }),
];

export const CATEGORIES = {
  proteine: 'Protéines', feculent: 'Féculents', legume: 'Légumes', fruit: 'Fruits',
  laitier: 'Laitiers', gras: 'Matières grasses', boisson: 'Boissons', autre: 'Autres', cheat: 'Cheat meal',
};

export function foodIndex(custom = []) {
  const idx = {};
  for (const f of FOODS) idx[f.id] = f;
  for (const f of custom) idx[f.id] = f;
  return idx;
}

export function searchFoods(query, index) {
  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const q = norm(query.trim());
  const all = Object.values(index);
  if (!q) return all;
  return all.filter((f) => norm(f.name).includes(q));
}
