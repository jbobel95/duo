# Duo Widget (Samsung / Android)

Petite app compagnon : un vrai widget avec la question du jour, les listes en cours et les montants dus.
Elle lit les données sans jamais les modifier et s'actualise environ toutes les 5 minutes quand le téléphone est utilisé (plus rarement en veille).

## Installation (sur le Samsung)

1. Duo → Réglages → **1. Installer** → ouvrir le fichier téléchargé → **Installer**.
2. Duo → Réglages → **2. Connecter**.
3. **Ajouter à l'écran d'accueil**.

Android demande une fois d'autoriser Chrome à installer l'app.
Si le Samsung refuse : Paramètres → Sécurité et confidentialité → « Blocage automatique » → désactiver, installer, puis **réactiver**.

## Fabrication

`.github/workflows/android-widget.yml` construit, signe et publie l'APK dans les Releases.
Secrets du dépôt : `ANDROID_KEYSTORE` (PKCS12 en base64, alias `duo`) et `ANDROID_KEYSTORE_PASSWORD`.
