<script lang="ts">
	import { CheckCircle2, Info, TriangleAlert, X, XCircle } from '@lucide/svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import type { ToastType } from '#lib/stores/ui.svelte';

	const icons: Record<ToastType, typeof Info> = {
		success: CheckCircle2,
		error: XCircle,
		warning: TriangleAlert,
		info: Info
	};

	const tone: Record<ToastType, string> = {
		success: 'border-[var(--color-success)] text-[var(--color-success)]',
		error: 'border-[var(--color-danger)] text-[var(--color-danger)]',
		warning: 'border-[var(--color-warning)] text-[var(--color-warning)]',
		info: 'border-[var(--color-info)] text-[var(--color-info)]'
	};
</script>

<div
	class="pointer-events-none fixed inset-x-0 z-[100] flex flex-col gap-2 p-3 bottom-[calc(8.25rem+env(safe-area-inset-bottom))] sm:bottom-6 sm:top-auto sm:right-4 sm:left-auto sm:w-[min(100%-2rem,22rem)] sm:items-end"
	aria-live="polite"
>
	{#each ui.toasts as t (t.id)}
		{@const Icon = icons[t.type]}
		<div
			class="pointer-events-auto flex w-full items-start gap-3 rounded-xl border-l-4 bg-[var(--color-surface)] px-3 py-3 shadow-lg {tone[t.type]}"
			role="status"
			data-testid="toast"
		>
			<Icon class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
			<p class="flex-1 text-sm text-[var(--color-text)]">{t.message}</p>
			<button
				type="button"
				class="inline-flex size-8 items-center justify-center rounded-lg text-[var(--color-muted)] hover:bg-[var(--color-bg)]"
				aria-label="Fermer"
				onclick={() => ui.dismiss(t.id)}
			>
				<X size={14} />
			</button>
		</div>
	{/each}
</div>
