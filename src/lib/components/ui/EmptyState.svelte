<script lang="ts">
	import { Inbox } from '@lucide/svelte';
	import type { Component, Snippet } from 'svelte';

	interface Props {
		title?: string;
		description?: string;
		message?: string;
		icon?: Component;
		children?: Snippet;
	}

	let {
		title = 'Rien à afficher',
		description = '',
		message = '',
		icon: Icon = Inbox,
		children
	}: Props = $props();

	const text = $derived(description || message);
</script>

<div class="flex flex-col items-center justify-center gap-3 px-4 py-12 text-center">
	<div
		class="rounded-full bg-[var(--color-primary-50)] p-4 text-[var(--color-primary)]"
		aria-hidden="true"
	>
		<Icon size={28} />
	</div>
	<h3 class="font-serif text-lg text-[var(--color-primary)]">{title}</h3>
	{#if text}
		<p class="max-w-sm text-sm text-[var(--color-muted)] text-balance">{text}</p>
	{/if}
	{@render children?.()}
</div>
