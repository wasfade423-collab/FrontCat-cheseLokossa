import { get, set, del } from 'idb-keyval';
import { api, configureClient, initApi, setMockToken, USE_MOCK, type User } from '#lib/api';

const TOKEN_KEY = 'catechese-auth-token';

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
			this.token = token;
			await initApi(token);
			if (USE_MOCK) setMockToken(token);
			if (token) {
				this.user = await api.me();
			}
		} catch {
			await this.clearSession(false);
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
		void purgeOffline;
	}

	async changePassword(current: string, next: string) {
		await api.changePassword(current, next);
		if (this.user) this.user = { ...this.user, must_change_password: false };
	}

	async updateProfile(data: { nom: string; prenoms: string }) {
		const user = await api.updateProfile(data);
		this.user = user;
		return user;
	}
}

export const auth = new AuthStore();
