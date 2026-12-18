# PROMPT CURSOR — Front PWA « Plateforme de gestion de la catéchèse paroissiale »

Tu es un développeur front senior (Svelte/TypeScript). Construis **l'application front complète**, avec un **design soigné**, prête pour une **démo client demain 08h depuis un PC**. Le back est une **API Laravel séparée** (en cours de développement). Le front doit donc :

1. fonctionner **tout de suite en mode démo** (données simulées réalistes, aucune API nécessaire) ;
2. basculer sur la **vraie API** en changeant uniquement une variable d'environnement.

Travaille **phase par phase** (section 12), en vérifiant que `npm run dev` et `npm run build` passent à la fin de chaque phase. Ne demande pas de confirmation pour les choix de détail : décide, et note les hypothèses dans `NOTES.md`.

---

## 1. Contexte métier (à comprendre avant de coder)

Une paroisse catholique a des classes de catéchèse à la paroisse et dans **3 stations**. Niveaux **1 à 5**. L'app numérise tout le cycle d'une **année de catéchèse** : inscriptions, présences (séances + messes), notes, délibération, clôture, promotion/archivage, bulletins.

### Acteurs (rôles)

| Rôle (`role`) | Ce qu'il fait |
|---|---|
| `catechumene` | Compte **lecture seule** : ses présences, notes, bulletins, calendrier des évaluations, historique, attestation. |
| `catechiste` | Enseigne **une classe** (une année). Crée le compte des catéchumènes à la 1ère séance, saisit présences (séances + messes) **et notes** de ses catéchumènes, reçoit les notifications d'évaluation. (Le « maître catéchiste » n'est PAS un rôle séparé.) |
| `responsable_local` | Catéchiste choisi pour **une station**. Voit toute sa station (classes, saisies manquantes, résultats). Lecture + relance des catéchistes. Aucun pouvoir de validation. |
| `cure` | Curé principal. Vue **globale** paroisse + stations. Voit qui est présent et quand, **recale dans les deux sens** (Admis ↔ Refusé, motif obligatoire), valide l'année (par classe, station, paroisse), **nomme** (catéchistes par classe, responsables locaux), **lance** et **clôture** l'année. |
| `directeur` | Directeur paroissial de la catéchèse = **le comité paroissial** (compte unique partagé). Crée les **dates d'évaluation**, fixe les **coefficients et seuils** au lancement de l'année (le système propose ceux de l'année précédente), **saisit/publie les décisions** du comité (admet / refuse un catéchumène si nécessaire, avec motif + date de réunion). |
| `admin` | Gestion des comptes et support. Aucun accès aux décisions pédagogiques. |

### Règles de gestion que l'UI doit refléter

- **Calcul fait côté serveur** (le front affiche, ne recalcule pas en prod) : moyenne pondérée = Σ(note×coef)/Σcoef ; taux de présence ; **décision automatique** = *Admis* si moyenne ≥ seuil moyenne **ET** présence ≥ seuil présence, sinon *Refusé*. Seuils et coefficients **figés au lancement de l'année**.
- Décision à 4 niveaux affichés : **automatique → comité → curé → finale** (la finale = celle du curé si elle existe, sinon celle du comité, sinon l'automatique).
- Statuts d'année : `preparee → ouverte → en_deliberation → cloturee`.
- **Clôture** : bloquée tant que des données manquent (notes d'une évaluation, présences d'une séance planifiée, décisions de délibération, classes non validées par le curé). Afficher la **liste des anomalies avec lien direct** vers chaque correction. Après clôture : année **verrouillée** (tout en lecture seule), promotion automatique des admis des niveaux 1–4 au niveau +1, refusés restent au même niveau, **niveau 5 admis → archivé + attestation (PDF), pas de 6e inscription**, niveau 5 refusé → reste en niveau 5 (redoublement possible plusieurs fois). Les inscriptions générées sont « prévisionnelles » jusqu'au lancement de l'année suivante par le curé.
- Bulletins, résultats, historiques **consultables après clôture**, jamais modifiés.
- Toute modification après saisie initiale demande un **motif** (journalisé côté serveur).
- Présence : `present | absent | absent_justifie`. Note sur 20, ou « absent à l'évaluation ».
- Notifications : le catéchiste voit un **bandeau/modal à la connexion** pour chaque évaluation non lue + notification push (+ e-mail géré par le back).

---

## 2. Stack imposée

- **SvelteKit** + **TypeScript**, mode **SPA** : `adapter-static` avec `fallback: 'index.html'`, `export const ssr = false; export const prerender = false;` dans `+layout.ts`.
- **Svelte 5** (runes : `$state`, `$derived`, `$effect`, `$props`).
- **Tailwind CSS** pour le style + variables CSS pour les design tokens (section 4).
- **@vite-pwa/sveltekit** (ou `vite-plugin-pwa`) : manifest, service worker, installable.
- **idb-keyval** (ou `idb`) pour IndexedDB (file d'attente hors-ligne + cache).
- **lucide-svelte** pour les icônes.
- Graphiques : **SVG/CSS faits maison** (barres, anneau de progression) ou `chart.js` seulement si indispensable. Rester **léger**.
- Pas d'autre grosse dépendance UI. Pas de localStorage pour le token si IndexedDB/mémoire suffit ; sinon `localStorage` pour le token est acceptable.
- Langue UI : **français** uniquement (centraliser les textes dans `src/lib/i18n/fr.ts`).

Variables d'environnement (`.env`, `.env.example` à fournir) :

```
VITE_API_URL=http://localhost:8000/api/v1
VITE_USE_MOCK=true        # true = données simulées, false = vraie API Laravel
VITE_APP_NAME=Catéchèse Paroissiale
```

---

## 3. Architecture du projet

```
src/
  lib/
    api/
      client.ts          # fetch wrapper : base URL, Bearer token, JSON, gestion 401/403/422/5xx
      types.ts           # tous les types TS du contrat (section 6)
      index.ts           # exporte `api` = mockApi si VITE_USE_MOCK==='true', sinon realApi
      real.ts            # implémentation réelle (appels HTTP)
      mock/
        db.ts            # base en mémoire + seed (section 10)
        mockApi.ts       # même interface que real.ts, délai simulé 200–500 ms, persistance en IndexedDB
    stores/              # auth, notifications, sync (offline), ui (toasts, thème)
    offline/             # queue IndexedDB, détecteur de réseau, sync batch
    components/
      ui/                # Button, Input, Select, Card, Badge, Modal, Drawer, Toast, Tabs, Table, EmptyState, Skeleton, Avatar, ProgressRing, StatCard, DatePicker simple, SearchInput, ConfirmDialog
      layout/            # AppShell, Sidebar (desktop), BottomNav (mobile), Topbar, OfflineBanner, NotificationBell
      domain/            # DecisionBadge, DecisionTimeline, AttendanceRow, GradeRow, EnrollmentTable, YearStatusStepper, ClosureCheckList, BulletinCard
    utils/               # format dates (fr-FR), pourcentages, permissions (can(role, action))
  routes/
    login/
    (app)/               # groupe protégé par auth + rôle
      +layout.svelte     # AppShell
      dashboard/
      ...                # voir section 7
static/                  # icônes PWA (192, 512, maskable), favicon
NOTES.md  README.md  .env.example
```

Règles de code : composants petits et réutilisables, types stricts, aucun `any` injustifié, gestion systématique des **3 états** (chargement = skeleton, vide = EmptyState illustré avec action, erreur = message + bouton « Réessayer »).

**Garde de routes** : fonction `can(role, route)`. Un utilisateur qui tape une URL interdite est redirigé vers son tableau de bord avec un toast. Après login, rediriger selon le rôle.

---

## 4. Design system (à respecter, le rendu doit faire « produit fini »)

Ambiance : **sobre, chaleureuse, respectueuse, moderne**. Pas de look « admin template » générique.

### Tokens

```
--color-primary:   #1F3A5F   (bleu profond)    --color-primary-600: #2B4C7E   --color-primary-50: #EEF3FA
--color-accent:    #C9A227   (or doux)         --color-accent-50:  #FBF6E3
--color-bg:        #FAF8F4   (ivoire)          --color-surface: #FFFFFF       --color-border: #E7E2D8
--color-text:      #1B2430                     --color-muted:   #6B7280
--color-success:   #2E7D5B   --color-warning: #D98E04   --color-danger: #B83A3A   --color-info: #2F6FB5
```

- Typo : titres **Lora** (serif), corps **Inter** (Google Fonts, avec fallbacks système). Échelle : 12/14/16/20/24/32.
- Rayons 12–16 px, ombres douces, espacement généreux (grille 4/8 px), boutons hauts (≥ 44 px) pour usage au téléphone.
- **Mobile-first** : `BottomNav` sur < 1024 px, `Sidebar` repliable sur desktop. Tables → cartes empilées sur mobile.
- Badges de décision : **Admis** (vert), **Refusé** (rouge), **En attente** (gris), **Modifié par le curé** (or avec icône).
- Micro-interactions : transitions 150–200 ms, `prefers-reduced-motion` respecté, focus visible, contrastes AA.
- Mode sombre : bonus, sinon ignorer.
- Page login : split-screen (illustration/motif discret + logo croix stylisée en SVG à gauche, formulaire à droite) ; sur mobile, formulaire seul.
- Chaque rôle a un **bandeau d'en-tête de dashboard** avec salutation (« Bonjour, Abbé … »), année en cours et statut.

---

## 5. Authentification & sessions

- `POST /auth/login` (identifiant + mot de passe) → `{ token, user }`. Token Bearer Sanctum dans `Authorization: Bearer …`.
- `GET /auth/me` au chargement pour restaurer la session. 401 → déconnexion + redirection login.
- **Première connexion** : si `user.must_change_password` → écran obligatoire de changement de mot de passe (`POST /auth/change-password`).
- Déconnexion : `POST /auth/logout`, purge du store (mais **ne pas** purger la file hors-ligne non synchronisée).
- Mot de passe oublié : message « Contactez votre responsable » (réinitialisation faite par un responsable/admin).
- Afficher un résumé des comptes de démo sur la page login **uniquement si `VITE_USE_MOCK=true`**.

---

## 6. Contrat d'API à consommer (`/api/v1`)

Toutes les réponses JSON. Listes paginées : `{ data: T[], meta: { page, per_page, total } }`. Erreurs de validation : HTTP 422 `{ message, errors: { champ: [msg] } }` → afficher sous les champs. Dates ISO `YYYY-MM-DD`.

> Le back Laravel respectera ce contrat. Si un détail diffère, adapter **uniquement** `real.ts`/`types.ts`, jamais les écrans.

### Types principaux (`types.ts`)

```ts
type Role = 'catechumene'|'catechiste'|'responsable_local'|'cure'|'directeur'|'admin';
type Decision = 'admis'|'refuse';
type PresenceStatus = 'present'|'absent'|'absent_justifie';
type YearStatus = 'preparee'|'ouverte'|'en_deliberation'|'cloturee';
type SessionType = 'seance'|'messe';

interface User { id:number; nom:string; prenoms:string; identifiant:string; email?:string; role:Role;
  site_id?:number|null; class_id?:number|null; must_change_password?:boolean; avatar_url?:string|null }
interface Site { id:number; nom:string; est_paroisse:boolean }          // paroisse + 3 stations
interface Level { id:number; numero:1|2|3|4|5; libelle:string }
interface Year { id:number; libelle:string; date_debut:string; date_fin:string; statut:YearStatus }
interface LevelSettings { level_id:number; seuil_moyenne:number; seuil_presence:number;   // ex 10 et 75
  coef_seance:number; coef_messe:number; evaluations_coefs?:Record<number,number> }
interface Classe { id:number; year_id:number; level_id:number; site_id:number; nom:string; catechiste_id?:number|null; effectif:number }
interface Catechumene { id:number; nom:string; prenoms:string; date_naissance:string; lieu_naissance:string; sexe:'M'|'F';
  contact_tuteur:string; email?:string; est_baptise:boolean; date_bapteme?:string|null; paroisse_bapteme?:string|null; photo_url?:string|null; identifiant:string }
interface Enrollment { id:number; catechumene:Catechumene; class_id:number; year_id:number; level_id:number; site_id:number;
  statut:'previsionnelle'|'active'|'archivee'; seuil_moyenne:number; seuil_presence:number }
interface Session { id:number; class_id:number; date:string; type:SessionType; intitule?:string; presences_saisies:boolean }
interface Attendance { enrollment_id:number; statut:PresenceStatus; motif?:string|null }
interface Evaluation { id:number; year_id:number; intitule:string; date:string; level_ids:number[]; coefficient:number; notes_saisies?:number; notes_total?:number }
interface Grade { enrollment_id:number; note:number|null; absent:boolean }
interface ResultRow { enrollment_id:number; catechumene:Pick<Catechumene,'id'|'nom'|'prenoms'|'photo_url'>;
  level_id:number; site_id:number; class_id:number; moyenne:number|null; taux_presence:number;
  decision_auto:Decision; decision_comite:Decision|null; decision_cure:Decision|null; decision_finale:Decision;
  motif_comite?:string|null; motif_cure?:string|null; date_reunion?:string|null; valide:boolean }
interface AppNotification { id:number; titre:string; message:string; type:'evaluation'|'systeme'; date:string; lu:boolean; evaluation_id?:number }
interface ClosureIssue { code:'notes_manquantes'|'presences_manquantes'|'decision_manquante'|'classe_non_validee'; message:string; class_id?:number; evaluation_id?:number; session_id?:number; link:string }
```

### Endpoints

| Domaine | Méthode & route | Usage |
|---|---|---|
| Auth | `POST /auth/login` · `POST /auth/logout` · `GET /auth/me` · `POST /auth/change-password` | session |
| Référentiels | `GET /sites` · `GET /levels` · `GET /years` · `GET /years/{id}` · `POST /years` | |
| Année | `GET /years/{id}/settings` · `PUT /years/{id}/settings` (directeur) · `POST /years/{id}/launch` (curé) · `POST /years/{id}/open-deliberation` · `GET /years/{id}/closure-check` · `POST /years/{id}/close` (curé) | cycle de vie |
| Classes | `GET /classes?year_id&site_id&level_id` · `POST /classes` · `PUT /classes/{id}` | |
| Nominations | `POST /assignments {user_id, class_id}` · `PUT /sites/{id}/responsable {user_id}` · `GET /users?role&site_id` · `POST /users` · `PUT /users/{id}` · `POST /users/{id}/reset-password` | curé / admin |
| Inscription | `POST /catechumens` (crée compte + inscription ; retourne `{catechumene, enrollment, mot_de_passe_temporaire}`) · `GET /enrollments?year_id&class_id&site_id&level_id&q&page` · `GET /catechumens/{id}` · `GET /catechumens/{id}/history` · `POST /enrollments/{id}/transfer {class_id, motif}` | |
| Séances | `GET /sessions?class_id&type&from&to` · `POST /sessions {class_id,date,type,intitule}` | |
| Présences | `GET /sessions/{id}/attendances` · `PUT /sessions/{id}/attendances {items: Attendance[]}` · `GET /attendances?enrollment_id` · `GET /attendance-grid?class_id` | |
| Évaluations | `GET /evaluations?year_id&level_id` · `POST /evaluations` · `PUT /evaluations/{id}` · `DELETE /evaluations/{id}` (directeur) | |
| Notes | `GET /evaluations/{id}/grades?class_id` · `PUT /evaluations/{id}/grades {class_id, items: Grade[]}` · `GET /grades?enrollment_id` | |
| Notifications | `GET /notifications` · `POST /notifications/{id}/read` · `POST /push/subscribe` | |
| Résultats | `GET /results?year_id&level_id&site_id&class_id` → `ResultRow[]` | liste par niveau/station/paroisse |
| Délibération | `PUT /deliberations/{enrollment_id} {decision, motif?, date_reunion}` (directeur) · `PUT /enrollments/{id}/cure-decision {decision, motif}` (curé, motif obligatoire) · `POST /validations {scope:'classe'|'station'|'paroisse', id, year_id}` (curé) | |
| Dashboards | `GET /dashboards/cure` · `/dashboards/site/{id}` · `/dashboards/catechiste` · `/dashboards/directeur` · `/dashboards/catechumene` | stats par rôle |
| Documents | `GET /reports/bulletin/{enrollment_id}` (PDF) · `GET /reports/attestation/{catechumene_id}` (PDF) · `GET /exports/results.xlsx?...` | téléchargement via blob avec Bearer |
| Offline | `POST /sync {items:[{client_id, type:'attendance'|'grade', payload, created_at}]}` → `{ results:[{client_id, ok, error?}] }` | rejeu idempotent |
| Audit | `GET /audit-logs?…` (admin) | |

Les **formes exactes des dashboards** : définis-les dans `types.ts` (`CureDashboard`, `SiteDashboard`, `CatechisteDashboard`, `DirecteurDashboard`, `CatechumeneDashboard`) avec les indicateurs listés en section 7, et fais en sorte que `mockApi` les calcule depuis la base en mémoire.

---

## 7. Écrans à réaliser (par rôle)

### Commun
- **Login**, **Changement de mot de passe obligatoire**, **Profil** (infos, changer mot de passe, déconnexion), **404/403**.
- **Cloche de notifications** (liste, marquer comme lu) + **modal/bandeau à la connexion** pour les évaluations non lues (catéchistes, responsables locaux) avec « J'ai pris connaissance ».
- **OfflineBanner** + pastille « n saisies en attente de synchronisation ».

### Catéchiste
1. **Dashboard** : ma classe (niveau, site, effectif), prochaine évaluation, séances à saisir, alertes absentéisme (catéchumènes sous le seuil de présence), notifications.
2. **Ma classe** : liste des catéchumènes (photo/initiales, présence %, moyenne provisoire), recherche, fiche détaillée.
3. **Créer un catéchumène** (bouton principal bien visible, aussi dans un FAB mobile) → formulaire en 2 étapes : identité (nom, prénoms, date + lieu de naissance, sexe, photo facultative) ; contacts & baptême (contact parent/tuteur, e-mail du catéchumène ou du parent, baptisé ? date/paroisse facultatives) ; niveau/classe/site pré-remplis. Détection de doublon (nom + date de naissance) → avertissement. À la réussite : écran récapitulatif avec **identifiant + mot de passe temporaire** à imprimer/copier.
4. **Séances & messes** : liste + création (date, type séance/messe, intitulé). 
5. **Saisie des présences** (écran clé, ultra rapide) : une ligne par catéchumène avec 3 gros boutons Présent / Absent / Justifié (motif si justifié), bouton « Tous présents », compteur en direct, enregistrement **hors-ligne possible**. Correction au-delà de 7 jours → demande de motif.
6. **Saisie des notes** : choisir l'évaluation → tableau de saisie (champ numérique 0–20, case « absent à l'évaluation »), validation 0–20, indicateur « x/y notes saisies », enregistrement hors-ligne possible.
7. **Calendrier des évaluations** (vue liste + mois) en lecture.

### Responsable local
- Dashboard **station** : présence moyenne par classe, saisies manquantes par catéchiste (avec bouton « Relancer » qui appelle un endpoint `POST /reminders` ou, en mock, un toast), résultats provisoires.
- Vue **classes de la station** → détail classe (présences, notes, catéchumènes). **Lecture seule**.
- Vue **Résultats** (liste filtrée sur sa station).

### Directeur (comité)
1. **Dashboard** : état des notes par évaluation, calendrier à venir, état des délibérations (barre de progression par niveau).
2. **Paramètres de l'année** : créer l'année ; tableau par niveau (1–5) des **seuils (moyenne, présence)** et **coefficients (séance, messe)**, **pré-remplis avec l'année précédente** (indiquer « Repris de 2025-2026 » avec bouton Réinitialiser). Lecture seule après lancement (affiche « Figé le … »).
3. **Évaluations** : créer / modifier / annuler une date (intitulé, date, niveau(x), coefficient). Après création : toast « Les catéchistes concernés seront notifiés ». Colonne « Lu par x/y catéchistes ».
4. **Délibération** : **vue par défaut = liste des catéchumènes par niveau, par station, et pour toute la paroisse** (onglets/filtres Niveau × Station × Paroisse + recherche). Colonnes : catéchumène, moyenne, % présence, décision auto, décision comité, décision curé, **décision finale**. Action « Admettre / Refuser » par ligne avec **motif obligatoire si modification** + **date de réunion du comité**. Actions groupées : « Confirmer les décisions automatiques » pour la sélection. Bouton « Publier les décisions ».
5. **Utilisateurs** (si pas d'admin) : non requis ; renvoyer vers curé/admin.

### Curé
1. **Dashboard global** : cartes KPI (catéchumènes inscrits, présence moyenne, taux d'admission prévisionnel), **répartition par station** (barres), classes sans saisie, **avancement de la clôture** (stepper + %), alertes.
2. **Suivi des présences** : « qui est présent, quand » → filtres classe / site / période / catéchumène, grille calendrier (lignes = catéchumènes, colonnes = dates, cellules colorées P/A/J), export.
3. **Résultats & délibération** : même vue liste que le directeur (par niveau, station, paroisse, avec les décisions) + action **« Recaler »** (changer Admis ↔ Refusé dans les deux sens, **motif obligatoire**) ; **timeline des décisions** (auto → comité → curé → finale) dans un drawer.
4. **Validation** : valider par classe, par station, puis paroisse (boutons avec ConfirmDialog, état « Validé ✓ »).
5. **Nominations** : affecter un catéchiste à une classe (1 classe/année), désigner le responsable local de chaque station ; historique des nominations.
6. **Cycle de l'année** : `YearStatusStepper` (Préparée → Ouverte → En délibération → Clôturée) ; **Lancer l'année** (récap des seuils/coefs qui seront figés + confirmation) ; **Ouvrir la délibération** ; **Clôture** : page **ClosureCheckList** (anomalies cliquables, bouton « Clôturer » désactivé tant qu'il reste des anomalies) → après clôture, écran récapitulatif : nb promus, nb maintenus, nb archivés (niveau 5) + attestations générées.
7. **Catéchumènes** : recherche globale, fiche + historique multi-années.

### Catéchumène
- Dashboard personnel : niveau/classe/catéchiste, **anneau de progression** (présence %), moyenne provisoire, prochaine évaluation, mes décisions si publiées.
- **Mes présences** (liste + calendrier), **Mes notes** (par devoir, coef, moyenne), **Mes évaluations** (calendrier), **Mon historique** (par année : niveau, classe, résultat), **Mes documents** (bulletin PDF par année, attestation niveau 5).

### Admin
- **Utilisateurs** (CRUD, réinitialiser mot de passe, activer/désactiver), **Journal d'audit** (filtres utilisateur/action/date).

---

## 8. Hors-ligne & PWA (obligatoire pour la démo : montrer qu'on saisit sans réseau)

- **Manifest** : nom, nom court, `display: standalone`, `theme_color: #1F3A5F`, `background_color: #FAF8F4`, icônes 192/512 + maskable. Générer des icônes simples (croix stylisée sur fond bleu) en SVG→PNG ou fournir des PNG de substitution.
- **Service worker** : précache de l'app shell ; stratégie **StaleWhileRevalidate/NetworkFirst** pour les `GET` API utiles (classes, effectifs, évaluations, séances, notifications) avec fallback cache ; page offline de secours.
- **File d'attente** (`lib/offline/queue.ts`) pour **présences** et **notes** :
  - chaque saisie reçoit un `client_id` (`crypto.randomUUID()`) généré côté client ;
  - écriture **immédiate en local** (UI optimiste) + mise en file IndexedDB ;
  - détecteur réseau (`navigator.onLine` + événements + ping API) ; au retour du réseau → `POST /sync` en lot, rejeu **idempotent** ;
  - UI : badge « n en attente », bouton « Synchroniser maintenant », toast de réussite/échec, ligne en erreur reste en file avec message.
  - Conflits : la saisie la plus récente gagne (le serveur trace).
- **Notifications push** : bouton « Activer les notifications » dans le profil → `Notification.requestPermission()` + `POST /push/subscribe` (en mock : simuler la réception d'une notification locale quand le directeur crée une évaluation, pour la démo).
- **Installation** : bouton « Installer l'application » (événement `beforeinstallprompt`).

---

## 9. Mode démo (mock) — indispensable

`mockApi.ts` implémente **exactement** la même interface que `real.ts`. Il doit :
- avoir une base en mémoire (`db.ts`) **persistée dans IndexedDB** pour survivre au rechargement, avec bouton caché « Réinitialiser les données de démo » (page Profil) ;
- **calculer** moyenne pondérée, taux de présence, décision automatique, décisions combinées, promotions à la clôture, comme le back ;
- simuler latence (200–500 ms) et un taux d'erreur réseau configurable (désactivé par défaut) ;
- simuler `422` sur validations (note hors 0–20, motif manquant, doublon) ;
- renvoyer de faux PDF (bulletin/attestation) générés côté client (HTML → `window.print()` ou petit PDF via `Blob`) pour que les boutons de téléchargement fonctionnent.

### Données de démo (seed)

- Paroisse « **Paroisse Saint-Joseph** » + 3 stations : « **Station Sainte-Anne** », « **Station Saint-Pierre** », « **Station Notre-Dame** ».
- Année **2026-2027** `ouverte` (précédente 2025-2026 `cloturee` avec historique pour montrer les bulletins/historiques).
- 5 niveaux × 4 sites ⇒ ~ 12 classes remplies (pas besoin de toutes), **~ 90 catéchumènes** avec noms béninois réalistes (ex : Adjovi, Kossi, Sènami, Houénou, Dossou, Gbèhanzin, Akpovi…), pas de vrais noms de personnes.
- Séances et messes sur 4 mois, présences variées (quelques catéchumènes sous le seuil), 3 évaluations dont 2 notées, 1 à venir.
- Résultats variés pour que la vue délibération montre des *Admis*, des *Refusés*, des cas « modifiés par le comité » et « recalés par le curé ».
- **Comptes de démo** (afficher sur la page login en mode mock) :

| Rôle | Identifiant | Mot de passe |
|---|---|---|
| Curé | `cure` | `Demo1234` |
| Directeur | `directeur` | `Demo1234` |
| Catéchiste (Niveau 3, Paroisse) | `catechiste1` | `Demo1234` |
| Catéchiste (Station Sainte-Anne) | `catechiste2` | `Demo1234` |
| Responsable local (Station Sainte-Anne) | `responsable1` | `Demo1234` |
| Catéchumène | `kt001` | `Demo1234` |
| Admin | `admin` | `Demo1234` |

---

## 10. Basculer sur la vraie API (pour la démo)

- `real.ts` : tout passe par `client.ts` (Bearer, JSON, `Accept: application/json`). Convertir les erreurs 422 en erreurs de champ ; 401 → logout ; 403 → toast ; 5xx → message générique + Réessayer.
- Téléchargement PDF/Excel : `fetch` avec Bearer → `blob` → `URL.createObjectURL` → téléchargement.
- Fournir dans le `README.md` : (1) `npm i`, `npm run dev`, `npm run build`, `npm run preview` ; (2) comment passer de mock à réel (`VITE_USE_MOCK=false`, `VITE_API_URL=…`) ; (3) rappel côté Laravel : **CORS** autorisant l'origine du front (`http://localhost:5173` et `4173`), en-têtes `Authorization`, `Content-Type`, `Accept`, `X-Requested-With`.
- Ajouter une page cachée `/debug` (visible seulement hors production) : affiche mode (mock/réel), URL d'API, état réseau, file d'attente, version.

---

## 11. Qualité attendue

- **Responsive** vérifié à 360 px, 768 px, 1280 px.
- **Accessibilité** : labels, `aria-*`, navigation clavier, contrastes AA, boutons ≥ 44 px.
- **Performance** : lazy-load des routes, images optimisées, bundle initial < ~200 Ko gzip si possible.
- **Aucune** donnée sensible dans les logs ; le token n'apparaît jamais dans l'URL.
- Zéro erreur TypeScript, zéro warning Svelte bloquant, `npm run build` OK, `npm run preview` OK, **Lighthouse PWA** installable.
- Textes en français soigné (pas de « lorem ipsum »), messages d'erreur utiles, états vides illustrés.

---

## 12. Plan d'exécution (dans cet ordre, une phase = un commit)

1. **Scaffold** : SvelteKit + TS + Tailwind + PWA + structure de dossiers + design tokens + composants `ui/` de base + `AppShell` (Sidebar/BottomNav/Topbar) + page login + store auth + `api` (mock minimal : login).
2. **Mock complet** : `db.ts` (seed) + `mockApi.ts` avec calculs (moyenne, présence, décisions, clôture/promotion) + `types.ts` + `real.ts` (squelette complet).
3. **Catéchiste** : dashboard, ma classe, création catéchumène, séances, **saisie présences**, **saisie notes**, calendrier.
4. **Directeur** : paramètres de l'année, évaluations (création + notifications), délibération (vue liste par niveau/station/paroisse + actions).
5. **Curé** : dashboard global, suivi des présences (grille), résultats + recalage, validations, nominations, cycle de l'année + **clôture** (check-list + récap).
6. **Responsable local** et **Catéchumène** (dashboard, présences, notes, historique, documents).
7. **Admin** (utilisateurs, audit), profil, notifications (cloche + modal à la connexion + push simulé).
8. **Hors-ligne** : file d'attente, sync, badge, bannière, test avec « Offline » dans DevTools ; manifest, installation.
9. **Polish** : états vides/chargement/erreur partout, animations légères, responsive, accessibilité, `README.md`, `NOTES.md`, `.env.example`, page `/debug`.

### Scénario de démo que l'app doit permettre sans accroc (à tester à la fin)

1. Login **catéchiste** → bandeau « nouvelle évaluation » → saisie des présences d'une séance **en mode hors-ligne** → retour réseau → synchronisation visible.
2. Création d'un **catéchumène** → affichage identifiant + mot de passe temporaire.
3. Login **directeur** → création d'une évaluation (notification reçue côté catéchiste) → délibération : admettre/refuser avec motif.
4. Login **curé** → dashboard global → grille de présences → **recaler** un catéchumène (Refusé → Admis) → validations → **clôture** (anomalies puis succès) → récap promotions/archivages.
5. Login **catéchumène** → bulletin et historique.

**Définition de « terminé »** : les 5 étapes du scénario passent en `VITE_USE_MOCK=true`, le build est propre, et l'app est installable en PWA. Ne livre pas de fonctionnalité à moitié : mieux vaut un écran de moins qu'un écran cassé.
