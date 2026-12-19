<script lang="ts">
	import type { Component, Snippet } from 'svelte';
	import { reveal } from '#lib/actions/reveal';

	interface Props {
		label: string;
		value: string | number;
		hint?: string;
		icon?: Component;
		children?: Snippet;
	}

	let { label, value, hint = '', icon: Icon, children }: Props = $props();
</script>

<article class="card-surface relative overflow-hidden p-5" use:reveal>
	<span
		class="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[var(--color-primary)] via-[var(--color-primary-600)] to-[var(--color-accent)]"
		aria-hidden="true"
	></span>
	<div class="flex items-start justify-between gap-3">
		<div class="min-w-0">
			<p class="text-[11px] font-semibold tracking-[0.08em] text-[var(--color-muted)] uppercase">
				{label}
			</p>
			<p class="mt-2 font-serif text-3xl font-semibold text-[var(--color-primary)] tabular-nums">
				{value}
			</p>
			{#if hint}
				<p class="mt-1 text-xs text-[var(--color-muted)]">{hint}</p>
			{/if}
		</div>
		{#if Icon}
			<div
				class="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--color-primary-50)] to-[var(--color-accent-50)] text-[var(--color-primary)]"
				aria-hidden="true"
			>
				<Icon size={22} />
			</div>
		{/if}
	</div>
	{@render children?.()}
</article>
