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
  { key: 'pesee', id: 104, label: 'Pesée du matin', titre: 'Forge · pesée', texte: 'Séance aujourd’hui ? Pèse-toi à la salle et note le résultat dans Corps.' },
];

export const DEFAULT_RAPPELS = {
  soir: { on: true, heure: '21:30' },
  taille: { on: true, heure: '07:00' },
  sauvegarde: { on: true, heure: '20:00' },
  pesee: { on: false, heure: '06:00' },
};

// Liste des notifications à programmer pour ces réglages (fonction pure, testée).
export function planRappels(settings) {
  return RAPPELS.filter((r) => settings[r.key]?.on).map((r) => {
    const [hour, minute] = String(settings[r.key].heure || '00:00').split(':').map(Number);
    const on = { hour, minute };
    if (r.weekday) on.weekday = r.weekday;
    return { id: r.id, title: r.titre, body: r.texte, schedule: { on, allowWhileIdle: true } };
  });
}

// Remplace les rappels programmés par ceux des réglages. Renvoie 'ok', 'refus' ou 'absent'.
export async function programmer(settings, { demander = false } = {}) {
  if (!Notif) return 'absent';
  let perm = await Notif.checkPermissions();
  if (perm.display !== 'granted' && demander) perm = await Notif.requestPermissions();
  if (perm.display !== 'granted') return 'refus';
  await Notif.cancel({ notifications: RAPPELS.map((r) => ({ id: r.id })) });
  const notifications = planRappels(settings);
  if (notifications.length) await Notif.schedule({ notifications });
  return 'ok';
}
