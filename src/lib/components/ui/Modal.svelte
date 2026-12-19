<script lang="ts">
	import type { Snippet } from 'svelte';
	import { X } from '@lucide/svelte';
	let { open = $bindable(false), title = '', children, onclose }: { open?: boolean; title?: string; children?: Snippet; onclose?: () => void } = $props();
	function close() { open = false; onclose?.(); }
</script>
{#if open}
<div class="fixed inset-0 z-50 flex items-end justify-center bg-[var(--overlay)] p-4 sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
	<button class="absolute inset-0 cursor-default" aria-label="Fermer" onclick={close}></button>
	<div class="modal-panel relative z-10 max-h-[90vh] w-full max-w-lg overflow-auto rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-xl">
		<div class="mb-4 flex items-start justify-between gap-3">
			<h2 class="text-xl text-[var(--color-primary)]">{title}</h2>
			<button class="btn-base min-h-10 px-2" aria-label="Fermer" onclick={close}><X size={18} /></button>
		</div>
		{@render children?.()}
	</div>
</div>
{/if}
