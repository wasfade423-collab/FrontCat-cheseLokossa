import { mockApi, setMockToken } from './mock/mockApi';
import { loadDb } from './mock/db';
import { realApi } from './real';
import type { Api } from './types';

/** Mock unless VITE_USE_MOCK is explicitly "false" (Laravel). Unset keeps the demo usable. */
export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false';

export const api: Api = USE_MOCK ? mockApi : realApi;

/** Initialise le mock (IndexedDB) ou no-op en mode réel. */
export async function initApi(token?: string | null): Promise<void> {
	if (USE_MOCK) {
		await loadDb();
		if (token !== undefined) setMockToken(token);
	}
}

export {
	ApiClientError,
	InvalidResponseError,
	setTokenGetter,
	setUnauthorizedHandler,
	configureClient,
	setRequestTimeoutMs,
	getRequestTimeoutMs
} from './client';
export { setMockToken, getMockToken } from './mock/mockApi';
export { loadDb, resetDb, getDb } from './mock/db';
export type * from './types';
export { isBlockingClosureIssue } from './types';
export { mockApi, realApi };
