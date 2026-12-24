# Catéchèse Paroissiale — Front PWA

Application SvelteKit (SPA + PWA) pour la gestion de la catéchèse paroissiale. Fonctionne en **mode démo** (données simulées) ou branchée sur une API Laravel.

## Démarrage

```bash
npm i
npm run dev
```

Autres commandes :

```bash
npm run build
npm run preview
```

## Tests

Les tests unitaires Vitest restent dans `src/**/*.test.ts` (`npm test`). Les tests E2E Playwright vivent dans `tests/` et démarrent la version construite (`build` + `preview` sur le port 4173) avec `VITE_USE_MOCK=true`, indispensable pour la PWA et le hors-ligne.

En local, `npm run test:e2e` ouvre le navigateur, ralentit chaque action (500 ms) et enregistre une vidéo de chaque test. En CI (`CI` défini) ou avec `HEADLESS=1`, les tests restent headless.

```bash
npx playwright install chromium webkit
npm run test:e2e
npm run test:e2e -- --project=pc
npm run test:e2e:headless
npm run test:e2e:ui
npm run test:e2e:headed
npm run test:e2e:report
```

Node.js ≥ 20 recommandé.

## Variables d'environnement

Copier `.env.example` vers `.env` :

```
VITE_API_URL=http://localhost:8000/api/v1
VITE_USE_MOCK=true
VITE_APP_NAME=Catéchèse Paroissiale
```

- `VITE_USE_MOCK=true` → données simulées (démo client, sans back)
- `VITE_USE_MOCK=false` → appels HTTP vers `VITE_API_URL`

## Comptes de démo

Mot de passe commun : `Demo1234`

| Rôle | Identifiant |
|---|---|
| Curé | `cure` |
| Directeur | `directeur` |
| Catéchiste (N3 Paroisse) | `catechiste1` |
| Catéchiste (Sainte-Anne) | `catechiste2` |
| Responsable local | `responsable1` |
| Catéchumène | `kt001` |
| Admin | `admin` |
| Parent (2 enfants) | `parent1` |
| Parent | `parent2` |
| Responsable Chorale (Sainte-Anne) | `mouv1` |
| Responsable Lecteurs | `mouv2` |
| Secrétaire | `secretaire1` |

## Côté Laravel (API réelle)

Autoriser CORS pour `http://localhost:5173` et `http://localhost:4173`, avec les en-têtes `Authorization`, `Content-Type`, `Accept`, `X-Requested-With`.

## Stack

SvelteKit + TypeScript (SPA `adapter-static`) · Tailwind CSS · `@vite-pwa/sveltekit` · `idb-keyval` · `@lucide/svelte`
