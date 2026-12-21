<script lang="ts">
	import { X } from '@lucide/svelte';
	import type { Snippet } from 'svelte';
	import { portal } from '#lib/actions/portal';

	let {
		open = $bindable(false),
		title = '',
		children
	}: {
		open?: boolean;
		title?: string;
		children?: Snippet;
	} = $props();

	function onKey(e: KeyboardEvent) {
		if (e.key === 'Escape' && open) open = false;
	}
</script>

<svelte:window onkeydown={onKey} />

{#if open}
	<div
		use:portal
		class="fixed inset-0 z-[80] flex justify-end bg-[var(--overlay)]"
		role="dialog"
		aria-modal="true"
	>
		<button class="absolute inset-0" aria-label="Fermer" onclick={() => (open = false)}></button>
		<aside
			class="drawer-panel relative z-10 flex h-full w-full max-w-md flex-col border-l border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-xl"
		>
			<div class="mb-4 flex items-center justify-between">
				<h2 class="text-xl text-[var(--color-primary)]">{title}</h2>
				<button class="btn-base min-h-10 px-2" aria-label="Fermer" onclick={() => (open = false)}>
					<X size={18} />
				</button>
			</div>
			<div class="flex-1 overflow-auto">
				{#if children}
					{@render children()}
				{/if}
			</div>
		</aside>
	</div>
{/if}
