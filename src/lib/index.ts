/** Prefer `#lib/...` imports (SvelteKit alias). `#lib` remains for Node import-map compat. */

export { fr } from './i18n/fr';
export { formatDate, formatPercent, formatName, initials } from './utils/format';
export { can, canAction } from './utils/permissions';
export { homePathForRole, greetTitle } from './utils/dashboard';
