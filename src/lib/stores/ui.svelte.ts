export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastItem {
	id: number;
	message: string;
	type: ToastType;
}

class UiStore {
	toasts = $state<ToastItem[]>([]);
	private seq = 0;

	toast(message: string, type: ToastType = 'info') {
		const id = ++this.seq;
		this.toasts = [...this.toasts, { id, message, type }];
		setTimeout(() => this.dismiss(id), 4200);
	}

	dismiss(id: number) {
		this.toasts = this.toasts.filter((t) => t.id !== id);
	}
}

export const ui = new UiStore();
