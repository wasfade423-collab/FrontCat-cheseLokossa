# NOTES — hypothèses de réalisation

## Décisions

- SPA pure : `ssr=false`, `prerender=false`, `adapter-static` avec `fallback: 'index.html'`.
- Mode mock activé par défaut (`VITE_USE_MOCK=true`) pour la démo client.
- Token d'auth persisté dans IndexedDB (`idb-keyval`), pas dans l'URL.
- File hors-ligne IndexedDB pour présences et notes ; sync via `POST /sync`.
- En mode démo (`VITE_USE_MOCK=true`), le mode Avion (`navigator.onLine === false`) bloque `mockApi.sync()` : les saisies restent en file jusqu’au retour du réseau. En mode réel, la joignabilité reste déterminée par `pingApi()` / `fetch()`, jamais par `navigator.onLine` seul.
- Calculs pédagogiques (moyenne, présence, décisions, clôture) implémentés dans le mock pour coller au futur back.
- Bulletins / attestations mock : HTML Blob + ouverture / impression.
- Icônes PWA : croix stylisée or sur fond bleu profond (#1F3A5F).
- Typo : Lora (titres) + Inter (corps).
- Select / inputs numériques : certaines valeurs sont liées en number ; conversion implicite côté UI acceptable en démo.

## Périmètre volontairement simplifié

- La page `/app/station` redirige vers le dashboard responsable (contenu déjà dans le dashboard).
- `/app/resultats` redirige vers `/app/deliberation` (même vue liste).
- Export Excel réel remplacé en mock par un CSV léger.
- Push notifications : permission navigateur + simulation locale en mock.
- Mode sombre disponible via le bouton « Sombre » (profil, barre latérale, connexion).

## Clôture en démo

Pour démontrer la clôture sans bloquer trop longtemps : le curé peut valider les classes puis ouvrir la délibération ; les anomalies restantes sont listées avec liens. En conditions réelles, toutes les notes/présences/décisions doivent être complètes.

## Phase 2 — hypothèses

- `absent_justifie` aux répétitions suit la même règle que les séances : il compte comme une présence (inclus au numérateur et au dénominateur). À confirmer avec la paroisse.
- Si le catéchumène n'appartient à aucun mouvement, ou si aucune répétition n'a encore été tenue, le poids des mouvements vaut 0 : le taux global égale le taux de catéchèse.
- La règle de retraite s'applique aux retraites **passées** (date ≤ aujourd'hui). Une retraite à venir n'entraîne pas encore de refus automatique.
- Une présence de retraite non saisie après la date de la retraite équivaut à un refus automatique « Retraite non effectuée ».
- Un responsable local peut saisir la présence d'un événement en repli du catéchiste.
- Les comptes de démo `parent1`, `parent2`, `mouv1` et `mouv2` n'imposent pas le changement de mot de passe, contrairement aux comptes parents créés en cours d'année.
- Les rappels J-3 / J-1 sont simulés uniquement par les notifications déjà présentes dans le seed ; aucun cron n'est exécuté dans le mock.
- En production, le calcul du taux global et la règle de retraite restent côté serveur (Laravel).

## Feuille de route de test (Phase 2)

Mot de passe commun : `Demo1234`.

1. `responsable1` crée un mouvement à Sainte-Anne et désigne un responsable.
2. `mouv1` crée une répétition et saisit la présence (tester aussi hors-ligne).
3. `cure` crée la retraite des niveaux 3 et 5, puis un événement libre.
4. `catechiste1` reçoit la notification d'événement et saisit la présence.
5. Un catéchumène absent à la retraite apparaît Refusé avec « Retraite non effectuée » ; le comité l'admet avec motif ; le curé le recale.
6. `parent1` voit ses notifications et la fiche d'un enfant ; l'accès à l'enfant d'un autre parent est refusé.

## Phase 3 — hypothèses

- Le niveau d’un nouveau catéchumène est choisi par le secrétaire ; le curé peut le corriger ensuite via un transfert d’inscription.
- La carte est cochée par défaut pour une première inscription, décochée pour une réinscription (modifiable par le secrétaire).
- Les 10 réinscriptions `en_attente_paiement` du seed concernent l’année ouverte 2026-2027, afin que le catéchiste et le secrétaire puissent démontrer la file sans clôturer l’année. Une clôture crée ensuite les inscriptions de l’année suivante également en `en_attente_paiement`.
- Le lancement d’année ne passe plus les inscriptions prévisionnelles en `active` : seules les inscriptions payées (ou dérogées) sont visibles du catéchiste. Le récapitulatif « x réinscriptions payées, y en attente » est renvoyé par `POST /years/{id}/launch`.
- Un doublon (même nom + date de naissance) bloque la création tant que le secrétaire n’a pas confirmé ; la réinscription d’une personne déjà connue se fait depuis la file « Réinscriptions ».
- En mode mock, reçus, fiches d’accès et cartes sont des documents HTML imprimables (comme les bulletins). Laravel produira des PDF.
- Le code d’inscription suit le format `INS-AAAA-000123-XXXX` : compteur + suffixe aléatoire non devinable.
- Le compte de démo `secretaire1` impose le changement de mot de passe à la première connexion, conformément au parcours secrétaire.
- Les totaux directeur sont exposés par `GET /dashboards/paiements/totaux`, sans détail nominatif.
- Le statut de paiement famille est exposé par `GET /paiements/statut`.
- Le QR de la carte encode uniquement l’identifiant `kt…`. En démo, l’image QR est générée côté document HTML.
- `POST /catechumens` reste disponible pour le curé / l’admin en secours, mais renvoie 403 pour un catéchiste. Le parcours nominal passe par `POST /inscriptions`.
- Le baptême n’est plus précoché à l’inscription : le secrétaire doit choisir explicitement « Baptisé » ou « Non baptisé ».
- Pour démontrer la clôture, le seed de démo complète les présences, notes, validations et retraites de 2026-2027 et prépare l’année 2027-2028. Les contrôles réels de clôture restent inchangés.
- Après clôture, le catéchiste est rattaché à sa classe de l’année suivante afin de constater qu’un élève réinscrit réapparaît après paiement.
- Le QR de la carte encode uniquement l’identifiant du catéchumène (`kt…`), sans montant ni donnée de paiement.
- Les évaluations sont créées uniquement par le Directeur ou le Curé, sur l’année active. Le catéchiste saisit les notes ; il ne crée pas d’évaluation. La création notifie les catéchistes concernés, les catéchumènes concernés, leurs parents et le responsable local du site.
- À la clôture, les inscriptions encore `en_attente_paiement` ne sont pas promues : elles sont reportées sur l’année suivante, au même niveau, toujours en `en_attente_paiement`, et restent encaissables par le secrétaire. L’inscription de l’année close passe en `archivee`.
- Le motif de correction d’une présence de plus de 7 jours voyage dans la file hors-ligne (`AttendanceSyncPayload.motif`) et doit être transmis à `PUT /sessions/{id}/attendances`.

## Feuille de route de test (Phase 3)

Mot de passe commun : `Demo1234`. `secretaire1` doit changer son mot de passe à la première connexion.

1. `secretaire1` inscrit un catéchumène et un nouveau parent → fiche et code imprimés.
2. `catechiste1` voit l’élève dans sa classe (s’il est affecté au niveau 3 paroisse) et saisit les présences. Aucun bouton de création n’est visible.
3. `catechiste1` vérifie un code d’inscription : « Payé », nom, classe, date, sans montant. Un code inconnu oriente vers le secrétariat.
4. Un élève `en_attente_paiement` (ex. Grâce Hounkpatin, niveau 3 paroisse) n’apparaît ni dans « Ma classe », ni dans les présences, ni dans les effectifs.
5. `secretaire1` encaisse une réinscription en attente → l’élève devient visible pour le catéchiste de sa classe.
6. `secretaire1` enregistre une dérogation demandée → `cure` accorde avec motif → l’inscription devient active.
7. `cure` change les tarifs : les paiements déjà enregistrés conservent leurs montants.
8. `catechiste1` ne voit jamais de montant, ni dans les listes, ni dans la vérification de code.
9. Les parcours hors-ligne, PWA, date de séance non future et Phase 2 (mouvements, parents, événements) restent inchangés.

## Playwright — bugs réels observés

Ces points ont été distingués des erreurs de sélecteur pendant `npx playwright test --project=pc`.

- Après clôture, la fiche catéchumène du curé charge l’inscription de l’année suivante (préparée) : le bouton bulletin reste désactivé. Le téléchargement fonctionne depuis `/app/documents` du catéchumène une fois l’année close.
- La fiche enfant côté parent propose « Ouvrir le bulletin » même avant clôture ; l’API refuse ensuite avec un toast.
- Un catéchiste qui ouvre `/app/presences/<séance d’une autre classe>` n’obtient pas « Accès non autorisé » : la liste d’élèves est simplement vide, sans bouton d’enregistrement.
- Le catalogue A3 indique que le curé ne peut pas ouvrir `/app/parametres-annee` ; l’application l’autorise (tarifs). Le catalogue A4 indique que le responsable local ne peut pas ouvrir `/app/catechumenes` ; l’application l’autorise pour sa station.
- Le seed de démo valide déjà toutes les classes et complète les saisies : les scénarios de validation / clôture / saisie doivent d’abord annuler une validation pour retrouver un état éditable.

## Basculer vers Laravel

1. `VITE_USE_MOCK=false`
2. `VITE_API_URL=https://votre-api/api/v1`
3. Vérifier CORS + Sanctum Bearer
4. Adapter uniquement `src/lib/api/real.ts` / `types.ts` si le contrat diverge
