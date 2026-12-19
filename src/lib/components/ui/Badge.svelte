<script lang="ts">
	import type { Snippet } from 'svelte';
	let {
		tone = 'neutral',
		children
	}: {
		tone?: 'success' | 'danger' | 'warning' | 'info' | 'neutral' | 'accent';
		children?: Snippet;
	} = $props();
	const map: Record<string, string> = {
		success: 'bg-[var(--success-soft)] text-[var(--color-success)]',
		danger: 'bg-[var(--danger-soft)] text-[var(--color-danger)]',
		warning: 'bg-[var(--warning-soft)] text-[var(--color-warning)]',
		info: 'bg-[var(--info-soft)] text-[var(--color-info)]',
		accent: 'bg-[var(--color-accent-50)] text-[var(--color-accent-600)]',
		neutral: 'bg-[var(--neutral-soft)] text-[var(--color-muted)]'
	};
	const cls = $derived(map[tone] || map.neutral);
</script>

<span class="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold {cls}">
	{#if children}
		{@render children()}
	{/if}
</span>
