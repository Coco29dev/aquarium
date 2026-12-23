# Documentation par phase

Mise à jour : 30 octobre 2026, 12 h. Décrit le dépôt `Coco29dev/aquarium` jusqu'au commit `3ba8f2e` (dernier déploiement Railway en succès, 11 h 51).

## Vue d'ensemble

| Phase | Commits | Contenu | État |
| --- | --- | --- | --- |
| 0 | `430d335` | Prototype de risque : PWA, auth, push VAPID | Fait, déployé |
| 1 | `3531c72` | MVP : aquariums, mesures, tâches, alertes, cyclage, hors ligne, export | Fait, déployé |
| 2 | `db284d4` | Calculateurs, inventaire, dépenses, notes, photos | Fait, déployé |
| 3 | `da5507f` | Espèces FishBase/SeaLifeBase, compatibilité, charge biologique, consommables | Fait, déployé |
| 3++ | `7ce20ba`, `fab22e6` | Encyclopédie « noyau » de 638 fiches, photos Wikimedia, champs verrouillables | Fait, déployé |
| 4 (hors brief) | `662ef5c` à `dfc5fe4`, `a9f302c`, `a3a37be` | Refonte de l'interface : trois directions graphiques successives, la dernière « façon iOS » retenue | Fait, déployé |
| 5 (hors brief) | `f589a37`, `66382b5`, `ffd2b95`, `3ba8f2e` | Édition des données, réglages de notifications, repli ntfy, sauvegarde hebdomadaire | Fait, déployé |

Note de numérotation : le brief appelait « phase 4 » les capteurs ESP32 et l'IA. Ce document réserve « 4 » et « 5 » au travail réellement fait ; les capteurs deviennent la phase 6 (non commencée).

Architecture commune : SvelteKit 2 / Svelte 5 (runes), TypeScript, Tailwind 4, adapter-node ; Postgres Railway (migrations `node-pg-migrate` lancées au démarrage du serveur) ; serveur = source de vérité, IndexedDB (Dexie) = cache. Logique métier dans `src/lib/domain/` (fonctions pures testées avec vitest).

---

## Phase 0 : prototype de risque

**Objectif** : prouver installation, push et persistance sur iPhone avant toute fonction métier.

**Réalisé**
- Projet SvelteKit + Tailwind + adapter-node, `npm start` = `node build/index.js`, route `/health` (healthcheck Railway, voir `railway.json`).
- PWA via `@vite-pwa/sveltekit` : manifeste standalone, icônes 192/512 et `apple-touch-icon` 180 (`pwa-assets.config.ts`, `static/`), service worker maison `src/service-worker.ts` (ressources du build en cache, pages réseau d'abord, affichage obligatoire d'une notification à chaque push pour iOS).
- Auth : mot de passe unique `APP_PASSWORD`, cookie de session signé valable 90 jours (`server/session.ts`), clé dérivée du mot de passe (le changer invalide les sessions), freinage global des essais. `hooks.server.ts` refuse toute route d'API sans session.
- Web Push : `server/push.ts` (VAPID, nettoyage automatique des abonnements 404/410), routes `/api/push/{key,subscribe,test,unsubscribe}`, table `push_subscriptions`. Côté client `lib/push-client.ts` revérifie et recrée l'abonnement à chaque ouverture.
- Variables : `DATABASE_URL`, `APP_PASSWORD`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (modèle dans `.env.example`, jamais committées).

**Déploiement** : service `app` créé dans le projet Railway, domaine `app-production-9ed3.up.railway.app`, dernier déploiement en succès.

**À valider par toi** (critères du brief, non vérifiables depuis le code) : plein écran sans barre Safari, push écran verrouillé, push encore reçu après 3 à 7 jours, données présentes après une semaine, alerte et limite d'usage Railway réglées.

---

## Phase 1 : MVP

**Données** (`migrations/1761800000000_init.sql`) : `aquariums`, `parameter_defs` (plage min/max, seuil de dérive par semaine), `measurements`, `recurring_tasks`, `task_completions`, `app_state` (clé/valeur interne). Chaque mesure et chaque réalisation garde sa date.

**Fonctions**
- Aquariums et modèles de paramètres par type d'eau (douce, plantée, mer, récif) dans `lib/templates.ts`, tous modifiables par aquarium.
- Journal de mesures : saisie rapide avec valeurs précédentes préremplies, graphes uPlot (`components/Chart.svelte`).
- Tâches récurrentes : prochaine échéance comptée depuis le jour de réalisation (`domain/tasks.ts`), écran « à faire aujourd'hui » sur l'accueil.
- Alertes (`domain/drift.ts`) : hors plage, et dérive par régression linéaire sur 7 jours ; seuil par défaut = 25 % de la largeur de la plage.
- Coach de cyclage (`domain/cycling.ts`) : étapes `aucune_mesure`, `demarrage`, `pic_nitrites`, `finalisation`, `pret` à partir de NH3/NO2/NO3 (seuil de détection des tests colorimétriques).
- Hors ligne : `client/store.svelte.ts` + Dexie (`client/db.ts`) ; les saisies partent dans une file renvoyée à l'ouverture via `/api/sync`, l'état frais vient de `/api/state`.
- Rappel quotidien (`server/scheduler.ts`) : node-cron, un seul envoi par jour (clé `last_reminder_day`), rattrapage si le service redémarre. Version initiale : toutes les heures de 8 h à 21 h. Remplacé en phase 5 par un passage toutes les 5 minutes avec heure réglable.
- Export JSON/CSV : `/api/export`.

**Tests** : `domain.test.ts` (22 cas aujourd'hui : dérive, cyclage, tâches, dates).

---

## Phase 2 : calculateurs, inventaire, photos

**Données** (`migrations/1761900000000_inventaire.sql`) : `inhabitants`, `equipment`, `consumables`, `expenses`, `notes`, `photos`.

**Fonctions**
- Calculateurs (`domain/calculators.ts`, fonctions pures, unités métriques) : volume réel, changement d'eau (litres, valeur obtenue, pourcentage pour atteindre une cible), dosage, mélange robinet/osmose, reminéralisation, salinité (sel pour un lot, ajustement ; conversion densité ↔ ppt approximative à ±0,5 ppt). Page `outils`.
- Inventaire faune, flore et matériel (garantie, consommables), dépenses, notes, journal : API générique `/api/r/[resource]` (`server/resources.ts`).
- Photos : décision prise = **bucket Railway** (S3 via `aws4fetch`, `server/storage.ts`), repli sur le dossier local `.data/photos` en développement ; compression côté client (`client/image.ts`), route `/api/photos`.

**Tests** : `calculators.test.ts` (16 cas).

---

## Phase 3 : espèces, compatibilité, consommables

**Données** (`migrations/1762000000000_especes.sql`) : table `species`, lien `inhabitants.species_id`, `consumables.unit_price`, `consumable_replacements`.

**Fonctions**
- Base d'espèces amorcée depuis FishBase/SeaLifeBase (instantanés rfishbase v25.04 lus avec hyparquet par `scripts/build-species-seed.mjs` → `data/species.seed.json`, importés au démarrage : 9 025 espèces en production). Licence CC-BY-NC 4.0 : usage personnel uniquement. Table « maison » pour les fiches saisies à la main (`SpeciesForm`), sélecteur `SpeciesPicker`, page `especes`.
- Compatibilité (`domain/species.ts`, `checkCompatibility`) : type d'eau, volume minimal estimé, température et pH, groupes minimaux, territorialité, plantes/récif, prédation, tempéraments ; gravité `bloquant | attention | info`, chaque avertissement explique pourquoi ; signale les fiches incomplètes.
- Charge biologique (`bioload`) : masse adulte estimée (forme × longueur³) face à une capacité en g/L ; niveaux `ok | elevee | limite | surcharge` ; les espèces sans taille ne sont pas comptées (signalé).
- Simulateur de peuplement : page `aquariums/[id]/peuplement`.
- Durée de vie des consommables (`domain/consumables.ts`) : durée mesurée sur les 3 derniers remplacements dès 2 remplacements, sinon durée prévue ; statuts `ok | bientot | en_retard | inconnu` ; remplacement via `/api/consumables/[id]/replace` ; les consommables en retard entrent dans le rappel quotidien.

**Tests** : `species.test.ts` (22 cas).

---

## Phase 3++ : encyclopédie « noyau »

**Pourquoi** : FishBase et SeaLifeBase donnent des données scientifiques, pas des fiches d'élevage (tempérament, pH, groupe souvent absents). Des fiches d'élevage rédigées à la main passent donc devant le seed.

**Réalisé**
- `migrations/1762100000000_encyclopedie.sql` : source `noyau`, colonnes `description`, `curated`, `data_quality` (`claude` ou `verifie`), `locked[]`, `photo_key/source/author/license`, index sur `curated`, unicité du nom scientifique pour le noyau.
- `data/core/01…10*.jsonl` : **638 fiches** en dix fichiers : characins et cyprinidés, fond et labyrinthes, cichlidés, invertébrés d'eau douce, plantes, poissons marins, invertébrés marins (26), coraux et anémones (69), compléments eau douce et mer. Le manque signalé plus tôt (aucun corail ni invertébré marin) est donc comblé. Format compact : `s` nom scientifique, `fr`/`en`, `k` type, `w` eau, `L` taille, `v` volume minimal, `t` température, `p` pH, `b` bioload, `m` tempérament, `r` régime, `z` zone, `g` groupe, `rf` compatible récif, `d` description.
- `scripts/check-core.mjs` : contrôle de cohérence avant import.
- `seedCore` (`server/species.ts`) : version = sha1 des fichiers, import ignoré si inchangé ; une espèce existante non « maison » est mise à jour sans toucher aux colonnes verrouillées, sinon insérée en `noyau`. Toute modification manuelle verrouille le champ ; une fiche vérifiée passe en `verifie`.
- Photos Wikimedia Commons avec auteur et licence (`server/species-photos.ts`, route `/api/species/[id]/photo`). Un instantané `data/species.photos.json` (574 entrées) est versionné ; `fab22e6` ajoute des passes de reprise après limite de débit de Wikimedia.
- Démarrage (`hooks.server.ts`) : migrate → seedSpecies → seedCore → syncSpeciesPhotos (arrière-plan) → startScheduler.
- Tests : `species.test.ts` à 22 cas.

**Limites**
- Fiches rédigées par Claude (`data_quality = 'claude'`), non vérifiées : à relire avant un achat d'animaux, surtout poissons marins, coraux et anémones.
- Les photos restent soumises aux limites de Wikimedia au démarrage si l'instantané ne couvre pas une espèce (574 photos pour 638 fiches).

---

## Phase 4 : refonte de l'interface (hors brief)

**Ce qui s'est passé** : l'interface a changé de direction trois fois en une heure, sur la même logique métier.
1. `662ef5c` : charte « Bulle » (palette Chirurgien, jetons clair/sombre, polices Fredoka et Figtree, icône poisson-chirurgien). Ce commit est signé `Co-authored-by: Claude` et rattaché à la PR #1 : il vient d'une autre branche, fusionnée dans `main`.
2. `34e781f` à `0ac80d2` : charte « Carnet de bac » (jetons, polices, icône poisson riso sur fond lagon, navigation, écran Aujourd'hui, bacs, atelier, encyclopédie, mesure en deux touches, onglets Vivants et Journal).
3. `6a9167e` à `a9f302c` : charte finale **« Aquarium façon iOS »**, qui remplace les deux précédentes.

**État final (charte iOS)**
- Jetons dans `src/routes/layout.css` : couleurs système d'iOS en clair et en sombre, matériaux en verre, polices système (SF Pro). Thème Automatique, Clair ou Sombre appliqué avant l'affichage via `data-scheme` (script de `app.html`).
- Bibliothèque `src/lib/ios/` (24 fichiers) : barre de navigation à grand titre, barre d'onglets flottante, listes groupées (`Section`, `Row`), feuilles (`Sheet`), alertes (`AlertHost`), segmenté, interrupteur, stepper, lignes balayables (`SwipeRow`), menus par appui long (`ContextMenuHost`, `contextMenu.ts`), recherche, mini-graphe (`Spark`).
- Écrans refaits : Aujourd'hui, Bacs (liste, création en feuille, suivi façon Santé), page paramètre, tâches façon Rappels, Mesurer (feuille façon Santé, saisie en deux touches), Vivants, Peuplement, Journal, Atelier (outils), Encyclopédie, Dépenses, Réglages, connexion. Nouvelles routes : `/bienvenue` (accueil guidé au premier lancement), `/recherche` (recherche globale), `/mesurer`.
- Coque (`a3a37be`) : glissement de lignes, menu par appui long, tirer pour synchroniser, retour par le bord de l'écran, pastille d'état, indicateur hors ligne, thème manuel (`client/ui.svelte.ts`).
- Graphe : uPlot est remplacé par un **graphe SVG interactif** (curseur et bulle de verre au glissement du doigt), dans le même fichier `components/Chart.svelte` ; les anciens composants et la dépendance sont retirés (`package.json` ne contient plus que aws4fetch, dexie, node-cron, node-pg-migrate, pg, web-push).
- `lib/tank.ts` : `tankHealth` résume l'état d'un bac (niveaux `ok | warn | bad | cycle`) pour les cartes.

**Points d'attention** : les trois chartes ont laissé beaucoup de réécriture (plusieurs milliers de lignes ajoutées puis supprimées) ; une recherche dans `src/` et `static/` ne retrouve plus ni « Carnet de bac », ni la palette Bulle, ni uPlot. Le rendu n'a pas été confronté à ton iPhone dans cette analyse.

---

## Phase 5 : données et notifications (hors brief)

**Données**
- `migrations/1762200000000_couverture.sql` : `aquariums.cover_photo_id` (photo de couverture façon Plans, `ON DELETE SET NULL`).
- Mesures modifiables et supprimables (`/api/measurements/[id]`), date de mesure choisissable, comparaison de deux paramètres sur un même graphe avec repères de changement d'eau, réordonnancement des paramètres.
- Tâches : « fait », « reporter » (feuille `PostponeSheet`) ou « ignorer » ; ignorer décale d'un cycle, jamais dans le passé (`skipDue` dans `domain/notifications.ts`). Une tâche cochée reste annulable pendant un court délai avant envoi (bannière « Annuler »).
- Les réalisations de tâches figurent dans l'état synchronisé ; les dérives « rassurantes » sont ignorées (`34e781f`).

**Notifications** (`/reglages/notifications`, `/api/settings/notifications`, `server/settings.ts`, `domain/notifications.ts`)
- Réglages : heure du récapitulatif (08:30 par défaut), heures de silence (plage pouvant passer minuit), bacs concernés (tous par défaut), sujet ntfy.
- Planificateur (`server/scheduler.ts`) : passage toutes les 5 minutes, récapitulatif envoyé une fois par jour à l'heure choisie, rattrapage après un redémarrage.
- **Repli ntfy** : si un sujet est réglé, le récapitulatif part aussi via ntfy.sh, pour le cas où le push iOS cesse de fonctionner. C'était une exigence du brief, absente de mon bilan précédent, désormais présente.
- Pastille d'application mise à jour via le push.
- Tests : `notifications.test.ts` (10 cas : silence, heure du récapitulatif, validation, report).

**Sauvegarde** (`/reglages/sauvegarde`, `/api/settings/backup`, `server/backup.ts`)
- Export JSON complet écrit chaque **dimanche à 3 h 10** (Europe/Paris) dans le bucket (`backups/aquarium-AAAA-MM-JJ.json`), 8 sauvegardes conservées. Sans bucket, le fichier va sur le disque du service, qui est éphémère sur Railway.
- Dernière sauvegarde et taille visibles dans l'appli, lancement manuel possible (POST sur la même route).
- Complète l'export JSON/CSV de la phase 1. Cela ne remplace pas une sauvegarde de Postgres elle-même (modèle Railway à envisager, comme le brief le suggère).

---

## État des tests

70 cas vitest : calculateurs 16, domaine (dérive, cyclage, tâches) 22, notifications 10, espèces 22. Non exécutés dans cette analyse ; lancer `npm test` et `npm run check`. Aucun test d'interface.

## Écarts et risques

1. **CLAUDE.md obsolète** : il indique encore que le service de l'appli, le domaine et les clés VAPID restent à créer, et qu'on est en phase 0. Ligne 24 à corriger, avec le domaine `app-production-9ed3.up.railway.app`, le bucket `photos` et les phases faites.
2. **Dossier local en retard** : `/Users/corentin/Desktop/aquarium` s'arrête à `fab22e6` ; GitHub est à `3ba8f2e` (11 commits d'avance, dont l'interface iOS et la phase 5). Un `git pull` est nécessaire avant de continuer à travailler en local.
3. **Critères iPhone de la phase 0** non confirmés (plein écran, push écran verrouillé, 3 à 7 jours, une semaine sans ouverture), alors que le brief demandait de valider avant la phase 1. L'alerte et la limite d'usage Railway restent aussi à vérifier.
4. **Un déploiement a échoué** (10 h 53, commit `0ac80d2`) ; le même commit a été redéployé à 10 h 55 et tous les suivants sont en succès. Les logs montrent aussi des `npm error` sur `SIGTERM` à chaque arrêt de conteneur : normal lors d'un redéploiement.
5. **Fiches non vérifiées** (`data_quality = 'claude'`) : à relire avant tout achat d'animaux.
6. **Licence FishBase CC-BY-NC 4.0** : usage strictement personnel. Les photos Wikimedia exigent d'afficher l'auteur et la licence, ce que l'appli stocke.
7. **Sauvegarde Postgres** : l'export JSON hebdomadaire est en place, pas de sauvegarde de la base elle-même.
8. **Capteurs ESP32 et IA** (phase 6 de ce document) : non commencés, comme prévu.

---

## Passe de fiabilisation (30 octobre 2026)

- **Coach de cyclage** : « prêt » exige d'avoir mesuré au moins une fois de l'ammoniaque ou des nitrites (un bac neuf à l'eau du robinet n'est plus déclaré cyclé). `hasCycled` distingue un bac mûr (pic d'ammoniaque = alerte) d'un bac en cyclage.
- **Alertes** (`collectTankAlerts`) : la dérive repart du dernier changement d'eau ; pas d'alerte NH3/NO2 pendant un cyclage ; le récapitulatif quotidien ne répète pas une alerte déjà poussée depuis moins de 3 jours ; nouvel essai (6 maximum) si ni push ni ntfy n'ont abouti.
- **Sauvegarde hebdomadaire** rattrapée si le service était éteint à l'heure prévue (`backupDue`, vérifiée toutes les 5 minutes).
- **Hors ligne** : une opération invalide ne bloque plus la file ; envoi par lots de 500.
- **Sécurité et robustesse** : freinage de connexion par adresse (voir `ADDRESS_HEADER`/`XFF_DEPTH` dans `.env.example`), endpoints push limités à Apple/Google/Mozilla/Microsoft, cache des pages purgé à la déconnexion, validations (400/404, plage min/max, départ après arrivée).
- **Historique** : 400 jours dans l'état synchronisé, période « 1 an » sur les courbes.
- **CI** : `.github/workflows/ci.yml` lance `svelte-check` et les tests à chaque push.

### Durcissement sécurité (30 octobre 2026)

- Freinage : l'adresse vient de `getClientAddress()` (plus de lecture brute de `x-forwarded-for`, falsifiable) ; `ADDRESS_HEADER=x-forwarded-for` et `XFF_DEPTH=1` définis sur le service `app`.
- En-têtes sur toutes les réponses : CSP (nonce/empreintes SvelteKit, aucune ressource externe), `nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS.
- Corps de requête limité à 2 Mo (7 Mo pour une photo, illimité pour la restauration, plafonné par `BODY_SIZE_LIMIT`).
- Pool Postgres : écouteur d'erreur, `statement_timeout` 30 s, fermeture des connexions inactives.
- Déconnexion : efface IndexedDB et le cache `pages` de l'appareil (avec confirmation s'il reste des saisies non envoyées).
- Sauvegarde : message d'erreur générique (détail dans les logs) ; test push limité à un toutes les 10 s ; export CSV neutralise aussi les cellules commençant par tabulation ou retour chariot.

Reste à faire : modifications hors ligne (corriger une mesure, reporter une tâche, inventaire), synchronisation incrémentale, linter, tests des routes API, copie de sauvegarde hors de Railway.

---

## Encyclopédie (30 octobre 2026)

- **Écran dédié** : onglet « Encyclo » de la barre d'onglets (`/encyclopedie`) avec recherche, accès aux espèces (poissons, invertébrés, plantes, mer), guides par thème et rubrique « Un souci ? ». L'annuaire d'espèces vit maintenant sous `/encyclopedie/especes` ; l'ancienne adresse `/especes` redirige. La recherche globale cherche aussi dans les guides.
- **Guides** (`src/lib/content/`, contenu statique donc disponible hors ligne, testé par `content.test.ts`) : démarrer, entretien et algues, plantes, santé et maladies, vie du bac (nourrir, cohabitation, charge, reproduction, invertébrés), biotopes et styles, lexique. Les biotopes renvoient vers les fiches d'espèces.
- **Fiches enrichies** (`migrations/1763300000000_fiches_enrichies.sql`) : provenance, difficulté, conseils d'entretien, et pour les plantes lumière et CO₂. Les 378 fiches d'eau douce existantes en sont dotées ; une centaine d'espèces d'eau douce ont été ajoutées (`data/core/11-*` et `12-*`).
- **Vérification des noms** : `scripts/verify-names.mjs` compare les noms latins à GBIF et les noms français et tailles à FishBase. Renommages appliqués (champ `was`, l'identifiant de la fiche est conservé) : Marosatherina ladigesi, Corydoras splendens, Helostoma temminckii, Anentome helena, Megalechis thoracata, Micranthemum callitrichoides, Cryptocoryne walkeri.
- Les fiches et guides sont rédigés avec Claude à partir de connaissances générales : les fiches restent marquées « à vérifier » tant que tu ne les as pas confirmées.

---

## Refonte graphique : relief et accueil vivant (30 octobre 2026)

- **Système de relief** (`routes/layout.css`, `lib/relief/`) : élévations `raised` et `lifted` (ombre douce en clair, liseré clair en sombre), cartes colorées `tone-card` et teintées `tone-soft`, apparition au défilement `reveal`. Les mouvements d'ambiance (vagues, bulles, poissons) portent la classe `.ambient`, coupée pour qui préfère moins d'animations.
- **Composants** : `Scene` (ciel selon l'heure, eau qui ondule, bulles), `Tile` (tuile pleine, teintée ou claire avec icône en filigrane), `TankCard` (carte de bac en hauteur : photo de couverture ou eau teintée, température en grand, pied clair avec nourrissage), `Carousel`, `Dock` (raccourcis ronds).
- **Aujourd'hui** : scène d'accueil (salutation, état du moment, anneaux), raccourcis flottants, bloc « À regarder » seulement quand il y a quelque chose, carrousel des bacs, tuiles de tailles variées qui ouvrent leur détail en feuille (à surveiller, cyclage ou changement d'eau, à remplacer ou tests, stabilité, bilan), ruban de la semaine avec progression, puis « Pour toi » (conseils tirés de l'état des bacs, `domain/advice.ts`, puis découvertes du jour).
- **Bacs, Encyclopédie, Atelier** : mêmes principes (carte héroïne et grille de tuiles, mosaïque d'espèces, carrousel de lectures, calculateurs en tuiles).
- Le coach de cyclage ne s'invite plus dans un bac déclaré « actif » dont toutes les mesures sont à zéro.

---

## Idées de peuplement (30 octobre 2026)

- **Catalogue** : 64 idées de biotopes du nano au très grand bac, en eau douce, mer et récif (`src/lib/content/ideas/`). Chaque idée donne une fourchette de volume (indicative, avec une marge), l'eau visée, le décor, les plantes et une liste d'espèces avec quantités et rôles.
- **Calcul** (`src/lib/domain/ideas.ts`) : les quantités suivent le volume (bancs au prorata, vedettes beaucoup moins), respectent l'effectif de groupe de chaque fiche, puis sont réduites jusqu'à une charge biologique confortable (70 % de la capacité). Le calcul réutilise `bioload` et `checkCompatibility` du simulateur de peuplement. Un facteur `dense` permet les bacs volontairement entassés (mbuna, Tanganyika).
- **Écrans** : `/encyclopedie/idees` (volume + type d'eau, classement par pertinence, catalogue par taille), `/encyclopedie/idees/[slug]` (curseur de volume, quantités, charge, compatibilité, ajout à la liste de souhaits d'un bac en projet). Un carrousel « Idées pour N L » apparaît sur l'écran d'un bac en projet, et la fiche d'une espèce indique les idées où elle figure.
- **Données** : 13 fiches ajoutées (`data/core/13-…`), nouvelle clé `bl` (masse adulte en grammes) pour les espèces dont la formule longueur³ s'écarte trop (loches, anguilles, poissons-éléphants, hippocampes), 31 fiches complétées.
- **Tests** : chaque espèce citée existe dans le noyau ; aucune idée n'a de conflit bloquant ni de surcharge, aux trois volumes de sa fourchette ; toutes les tailles de bac ont au moins quatre idées en eau douce.
- **À savoir** : le modèle de charge est prudent pour les gros cichlidés (capacité 0,8 g/L en eau douce) ; les idées de grands cichlidés sont donc proposées à partir de volumes élevés. Contenu rédigé par Claude, non vérifié.

### Plantes et matériel par idée

- **Plantes** (`src/lib/content/ideas/plants.ts`) : pour chaque idée, une liste « biotope strict » (plantes du milieu d'origine, vide quand le biotope n'en a pas : lacs rocheux, récif) et une liste « biotope mixte » (le strict, complété de plantes compatibles avec l'eau, la température et la taille du bac). En mer, ce sont des macro-algues. Un test vérifie que chaque plante existe, qu'elle est du bon milieu et qu'elle supporte la température de l'idée.
- **Matériel** (`src/lib/domain/equipment.ts`) : filtration, chauffage, éclairage, sol, décor, eau (osmoseur, sels, feuilles), tests, engrais, CO₂, courant, couvercle, refroidissement, écumeur, roche, sel… selon le milieu, le volume et le choix de plantes. Chaque élément a une fourchette de prix, un interrupteur (indispensables cochés par défaut) et est reconnu s'il figure déjà dans le projet. Le bouton ajoute les éléments cochés au matériel du bac en projet, avec le milieu de la fourchette comme prix. Prix : ordres de grandeur du neuf en France.

## Réorganisation des écrans projet et idées

- Choix d’un biotope en un geste : le bouton « Choisir ce biotope » de l’écran d’une idée ajoute au projet les espèces (`espece`), les plantes (`plante`, nouveau type, migration `1763400000000_projet_plantes.sql`) et le matériel coché (`equipement`, prix moyen estimé), sans doublon, puis ouvre le projet.
- Écran d’une idée : volume, résumé chiffré et bouton de choix en tête, puis onglets Faune / Plantes / Matériel / Infos.
- Écran du projet : onglets Aperçu / Vivant (animaux et plantes) / Matériel (budget) / Idées.

## Phase 7 : assistant conversationnel (31 octobre 2026)

- **Écran** `/assistant` (entrée par l'Atelier et par le bouton bulle de l'en-tête d'un bac) : un fil par aquarium, réponses en flux, mise en forme minimale (`domain/markdown.ts`, texte échappé), suggestions au démarrage, bouton « Effacer ».
- **Serveur** (`server/assistant.ts`) : Claude `claude-sonnet-5-5` via le SDK officiel, effort moyen, repli côté serveur `fallbacks: "default"`. Routes : `GET/POST/DELETE /api/assistant`, `POST /api/assistant/confirm` (réponses SSE). Le travail se poursuit côté serveur si l'écran est quitté : l'état se relit au retour.
- **Contexte** (`domain/assistant.ts`, `buildContext`) : état du bac (dernières valeurs et plages, alertes, cyclage, tâches, habitants, nourrissage, journal récent), joint à chaque message de l'utilisateur. Le prompt système et les outils ne changent jamais, et l'historique n'est jamais modifié : cache de prompt et blocs de réflexion restent valides.
- **Outils** : lecture `historique_parametre` (exécutée tout de suite) ; écriture `noter_mesure`, `terminer_tache`, `noter_repas`, `ajouter_note`, qui réutilisent les actions des raccourcis. Chaque écriture est mise en pause : une carte Confirmer / Refuser s'affiche, et seul « Confirmer » exécute l'action (contrôle côté serveur, pas seulement dans la consigne du modèle). Un refus est rendu au modèle.
- **Base** : table `chat_messages` (migration `1763500000000_assistant.sql`), incluse dans l'export JSON et la restauration (`chatMessages`).
- **Garde-fous** : session obligatoire, un tour à la fois par bac, 150 messages par jour (`ASSISTANT_DAILY_LIMIT`), 4000 caractères par message, 300 messages par fil (au-delà, effacer), 6 allers-retours outils au plus par demande.
- **Tests** : `domain/assistant.test.ts` (actions, historique affichable, contexte, markdown). Parcours complet vérifié en local contre une fausse API Claude (message, confirmation, refus, export, effacement) ; **jamais exécuté avec la vraie clé ni vu sur iPhone**.
- **Pistes** : outil de consultation des fiches d'espèces (compatibilité), photos envoyées au chat, notifications d'une réponse longue.

### Conversations, photos et accès rapide (31 octobre 2026)

- **Plusieurs conversations par bac** : tables `chat_threads` et `chat_attachments`, colonne `chat_messages.thread_id` (migration `1763600000000_conversations.sql`, qui rattache les messages existants à une conversation par bac). Une conversation de moins de 12 h est reprise à l'ouverture, sinon une nouvelle commence (bouton crayon pour en démarrer une à tout moment). Titre proposé après le premier échange par `claude-haiku-5-5`, repli sur le début du premier message. Un thread_id vide (ancienne sauvegarde restaurée) est rattaché automatiquement.
- **Historique** : toutes les conversations de tous les bacs, groupées par ancienneté (`groupByRecency`), recherche, suppression par glissement (supprime aussi les photos). Routes : `GET /api/assistant/threads`, `GET/PATCH/DELETE /api/assistant/threads/[id]`. *(La page `/assistant/historique` d'origine a été remplacée par la feuille « Conversations » du lot 15.)*
- **Photos** : bouton photo dans la zone de saisie (appareil ou photothèque), jusqu'à 4 par message, réduites côté appareil (1280 px) puis envoyées à `POST /api/assistant/images` ; l'image vit dans le bucket (`chat/<bac>/…`), la ligne dans `chat_attachments`, et le message ne garde qu'un bloc `x_image` que le serveur remplace par une vraie image à chaque tour (octets identiques : cache de prompt intact). Toucher une photo l'agrandit, avec « Ajouter aux photos du bac » (copie dans la galerie). Les photos jamais envoyées sont purgées au bout d'un jour.
- **Accès** : bulle ronde au-dessus du bouton « + » sur tous les écrans à barre d'onglets, qui ouvre le chat du bac affiché (sinon du dernier bac utilisé). Zone de saisie fixée en bas, défilement qui ne vous arrache pas à votre lecture, animation d'apparition des bulles (coupée si le mouvement est réduit), zone de conversation annoncée aux lecteurs d'écran.
- **Robustesse** : `thinking.block_binding.prefix_mismatch_behavior: "drop_block"` (bêta `thinking-binding-controls-2026-08-01`) : si le prompt système change entre deux versions de l'appli, l'API écarte les anciens blocs de réflexion au lieu de refuser la requête.
- **Export** : `chatThreads`, `chatAttachments` (métadonnées, comme `photos`) et `chatMessages`. Aller-retour export, restauration à blanc et restauration réelle vérifié en local.
- **Vérifié en local** contre une fausse API Claude : conversation avec photo, rattachement et refus d'une photo déjà envoyée, 2e conversation, titre automatique, renommage, suppression avec photos, messages orphelins, export puis restauration, rendu mobile (chat, historique, bulle). **Pas vérifié** avec la vraie API ni sur iPhone (appareil photo, clavier).



## V2, lot 1 : identité « Biotope »

- Nom de l'appli **Biotope** (`src/lib/brand.ts`, manifeste, titres, notifications, écrans). Le nom sur l'écran d'accueil de l'iPhone ne change qu'en réinstallant la PWA.
- Nouveau logo (poisson corail dans l'eau lagon, `static/icon.svg`) et icônes PWA régénérées (`npm run generate-pwa-assets`).
- Jetons : `--tint` et `--blue` passent au teal « lagon », ajout de `--coral`, fonds teintés (clair `#eef3f5`, sombre `#050b0e`).
- États vides d'accueil et de Bacs : logo à la place du pictogramme générique.

## V2, lot 2 : onboarding et lancement

- Bienvenue refait en quatre pages : vignette animée `components/Lagoon.svelte` (poisson, bulles, rayons), fonctions (assistant ajouté), rappels, « Prêt en trois étapes ». Rejouable depuis Réglages › À propos › « Revoir la visite ».
- Écrans de lancement iOS (`static/splash/`, générés par `node scripts/make-splash.mjs`, balises dans `app.html`), exclus du précache du service worker.
- Version affichée : 2.0.

## V2, lot 3 : accueil

- Ambiance de la scène d'accueil passée aux teintes lagon (matin, jour, soir corail, nuit).
- Carte « À faire maintenant » sous les raccourcis : la tâche la plus urgente avec un bouton « Fait » (même annulation différée que les listes).

## V2, lot 4 : métier, prévisions

- `domain/forecast.ts` : pour une valeur encore dans la plage, date estimée de sortie de plage au rythme actuel (régression sur 14 jours, repartie du dernier changement d'eau, horizon 21 jours, bruit ignoré, ammoniac et nitrites écartés pendant le cyclage). 8 tests.
- Affichée dans « À regarder » de l'accueil et sous la valeur actuelle de l'écran d'un paramètre.

## V2, lot 5 : qualité technique

- Audit : `npm audit --omit=dev` ne remonte que 3 avis modérés (`minimatch` via `node-pg-migrate`, outil de migration qui ne lit que nos fichiers) : non corrigés, le correctif impose un retour en arrière de version. En-têtes de sécurité déjà en place (nosniff, DENY, referrer, HSTS).
- Contraste : teinte claire assombrie (`#0a7385`, 5,5:1 avec du blanc, 4,9:1 en texte sur le fond) ; nouveau jeton `--on-tint` (encre profonde en sombre) pour les boutons pleins, la teinte sombre claire n'offrant que 2,6:1 avec du blanc.
- Toujours à faire : sauvegarde de Postgres elle-même (volume Railway, réglage du tableau de bord), tests d'interface (dépendance lourde, à valider avant).

## V2, lot 6 : tests d'interface

- Playwright (`@playwright/test`, Chromium, profil iPhone 14) : `npm run test:e2e`. Le serveur de développement tourne sur une base `aquarium_e2e` recréée au lancement (`e2e/prepare-db.mjs`, refuse tout nom de base sans « e2e »).
- Parcours couverts : accès protégé, visite de bienvenue, état vide, carte « À faire maintenant » et prévision, cocher « Fait », écran de l'assistant. Premier lancement : `npx playwright install chromium`.
- Hors du déploiement : Railway ne lance pas ces tests.

## V2, lot 7 : sauvegarde quotidienne

- L'export JSON part désormais **chaque nuit** (après 3 h 10, rattrapé si le service était éteint) au lieu de chaque dimanche : `backupDue` compare le jour de Paris de la dernière sauvegarde.
- Rotation (`domain/backups.ts`) : 7 quotidiennes, puis la plus récente de chacune des 4 semaines suivantes (11 fichiers au plus). Les sauvegardes de volume Railway étant réservées au plan Pro, c'est le seul filet de la base.

## V2, lot 8 : nouvelle organisation des écrans

- Barre d'onglets : **Aujourd'hui, Bacs, Savoir, Plus** (l'ancien « Atelier » et « Réglages » sont fusionnés dans « Plus »). Routes inchangées : `/encyclopedie` = Savoir, `/reglages` = Plus.
- « Plus » (`/reglages`) devient un hub : tuiles Assistant, Calculateurs (`/outils`), Dépenses (total du mois) et Bilan de la semaine, puis les réglages habituels. `/outils` n'affiche plus que les calculateurs, avec retour vers « Plus ».
- Accueil : la rangée de raccourcis (`relief/Dock`, supprimée) fait doublon avec la barre d'onglets ; les tâches du jour passent avant les bacs et les tuiles « En un coup d'œil ».
- Animations : tout écran ouvert depuis un onglet s'empile (push), même au même niveau d'URL.
- Liste des bacs : section « En eau », bac à ajouter en ligne pointillée (la tuile Encyclopédie, redondante avec l'onglet Savoir, est retirée).
- Fiche d'un bac : paramètres juste après l'état et la saisie, rangés par deux (les valeurs en alerte prennent toute la largeur), puis entretien, puis tuiles Journal et Aide.
- Savoir : bascule Guides / Espèces ; Guides = pour commencer, dépannage, thèmes ; Espèces = mosaïque et idées de peuplement.

## V2, lot 9 : encyclopédie enrichie et ajout d'un habitant depuis la base

- **Formulaire d'ajout refait** (fiche d'un bac › Vivants › Ajouter un animal / une plante) : plus de saisie obligatoire d'un nom. `components/SpeciesBrowser.svelte` parcourt la base (catégories Tout / Poissons / Invertébrés / Coraux ou Plantes selon l'eau du bac, recherche sans accents, pagination « Voir plus », base complète FishBase en option), avec vignette photo et pastille d'adéquation au bac (« Convient », « Bac juste », « À régler », « Autre eau »…). Un appui ouvre `SpeciesPreview.svelte` : photo, repères, adéquation détaillée, description, conseils, puis quantité (préremplie avec la taille de groupe conseillée) et date d'arrivée. La saisie à la main reste possible en dernier recours.
- `domain/species.ts › speciesFit` : volume, température, pH et eau du bac comparés à la fiche (6 tests). N'avertit que si les données existent.
- `/api/species` : paramètres `limit` (60 au plus) et `offset` ; tri de parcours = fiches illustrées, faciles puis alphabétique ; en recherche, nom commençant par la saisie d'abord.
- **Noyau** : fichiers `data/core/patch-*.jsonl` (fusion par nom latin avec la fiche de base, `readCore` et `check-core.mjs`) pour enrichir sans réécrire ; les 260 fiches marines qui n'avaient ni provenance ni conseils en ont maintenant, avec des descriptions plus complètes. Nouveaux fichiers `14` à `17` : ~130 espèces (poissons et invertébrés marins, coraux, macroalgues, plantes d'eau froide et de bassin, invertébrés et poissons d'eau douce). Noms latins contrôlés avec `scripts/verify-names.mjs` (synonymes remplacés par le nom accepté, doublons écartés). Espèces sur la liste de l'Union européenne des espèces exotiques envahissantes volontairement absentes.
- Toutes les fiches restent `data_quality = 'claude'` : à relire.

## V2, lot 10 : photos des habitants et retours de navigation

- **Onglet Vivants en cartes** : chaque animal ou plante s'affiche en carte avec sa photo (photo perso si elle existe, sinon photo de la fiche d'espèce reliée, sinon dégradé et icône), son nom et sa quantité. La feuille de détail montre la photo en grand et la description de l'espèce.
- **Photo personnelle par habitant** (migration `photo_habitant` : `inhabitants.photo_key`, `photo_type`) : propre à la fiche du bac, la fiche d'espèce n'est jamais modifiée. Route `/api/inhabitants/[id]/photo` (GET, PUT multipart, DELETE), fichier dans le bucket sous `habitants/<bac>/…`, supprimé avec l'habitant. `photoKey` est un champ en lecture seule de la ressource `inhabitants`.
- **Retours de navigation** (`lib/client/nav.ts`) : le bouton ‹ de `NavBar` revient à l'écran réellement précédent (`history.back()`), avec son vrai libellé, au lieu d'un lien fixe qui empilait un nouvel écran ; le lien d'origine ne sert plus que de repli à l'ouverture directe. La fiche d'espèce ouverte par un lien (`?id=`) renvoie à l'écran d'origine (bac, idée…) au lieu d'afficher la liste. Les écrans de saisie et de création utilisent `goBack` plutôt que `history.length`.
- **Bandeau commun du bac** : `aquariums/[id]/+layout.svelte` porte la photo de couverture, le titre et le contrôle Suivi · Tâches · Vivants · Journal pour les quatre onglets ; seul le contenu change dessous. Les actions propres à un onglet (nouvelle tâche, photo, note, événement) passent par `ios/tankHeader.svelte.ts` et s'affichent sous les onglets.

## V2, lot 11 : un parcours personnalisé

- **Profil** (`domain/profile.ts`, route `/api/settings/profile`, clé `profile` de `app_state`, copie locale dans `localStorage` pour l'affichage immédiat et hors ligne) : prénom, niveau (débutant, expérience, confirmé), centre d'intérêt (poissons, plantes, récif, équilibre de l'eau) et couleur d'accent. Formulaire commun `components/ProfileForm.svelte`, utilisé par Plus › Mon profil et par une nouvelle page « Faisons connaissance » de l'accueil du premier lancement (5 pages).
- **Couleur d'accent** : cinq teintes (Lagon par défaut, Corail, Algue, Lilas, Ambre), jetons `--tint`/`--blue` surchargés par `data-accent` sur `<html>` (clair et sombre, contraste vérifié), posé avant le premier affichage par `app.html`.
- **Accueil** : « Bonsoir Corentin » ; conseils « Pour toi » classés selon le niveau (bases d'abord pour un débutant, écartées pour un confirmé) et le centre d'intérêt ; carte **Ton parcours** avec six jalons adaptés au niveau (premier bac, première mesure… jusqu'à stabilité de 85 % et six mois de suivi) et le prochain jalon à un appui.
- Tests : `profile.test.ts` (10) et un parcours Playwright.
- **Fiche d'un bac sur un seul écran** : Suivi, Tâches, Vivants et Journal sont des composants (`lib/tank/*.svelte`) rendus par `aquariums/[id]/+layout.svelte` sous le bandeau commun. Changer d'onglet ne navigue plus : le contenu se remplace avec un fondu, l'adresse suit (`replaceState`), les onglets déjà ouverts restent en vie (retour instantané, rien ne recharge). Les routes `/taches`, `/inventaire` et `/journal` existent toujours (liens, notifications) et ouvrent le bon onglet.

## V2, lot 12 : audit UX mobile

Audit de l'interface sur un viewport iPhone (390 px, clair et sombre), puis corrections. Pas de changement de données ni de migration.

- **Bulle de l'assistant** : elle recouvrait des valeurs et des boutons (chevrons, nom du bac, carte de paramètre) et doublait des accès déjà présents. Elle n'apparaît plus dans l'en-tête d'un bac (Suivi, Tâches, Vivants, Journal) ni sur « Plus » ; ailleurs elle se range sur le bord pendant le défilement.
- **Cibles tactiles ≥ 44 pt** : boutons ronds des barres (36 → 44 px), stepper ± de la saisie de mesures (32 → 44 px), `Stepper`, contrôles segmentés (32 → 40 px), Annuler et Ajouter de la saisie.
- **Saisie de mesures** : « Suivant » du clavier passe au paramètre suivant (le dernier referme le clavier) sans confirmer l'ancienne valeur grise ; bouton « Ajouter N mesures » collé en bas, à portée du pouce.
- **Contraste** (AA) : `--label2` à 0,72 ; vert, orange et rouge assombris en thème clair (texte posé sur blanc), teintes vives conservées sur les surfaces sombres ou colorées (classe `.vivid`, `tone-card`, scène d'accueil, cartes de bac) et en thème sombre. Noms de bac et de paramètre teintés assombris.
- **Honnêteté de l'état d'un bac** : « Tout est dans la plage » devient « Valeurs mesurées dans la plage » avec la liste des paramètres jamais mesurés ou sans mesure depuis plus de 14 jours.
- **Divers** : texte des réponses de l'assistant et des guides sélectionnable (`selectable`) ; écran d'un paramètre sans mesure : invitation à saisir au lieu d'un grand cadre vide ; périodes « 7 j · 30 j · 3 mois · 1 an » au lieu de « S · M · 3 M » ; alertes de l'accueil avec le bac sous le message ; apostrophe typographique dans la barre d'onglets.
- Tests : 2 parcours Playwright ajoutés (saisie au clavier, bulle de l'assistant).

## V2, lot 13 : visite guidée du premier lancement

Après l'écran d'accueil (« Bienvenue dans Biotope »), une visite guidée présente les écrans de l'appli sur les vrais éléments. Conçue avec les règles d'onboarding de la base UX (toujours passable, retour possible, progression visible, une idée par étape, mouvement réduit respecté).

- **Parcours** (`domain/onboarding.ts`, `TOUR_STEPS`) : huit étapes de deux phrases au plus : présentation, Aujourd'hui, Bacs, assistant, bouton + (mesure), Savoir, Plus, conclusion. Chaque étape change d'écran derrière la carte et met en lumière l'onglet, la bulle ou le bouton réel (attributs `data-tour` du layout). Conclusion : « Créer mon premier bac » si le compte n'a pas de bac, sinon « Terminer ».
- **Interface** (`ios/Tour.svelte`) : projecteur arrondi qui glisse d'un élément à l'autre, carte posée au-dessus ou au-dessous selon la place, « Étape n sur 8 » et points de progression, Précédent, Passer, flèches et Échap au clavier, focus gardé dans la carte (`role="dialog"`), page figée derrière. Si l'élément ciblé est absent, la carte reste centrée.
- **État qui suit le compte** (`/api/settings/onboarding`, clé `onboarding` de `app_state`, copie dans `localStorage`) : `{ welcomeDone, tour: pending | done | skipped }`. Le serveur fait foi, donc rien ne se rejoue sur un autre appareil. Un compte d'avant la visite guidée qui a déjà des bacs est marqué comme installé sans rien lui montrer. Le drapeau local `onboarded` est conservé et resynchronisé.
- **Déclenchement** : seulement sur un écran d'onglet, après l'accueil, jamais par-dessus un formulaire ou une feuille. Rejouable depuis Plus › À propos › « Revoir la visite guidée » (« Revoir l'accueil » ouvre l'accueil).
- Logique pure isolée de l'interface (`resolveOnboarding`, `shouldAutoStartTour`), réutilisable telle quelle dans une version empaquetée pour les magasins d'applications.
- Tests : `onboarding.test.ts` (10) et le parcours Playwright du premier lancement étendu (démarrage automatique, retour, abandon, persistance serveur, relecture jusqu'à la création du bac).

## V2, lot 14 : identité visuelle et expérience

Une équipe d'experts (UI/UX, expérience utilisateur, frontend web et mobile, artiste) a analysé l'interface en lecture seule, puis implémenté, puis une revue sur captures iPhone (clair et sombre) a corrigé les défauts restants. Pas de changement de données ni de migration. La charte reste « façon iOS » : l'identité Biotope s'y ajoute par la lumière, l'eau et le mouvement.

- **Principe de mouvement : l'eau encaisse vite, ondule, se calme.** Jetons `--dur-press/s/m/l/fill` (90 à 800 ms, rien au-delà de 520 ms hors jauges) et `--ease-out/in/nav/pop/spring` dans `layout.css`. Appui rapide puis léger rebond au relâchement (`pressable`, `btn-*`), ressort `linear()` pour les indicateurs. Rayons (`rounded-chip|field|card|hero`), élévations teintées lagon (`--elev-1/2/3`), lumière d'eau en coin des cartes (`--caustic`, `--water-edge`, qui suivent la couleur d'accent). Grands titres en SF Rounded, comme les chiffres. Focus plein (3:1).
- **Transitions signature.** Barre d'onglets : pilule d'accent qui glisse (ressort 520 ms), icônes contour → plein en fondu, onglets qui dérivent de 14 px dans le sens du déplacement. Feuilles, alertes et menus ont enfin une **sortie** animée (la feuille repart de la position du doigt, `motion/presence.svelte.ts`). **Goutte de thème** : le passage clair ↔ sombre se révèle en cercle depuis le doigt (View Transition, `motion/theme.ts`) ; le thème automatique et le changement d'accent fondent les couleurs (jetons enregistrés en `@property`).
- **Correctifs de fond.** Réduction des animations : les boucles infinies ne scintillent plus (`animation-iteration-count: 1`, classe `.busy` = souffle d'opacité) ; `mix-blend-mode: normal` sur les transitions d'écran (plus de voile blanchi) ; course sur `data-nav` (double appui) ; bulle de l'assistant qui glisse au lieu de sauter ; `touchcancel` ne valide plus un geste ; `SwipeRow` ne perd plus son retour. Les ambiances (bulles, vagues, poissons) se mettent en pause hors écran ou appli en arrière-plan (`use:ambient`) ; réglage **Ambiance animée** dans Réglages › Affichage.
- **Direction artistique** (`src/lib/art/`, palette `--art-*` dans `art/tokens.css`) : la marque est une bulle devenue poisson (`Mark`), tête vers la droite ; icône de l'appli refaite (lisible jusqu'à 16 px, maskable sans cadre) ; écrans de lancement sans texte ; loader maison (poisson qui fait le tour d'un anneau, `Spinner` garde ses props) ; caustiques selon le type d'eau (`Caustics`) ; **états vides illustrés** (`EmptyState` : aucun bac, aucune tâche, aucune mesure, aucun habitant, hors ligne) ; scène d'accueil au ciel continu (interpolé à la minute), poissons qui nagent dans le bon sens.
- **Expérience.** `voice.ts` centralise la voix (tutoiement, phrases courtes, ni « ! » ni emoji, variantes stables par jour) ; toasts typés (ok, info, alerte, erreur persistante) et `ui.fail(e)` qui remplace les messages bruts ; **verdict après une saisie** (« Nitrates à 42 mg/L, au-dessus de 40 » avec lien, ou « dans la plage », y compris hors ligne) ; tâche cochée : phrase, coche qui se pose, onde, sortie glissée ; « Nourri » : flocons et annulation ; anneaux du jour : halo une seule fois par jour, jamais sur un faux positif ; jalons et anniversaires de bac (30, 100, 365 jours), jamais de série ni de culpabilité ; horloge vivante (la PWA reprise le lendemain affiche le bon jour, « Encore debout ? » la nuit) ; squelette de chargement après 150 ms ; pastille « Hors ligne · N saisies gardées » puis « Tout est envoyé » ; voile de démarrage lagon aligné sur l'écran de lancement.
- **Retour tactile** (`motion/haptic.ts`) : sur iOS, un `<input switch>` caché fait « tic » (Safari 17.4+, ruse non documentée, silencieuse en cas d'échec) ; réglage **Retour tactile**. Jamais le seul signe d'une action.
- **Revue sur captures** : contraste AA des cartes colorées (dégradé de lisibilité), carte orpheline de la liste des bacs, bulle de l'assistant absente de Réglages, pilule d'onglet teintée, liseré des tuiles calculé sur leur teinte, passage des rayons et ombres en ligne vers les jetons.
- **Tests** : `voice.test.ts`, `clock.test.ts`, `celebration.test.ts`, ajouts à `profile.test.ts` ; `e2e/motion.spec.ts` (mouvement réduit sans boucle infinie, bulle, double navigation, pilule, pastille hors ligne, squelette, hors ligne sans cache).
- **À valider sur l'iPhone** (non vérifiable hors appareil) : retour tactile (coche, « Nourri », seuils de glissement), fluidité de la pilule avec `view-transition-name`, alignement du voile avec l'écran de lancement, geste de retour par le bord en PWA installée, goutte de thème. **L'ancienne icône reste sur l'écran d'accueil jusqu'à la réinstallation de la PWA** (supprimer puis « Sur l'écran d'accueil »).

## V2, lot 15 : assistant, conversations gérables et écran refait

Constat : la liste des conversations et la suppression par glissement existaient déjà (phase 7), mais cachées : une petite icône menait à une page à part, et supprimer ne se faisait que par un geste qu'on ne devine pas. Ce lot fait de la liste une partie de l'écran, ajoute les autres façons de supprimer et de renommer, et redessine l'écran aux couleurs de Biotope. Pas de migration.

- **Liste des conversations** (`src/lib/assistant/ThreadSheet.svelte`, feuille plein écran) : ouverte par le titre de l'en-tête (avec le bac dessous), par le menu « … » et par « Reprendre » sur l'accueil d'une conversation vide. Recherche tolérante aux accents, filtre par bac (2 ou 3 bacs), groupes par ancienneté, une ligne par conversation (pastille aux couleurs de l'eau du bac, titre, début de la question, bac · messages · photos, heure). Toucher une ligne rouvre la conversation sans quitter l'écran ; si une réponse était en cours d'écoute, on la quitte proprement (le serveur la termine et l'écrit, elle se retrouve à la réouverture). La page `/assistant/historique` est supprimée.
- **Supprimer**, partout avec la même alerte (`threads.confirmRemove`, texte de `describeDeletion` : ce qui part, nombre de photos, « les photos déjà ajoutées à la galerie du bac restent ») : glissement vers la gauche (Supprimer jusqu'au bout, Renommer), appui long (menu de verre), « Sélectionner » pour en retirer plusieurs (Tout sélectionner, Supprimer (n)), et menu « … » de la conversation affichée. Après suppression de la conversation ouverte, retour à un écran vierge.
- **Fichiers** : `purgeThread` (serveur) supprime d'abord les photos du bucket, puis la conversation (messages et lignes de photos partent avec elle). Si le stockage refuse, la conversation est gardée et un message dit de réessayer (avant, un échec laissait des fichiers sans plus aucune ligne pour les retrouver). La conversation est verrouillée pendant la suppression. `DELETE /api/assistant/threads` `{ ids }` → `{ deleted, kept }` (jusqu'à 200 ; une réponse en cours ou un échec de stockage la garde). Les copies envoyées dans la galerie du bac sont des fichiers à part : elles restent.
- **Renommer** : feuille « Renommer » (menu « … », glissement, appui long) ; un titre vidé redonne le titre automatique. La liste (`GET /api/assistant/threads`) renvoie en plus `messages` et `images`.
- **Écran refait** : en-tête avec titre et bac touchables, bouton « nouvelle conversation » et menu « … » ; visage de l'assistant = le poisson de la marque (`Avatar`) ; bulles de l'utilisateur en dégradé d'accent avec l'encre `--on-tint` (lisible en sombre) ; repères d'heure façon Messages (`withTimeMarks`, heure de Paris) ; accueil avec la vignette `art/EmptyChat`, l'état du bac, trois questions tirées de son état (`suggestPrompts` : alerte, cyclage, tâches, sinon classiques) et « Analyser une photo » ; cartes d'action devenues des reçus (À confirmer, Enregistré, Refusé, Pas enregistré) ; état d'attente « Je relis l'historique (nitrates)… » (événement de flux `status`) ; bouton « Aller au dernier message » ; zone de saisie en verre où l'on peut écrire pendant qu'il répond ; un message refusé avant d'être parti (hors ligne, limite du jour, assistant non configuré) revient dans la zone de saisie avec ses photos ; espaces insécables avant `? ! : ;` (`frenchSpaces`).
- **Tests** : `assistant.test.ts` (repères d'heure, date de liste, propositions, texte de suppression, typographie) ; parcours Playwright « conversations retrouvées, renommées et supprimées avec leurs photos » (liste, recherche, reprise, renommage, sélection et alerte, lignes supprimées en base, suppression de la conversation affichée).
- **Vérifié en local** (navigateur en taille iPhone, clair et sombre, contre une fausse API Claude) : envoi, flux, carte de confirmation, lecture d'historique, conversation avec deux photos, changement de conversation pendant un flux, liste, recherche, sélection multiple, alerte, fichiers du stockage local effectivement supprimés, renommage, menu d'appui long (événements simulés). **À valider sur l'iPhone** : le glissement tactile et l'appui long réels dans la feuille, le clavier et la zone sûre autour de la zone de saisie, la lisibilité des pastilles. Toujours jamais exécuté avec la vraie clé Claude.

## V2, lot 16 : l'aquarium vivant

Chaque bac a désormais une scène animée en plein écran (`/aquariums/[id]/vivant`), peuplée de ses vrais habitants. Rien n'est décoratif au hasard : ce qu'on voit vient des données déjà saisies. Pas de migration, pas de dépendance, aucune image téléchargée (tout est dessiné par le code).

- **Accès** : carte animée « Aquarium vivant » sur l'onglet Suivi d'un bac qui a des habitants.
- **Les habitants** (`src/lib/vivant/looks.ts`, `sprites.ts`) : le genre latin donne la silhouette, la livrée et l'allure (banc, solitaire, fond, ventouse, caché le jour…), la taille adulte donne l'échelle. À défaut de genre connu, les mots de couleur du nom, puis une forme générique. Toutes les fiches du noyau sont couvertes par un test. Au plus 24 individus dessinés par espèce, 72 en tout.
- **L'eau dit les mesures** (`domain/vivant.ts › waterMood`) : nitrates et phosphates hauts = eau verte et algues sur la vitre ; changement d'eau ancien = voile ; ammoniac ou nitrites = poissons à la surface ; température = rythme de nage. Une mesure de plus de 45 jours est ignorée. La feuille « Lire l'eau » dit ce qu'on voit, pourquoi, et mène au paramètre. Des images, pas un diagnostic.
- **La machine à remonter le temps** : une frise de la mise en eau à aujourd'hui, un film de 9 à 26 secondes, avec les arrivées, départs et changements d'eau en légende. Les plantes poussent, l'eau suit les mesures de l'époque (la copie locale garde 400 jours de mesures et 180 jours d'évènements).
- **Gestes** : glisser pour déplacer la vue, toucher un habitant pour sa carte et sa fiche, toucher la vitre fait fuir les poissons proches. « Nourrir » jette des flocons **sans rien enregistrer** ; « Noter ce repas pour de vrai » l'enregistre, si le compte du jour n'y est pas. Lumière selon l'heure ou forcée, coraux fluorescents la nuit, bruit de l'eau synthétisé (coupé au départ). Les commandes s'effacent après 7 secondes, l'écran reste allumé.
- **Moteur** (`engine.ts`) : canevas 2D, chaque espèce peinte une fois puis découpée en tranches pour nager. En pause hors écran ou appli en arrière-plan ; image fixe si les animations sont réduites ou si « Ambiance animée » est coupée (bouton lecture toujours présent). Liste accessible des habitants et description du canevas.
- **Tests** : `vivant.test.ts`, `looks.test.ts`, et un parcours Playwright (ouverture, explication de l'eau, repas noté seulement sur demande, retour dans le temps).
- **À valider sur l'iPhone** : fluidité et batterie, son, maintien de l'écran allumé, zones sûres en haut et en bas.

## Correctif : alerte ammoniac masquée sur un bac actif (23 décembre 2026)

- **Le bug** : le cyclage était déduit des seules mesures, sans regarder l'étape du bac. Un bac actif dont le passé ne contenait que des zéros (ou aucune mesure) était traité comme un cyclage qui démarre : un ammoniac à 2 mg/L n'alertait pas (ni accueil, ni rappel push), et la carte du bac affichait « En cyclage ».
- **La règle désormais** : un bac n'est en cyclage que s'il est **déclaré** « en cyclage » et jamais encore prêt (`domain/cycling.ts › isCycling`). Partout ailleurs, l'ammoniac et les nitrites hors plage alertent. Alertes, prévisions, cartes, coach et bilan suivent la même règle.
- **Bilan et notification du dimanche** : ils ne comptent plus « hors plage » l'ammoniac et les nitrites attendus d'un bac en cyclage (même chiffre que l'accueil).
- **Réglages d'un bac actif** : « Repasser en cyclage », tant que ses mesures ne montrent pas un cycle déjà bouclé.
