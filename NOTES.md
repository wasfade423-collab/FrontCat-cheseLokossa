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
- Mode sombre non implémenté (bonus non requis).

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

## Basculer vers Laravel

1. `VITE_USE_MOCK=false`
2. `VITE_API_URL=https://votre-api/api/v1`
3. Vérifier CORS + Sanctum Bearer
4. Adapter uniquement `src/lib/api/real.ts` / `types.ts` si le contrat diverge
