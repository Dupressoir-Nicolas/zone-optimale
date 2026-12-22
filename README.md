# Zone Optimale

Appli d’entraînement vélo sur home trainer, guidée par la fréquence cardiaque.

- Plan de 8 semaines par zones cardio, qui s’adapte à tes retours après chaque séance.
- Séances guidées : minuteur, bips, annonces vocales, profil de la séance.
- Ceinture cardio Bluetooth (Garmin HRM-Dual, HRM-Pro… ou toute ceinture Bluetooth standard) : cardio en direct, alertes quand tu sors de la zone, valeurs remplies toutes seules en fin de séance.
- Tests de progression (test étalon, test FC seuil), suivi de la charge et de la forme.
- Export des séances vers un Garmin Edge (.fit) et vers l’agenda (.ics).
- Onglet Muscu : séance lourde (lundi, top set + backoffs) et volume (vendredi) pour dips, développé couché haltères et tractions lestées, minuteur de repos, cibles qui progressent toutes seules, 1RM estimé.
- Onglet Estonie : fais le tour de ta salle en dictant ou en écrivant ce que tu vois (l’appli coche le matériel reconnu, comprend « pas de… » et les lignes « + Nom (ce qu’elle travaille) »), prends des photos et envoie-les à Claude, choisis l’objectif (force, escalade ou les deux) : l’appli construit un programme de 2 à 4 séances avec des alternatives si une machine est prise.
- Navigation : barre d’onglets fixe en bas (Vélo, Muscu, Estonie).
- Alarme de fin de repos : la petite appli Android ZO Minuteur (dossier `android/`, fabriquée par GitHub Actions et publiée dans les Releases) règle une vraie alarme à chaque « Fait », qui sonne même quand une autre appli est ouverte.

## Installer sur Android

1. Ouvre https://dupressoir-nicolas.github.io/zone-optimale/ avec **Chrome**.
2. Menu ⋮ → **Installer l’application** (ou le bouton « Installer l’appli » en haut de la page).
3. Lance l’appli depuis l’écran d’accueil, puis « Connecter la ceinture ». Le Bluetooth et la localisation du téléphone doivent être activés.

La ceinture cardio passe par le Web Bluetooth : il faut Chrome (Android, Windows, macOS, Linux). Safari et l’iPhone ne le permettent pas.

## Tes données

Tout reste sur l’appareil (stockage du navigateur). Aucune donnée n’est envoyée ailleurs : pas de compte, pas de serveur, pas de statistiques. Pour changer d’appareil, utilise « Exporter une sauvegarde » puis « Restaurer une sauvegarde ».

## Mises à jour

L’appli vérifie les mises à jour quand tu l’ouvres. Quand une nouvelle version est prête, un bandeau jaune propose « Mettre à jour ».

Polices : Barlow et Barlow Condensed, licence SIL Open Font License (fonts/OFL.txt).

## Développement

- `src/` : le code (index.html, core.js = moteur d’entraînement, muscu-core.js = logique de l’onglet Muscu, app.js = interface, sw.js = hors ligne et mises à jour).
- `python3 build.py` : génère `docs/`, le dossier publié par GitHub Pages (inscrit la version de `VERSION`).
- Tests : `cd test && npm install && node test_core.js` (moteur, fichiers .fit), puis `python3 test/ui_test.py` (interface dans Chrome, ceinture simulée).
- ZO Minuteur : modifier `android/` puis pousser sur `main` ; le workflow `.github/workflows/zo-minuteur.yml` fabrique l’APK et le publie (lien fixe : https://github.com/Dupressoir-Nicolas/zone-optimale/releases/latest/download/zo-minuteur.apk).
- Pour publier une mise à jour : modifier `src/`, augmenter `VERSION`, `python3 build.py`, lancer les tests, puis commit et push sur `main`.
