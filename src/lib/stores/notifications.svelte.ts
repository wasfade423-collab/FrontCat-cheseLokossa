import { api, type AppNotification } from '#lib/api';

class NotificationsStore {
	items = $state<AppNotification[]>([]);
	loaded = $state(false);

	get unread() {
		return this.items.filter((n) => !n.lu);
	}

	async load() {
		try {
			this.items = await api.getNotifications();
			this.loaded = true;
		} catch {
			this.items = [];
		}
	}

	async markRead(id: number) {
		await api.markNotificationRead(id);
		this.items = this.items.map((n) => (n.id === id ? { ...n, lu: true } : n));
	}

	async markAllEvalRead() {
		for (const n of this.unread.filter((x) => x.type === 'evaluation')) {
			await this.markRead(n.id);
			if (n.evaluation_id) {
				try {
					await api.acknowledgeEvaluation(n.evaluation_id);
				} catch {
					/* déjà pris en compte ou non concerné */
				}
			}
		}
	}
}

export const notifications = new NotificationsStore();
