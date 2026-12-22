import { get, set, del } from 'idb-keyval';
import { api, configureClient, initApi, setMockToken, USE_MOCK, ApiClientError, type User } from '#lib/api';

const TOKEN_KEY = 'catechese-auth-token';
const USER_KEY = 'catechese-auth-user';

export function isUnauthorizedError(err: unknown): boolean {
	return err instanceof ApiClientError && err.status === 401;
}

function plainUser(user: User): User {
	return JSON.parse(JSON.stringify(user)) as User;
}

async function persistUser(user: User | null): Promise<void> {
	if (user) await set(USER_KEY, plainUser(user));
	else await del(USER_KEY);
}

async function refreshQueueForUser(): Promise<void> {
	const { bindQueueUser } = await import('#lib/offline/queue');
	bindQueueUser(() => auth.user?.id ?? null);
	const { syncStore } = await import('./sync.svelte');
	await syncStore.refresh();
}

class AuthStore {
	user = $state<User | null>(null);
	token = $state<string | null>(null);
	loading = $state(true);
	ready = $state(false);

	constructor() {
		configureClient({
			getToken: () => this.token,
			onUnauthorized: () => {
				void this.clearSession(false);
			}
		});
	}

	async restore() {
		this.loading = true;
		try {
			const token = (await get<string>(TOKEN_KEY)) || null;
			const cachedUser = (await get<User>(USER_KEY)) || null;
			this.token = token;
			await initApi(token);
			if (USE_MOCK) setMockToken(token);
			if (token) {
				try {
					this.user = await api.me();
					await persistUser(this.user);
					await refreshQueueForUser();
				} catch (err) {
					if (isUnauthorizedError(err)) {
						await this.clearSession(false);
					} else {
						this.user = cachedUser;
						await refreshQueueForUser();
					}
				}
			}
		} catch (err) {
			if (isUnauthorizedError(err)) {
				await this.clearSession(false);
			} else {
				const cachedUser = (await get<User>(USER_KEY)) || null;
				if (this.token && cachedUser) {
					this.user = cachedUser;
					await refreshQueueForUser();
				}
			}
		} finally {
			this.loading = false;
			this.ready = true;
		}
	}

	async login(identifiant: string, password: string) {
		const res = await api.login(identifiant, password);
		this.token = res.token;
		this.user = res.user;
		await set(TOKEN_KEY, res.token);
		await persistUser(res.user);
		void import('./sync.svelte').then(({ syncStore }) => {
			void import('#lib/offline/queue').then(({ bindQueueUser }) => {
				bindQueueUser(() => auth.user?.id ?? null);
			});
			void syncStore.resumeAfterLogin();
		});
		return res.user;
	}

	async logout() {
		try {
			await api.logout();
		} catch {
			/* ignore */
		}
		await this.clearSession(false);
	}

	async clearSession(purgeOffline: boolean) {
		this.user = null;
		this.token = null;
		await del(TOKEN_KEY);
		await persistUser(null);
		void purgeOffline;
	}

	async changePassword(current: string, next: string) {
		await api.changePassword(current, next);
		if (this.user) {
			this.user = { ...this.user, must_change_password: false };
			await persistUser(this.user);
		}
	}

	async updateProfile(data: { nom: string; prenoms: string }) {
		const user = await api.updateProfile(data);
		this.user = user;
		await persistUser(user);
		return user;
	}
}

export const auth = new AuthStore();
