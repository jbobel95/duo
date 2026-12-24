# Duo 💜 — courses & dépenses à deux

Web app installable (PWA) pour iPhone et Samsung :

- **Listes** : une page d'accueil avec une bulle par liste. On crée autant de listes que l'on veut, de trois types : *Courses* (quantités, panier), *À faire* (« pour qui » : moi, l'autre ou nous deux) et *Autre* (simple liste).
- **Courses** : liste partagée, quantités (« 2 avocats », « café x3 »), cocher d'un geste, glisser vers la gauche pour supprimer, « Annuler », suggestions des articles déjà achetés.
- **Dépenses** : un sélecteur « Moi / Piline » affiche la carte de la personne choisie, avec ce qu'elle doit à l'autre (pas de compensation entre les deux). On coche les dettes payées puis « Valider le paiement ». Le montant noté est toujours dû en entier. Historique des paiements, annulable.
- **Suggestions** : les articles déjà achetés sont proposés ; le × d'une suggestion la masque pour toujours.
- **Synchro** : les données sont dans un fichier `data.json` d'un **dépôt GitHub privé**. Chaque téléphone garde une copie locale, donc l'app marche aussi hors ligne. Les changements partent dès que le réseau revient. Quand l'app est ouverte, elle vérifie toutes les 15 s s'il y a du nouveau et affiche « 🔔 Piline a ajouté : Lait ».
- Thème clair / sombre / auto, animations, vibrations légères (Android).

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | page de l'app |
| `styles.css` | design |
| `app.js` | interface (courses, dépenses, réglages, accueil) |
| `sync.js` | stockage local + synchro GitHub (fusion enregistrement par enregistrement) |
| `live.js` | jeux en direct : passe les coups par le serveur relais (dépôt privé `duo-relais`) |
| `jeux.js` | onglet « Jeux » : invitations, Pendu, bulle de discussion |
| `dessin.js`, `dessin.css` | jeu « Devine mon dessin » (affiché dans l'onglet Jeux) |
| `bataille.js`, `bataille.css` | jeu « Bataille navale » |
| `blocus.js`, `blocus.css` | jeu « Blocus » (règles de Blokus Duo) |
| `paysville.js`, `paysville.css` | jeu « Pays-ville » (petit bac) |
| `duel.js`, `duel.css` | jouer à deux en même temps : plein écran, horloge commune, départ synchronisé, positions en direct |
| `gl3d.js` | petit moteur 3D maison (WebGL 2, sans dépendance) |
| `air.js`, `air.css` | jeu « Air hockey » |
| `course.js`, `course.css` | jeu « Course folle » |
| `party.js`, `party.css`, `party-anim.js`, `party-heros.js` | jeu de plateau « Duo Party » : règles et écran, animations, 16 personnages |
| `party-cases.js`, `party-ile.js`, `party-espace*.js`, `party-maison*.js` | les trois cartes de la Duo Party (54 ou 55 cases) : cases (`-plan`) et décor 3D, chargé seulement pour la carte choisie |
| `minis.js`, `mini-*.js` | mini-jeux de la Duo Party (contrat en tête de `minis.js`) |
| `sw.js` | service worker (ouverture instantanée, hors ligne) |
| `manifest.webmanifest`, `icons/` | installation sur l'écran d'accueil |

## Mise en ligne (à faire une fois)

Il faut **deux dépôts** sur le compte GitHub :

1. **`duo`** : le code de l'app, publié avec GitHub Pages. Il ne contient **aucune donnée ni aucun secret**, donc il peut être public. GitHub Pages est gratuit pour un dépôt public ; pour un dépôt privé, il faut un abonnement GitHub Pro.
   → Settings → Pages → *Deploy from a branch* → `main` / `(root)`.
   L'app sera sur `https://<pseudo>.github.io/duo/`.
2. **`duo-data`** : **privé**, vide. C'est la « base de données ». L'app refuse de s'y connecter s'il est public.

Ensuite, créer un **jeton fine-grained** : <https://github.com/settings/personal-access-tokens/new>

- *Repository access* : **Only select repositories** → `duo-data`
- *Permissions* : **Contents → Read and write** (Metadata en lecture est ajouté automatiquement)
- *Expiration* : la plus longue possible. Quand le jeton expire, il suffit d'en recoller un nouveau dans Réglages → Synchronisation → « Changer le jeton GitHub ».

## Installer sur les téléphones

1. **Téléphone 1** : ouvrir l'URL de l'app.
   - iPhone : dans **Safari**, Partager → **Sur l'écran d'accueil**, puis ouvrir Duo **depuis l'icône**. ⚠️ Sur iPhone, l'app installée a sa propre mémoire, séparée de Safari : la configuration doit se faire dans l'app installée.
   - Samsung : dans Chrome, menu ⋮ → **Installer l'application**, ou le bandeau « Installer ».
2. « **Créer notre espace** » → les deux prénoms → nom du dépôt (`pseudo/duo-data`) + jeton.
3. L'app affiche un **code `DUO-…`** : l'envoyer à l'autre personne (il est aussi dans Réglages → « Code pour … »).
4. **Téléphone 2** : installer l'app, puis « **J'ai un code de ma moitié** » → coller → choisir son prénom.

## Sécurité

- Le jeton n'est stocké que sur vos deux téléphones, jamais dans le code.
- Il n'a accès qu'au dépôt `duo-data`. On peut le révoquer à tout moment sur GitHub.
- Le code `DUO-…` contient le jeton : ne l'envoyez qu'à votre moitié.
- Chaque modification crée un commit dans `duo-data`, ce qui donne un historique complet et la possibilité de revenir en arrière.

## Développement local

```powershell
python -m http.server 5173
```

Puis ouvrir <http://localhost:5173>. Le service worker met les fichiers en cache : après une modification, recharger deux fois, ou vider le cache du site.

## Onglet « Nous »

L'app s'ouvre toujours sur cet onglet (`nous.js`) : jours ensemble et comptes à rebours, envois (cœurs, prouts…) avec compteurs, question du jour et « Tu préfères… ».

- Questions : `questions.js`, une par jour. Pour en ajouter, toujours **à la fin** de la liste. Pareil pour les « Tu préfères… » (`PREFS`, une ligne = `premier choix | second choix`).
- Nouvel envoi : l'ajouter dans `POKES` de `nous.js` **et** dans `POKES` de `notify.mjs` (dépôt `duo-data`), sinon il n'y a pas de notification.

## Onglet « Jeux »

On choisit un jeu, l'autre reçoit une invitation et rejoint le match. Chaque match se joue en 2, 4 ou 6 manches et les rôles s'inversent à chaque manche ; pas de tableau des scores, seulement le score du match. Nouveau jeu : un module `createXxx(api)` qui renvoie `{ newGame, render, summary, cleanup }`, à déclarer dans `EXT` de `jeux.js`. Une bulle 💬 permet de discuter et de s'envoyer des réactions pendant le match (collection `msgs`).

- Pendu (`jeux.js`), Devine mon dessin (`dessin.js`), Bataille navale (`bataille.js`), Blocus (`blocus.js`) et Pays-ville (`paysville.js`) : la structure des données est décrite en tête de chaque fichier. Chaque enregistrement n'est écrit que par une personne à la fois (la fusion garde le plus récent).
- **En direct** : quand les deux ont Duo ouvert, `live.js` envoie `games` et `msgs` tout de suite par un petit serveur Cloudflare (dépôt privé `duo-relais`, mis en ligne à chaque envoi sur `main`). Les messages sont chiffrés, le serveur ne garde rien, et GitHub reste la sauvegarde. Réglage dans les données : `meta.live = { u: adresse, k: clé }` ; sans lui, ou si le serveur est en panne, tout passe par GitHub comme avant. Ce que l'autre a déjà vu en direct ne déclenche pas de notification.
- **Temps réel** (Duo Party, Air hockey, Course folle) : les deux doivent avoir Duo ouvert. `duel.js` envoie les positions ~30 fois par seconde par le même relais, sans rien enregistrer ; seuls les résultats vont dans `games`.
- Les notifications des jeux sont dans `notify.mjs` (dépôt `duo-data`). Les lettres et les essais ne préviennent pas l'autre, seulement les moments clés (invitation, à toi de jouer, fin de match, messages).

## Notifications

Le dépôt privé `duo-data` contient les tâches GitHub qui envoient les notifications :

- `notify.yml` + `notify.mjs` : à chaque ajout (commit marqué `[notif]`) ;
- `maj.yml` + `maj.mjs` : « Nouvelle version de Duo », à lancer après chaque publication.

Si l'abonnement d'un téléphone expire, l'app le recrée toute seule à la prochaine ouverture.

## Widgets

Jours ensemble, question du jour, listes en cours (avec leur contenu s'il y a la place) et montants à rembourser.

Cœur 💜 : s'envoie sans ouvrir Duo. Sur Samsung, l'envoi est direct (les touches rapprochées sont regroupées). Sur iPhone, pas de bouton dans le widget : un raccourci Apple lance le script avec le texte `coeur` (ou `nez`, `fesses`, `prout`, `discret` pour les autres envois) (« Run In App » désactivé). Chaque widget a son propre compteur dans `pokes`.

Contenu : Réglages → Widget → « Ce qui s'affiche » (`meta.widgetShow`, par personne). La question disparaît quand vous avez répondu tous les deux, les listes quand elles sont vides, les comptes quand ils sont à zéro. La place libre sert à une phrase au choix (`meta.widgetText`), aux prochaines dates et aux cœurs de la semaine.

Thèmes à motifs : images dans `motifs/`, dessinées par `motifs/dessin.py` (qui produit aussi les tuiles Android `motif_*.png`).

Thèmes : Réglages → Widget, chacun le sien (`meta.widget` dans les données). Les couleurs sont à tenir identiques dans `app.js`, `widget-iphone.js` et `android-widget/`.

- **iPhone** : `widget-iphone.js`, à coller une fois dans Scriptable ; il se met ensuite à jour tout seul depuis le site.
- **Samsung** : app compagnon `android-widget/`. Une fois « Autoriser les mises à jour » activé, elle se met à jour seule depuis les Releases (Android 12 ou plus récent) ; sinon le widget affiche « Mise à jour : touche ici ».

## Publier une nouvelle version

1. Augmenter `CACHE` dans `sw.js` (ex. `duo-v11`), puis pousser sur `main`.
2. Prévenir les deux téléphones (la tâche attend que la version soit en ligne) :

```powershell
gh workflow run maj.yml -R jbobel95/duo-data -f version=duo-v11 -f texte="Ce qui change."
```
