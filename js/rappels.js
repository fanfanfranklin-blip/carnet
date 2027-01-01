// Forge : rappels à heure fixe (notifications du téléphone).
// Ne fonctionne que dans l'appli Android (module @capacitor/local-notifications, APK 1.3 et plus).

const cap = window.Capacitor;
export const Notif = cap && cap.isNativePlatform && cap.isNativePlatform()
  ? (cap.Plugins && cap.Plugins.LocalNotifications) || null
  : null;

// weekday : 1 = dimanche, 2 = lundi… (convention Android) ; absent = tous les jours.
export const RAPPELS = [
  { key: 'soir', id: 101, label: 'Saisie du soir', titre: 'Forge · ta journée', texte: 'Saisis tes repas, puis « Remplir depuis la montre » pour les pas et le sommeil.' },
  { key: 'taille', id: 102, label: 'Tour de taille (lundi)', weekday: 2, titre: 'Forge · tour de taille', texte: 'À jeun, au nombril, ventre relâché. Note-le dans Corps.' },
  { key: 'sauvegarde', id: 103, label: 'Sauvegarde (dimanche)', weekday: 1, titre: 'Forge · sauvegarde', texte: 'Envoie une copie de ton carnet sur ton Drive : Réglages → Sauvegarder.' },
  { key: 'libre', id: 201, label: 'Repas libre (le matin du jour J)', unique: true },
  { key: 'pesee', id: 104, label: 'Pesée du matin', titre: 'Forge · pesée', texte: 'Pèse-toi à jeun : la balance envoie ton poids à Forge toute seule.' },
];

export const DEFAULT_RAPPELS = {
  soir: { on: true, heure: '21:30' },
  taille: { on: true, heure: '07:00' },
  sauvegarde: { on: true, heure: '20:00' },
  pesee: { on: false, heure: '06:00' },
  libre: { on: true, heure: '08:00' },
};

// Un rappel par repas libre prévu (7 au plus), ids 201 à 207.
const LIBRE_IDS = [201, 202, 203, 204, 205, 206, 207];
const REPRISE_ID = 301;
const kcalFr = (n) => Math.round(n).toLocaleString('fr-FR');
function rappelsLibres(setting, cheats, now) {
  if (!setting?.on) return [];
  return cheats
    .map((c) => ({ c, at: new Date(`${c.date}T${setting.heure || '08:00'}:00`) }))
    .filter((x) => x.at > now)
    .sort((a, b) => a.at - b.at)
    .slice(0, LIBRE_IDS.length)
    .map(({ c, at }, i) => ({
      id: LIBRE_IDS[i],
      title: 'Forge · repas libre aujourd’hui',
      body: `C’est le jour : repas libre ${c.meal === 'midi' ? 'ce midi' : 'ce soir'} (~${kcalFr(c.kcal)} kcal). Profites-en vraiment, sans culpabilité : il est prévu dans ton plan. Garde tes protéines aux autres repas, et demain on reprend tranquillement.`,
      schedule: { at, allowWhileIdle: true },
    }));
}

// Liste des notifications à programmer pour ces réglages (fonction pure, testée).
// Pendant une pause : silence, sauf une notification le matin de la reprise.
export function planRappels(settings, { cheats = [], now = new Date(), pause = null } = {}) {
  const jour = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (pause && jour >= pause.debut && jour <= pause.fin) {
    const at = new Date(`${pause.fin}T07:00:00`); at.setDate(at.getDate() + 1);
    return [{ id: REPRISE_ID, title: 'Forge · c’est reparti', body: pause.reset ? 'La pause est finie. Ouvre Forge pour lancer ton nouveau départ.' : 'La pause est finie. Ouvre Forge pour reprendre.', schedule: { at, allowWhileIdle: true } }];
  }
  return [...RAPPELS.filter((r) => !r.unique && settings[r.key]?.on).map((r) => {
    const [hour, minute] = String(settings[r.key].heure || '00:00').split(':').map(Number);
    const on = { hour, minute };
    if (r.weekday) on.weekday = r.weekday;
    return { id: r.id, title: r.titre, body: r.texte, schedule: { on, allowWhileIdle: true } };
  }), ...rappelsLibres(settings.libre, cheats, now)];
}

// Remplace les rappels programmés par ceux des réglages. Renvoie 'ok', 'refus' ou 'absent'.
export async function programmer(settings, { demander = false, cheats = [], pause = null } = {}) {
  if (!Notif) return 'absent';
  let perm = await Notif.checkPermissions();
  if (perm.display !== 'granted' && demander) perm = await Notif.requestPermissions();
  if (perm.display !== 'granted') return 'refus';
  await Notif.cancel({ notifications: [...RAPPELS.filter((r) => !r.unique).map((r) => ({ id: r.id })), ...LIBRE_IDS.map((id) => ({ id })), { id: REPRISE_ID }] });
  const notifications = planRappels(settings, { cheats, pause });
  if (notifications.length) await Notif.schedule({ notifications });
  return 'ok';
}
