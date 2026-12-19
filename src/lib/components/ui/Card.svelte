<script lang="ts">
	import type { Snippet } from 'svelte';
	import { reveal } from '#lib/actions/reveal';
	let {
		class: className = '',
		children,
		title,
		subtitle
	}: {
		class?: string;
		children?: Snippet;
		title?: string;
		subtitle?: string;
	} = $props();
</script>

<section class="card-surface p-5 sm:p-6 {className}" use:reveal>
	{#if title}
		<header class="mb-5 flex items-start gap-3">
			<span class="mt-1.5 h-5 w-1 shrink-0 rounded-full bg-[var(--color-accent)]" aria-hidden="true"></span>
			<div>
				<h2 class="text-lg font-semibold text-[var(--color-primary)]">{title}</h2>
				{#if subtitle}
					<p class="mt-0.5 text-sm text-[var(--color-muted)]">{subtitle}</p>
				{/if}
			</div>
		</header>
	{/if}
	{#if children}
		{@render children()}
	{/if}
</section>
