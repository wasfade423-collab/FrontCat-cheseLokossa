<script lang="ts">
	import { Check } from '@lucide/svelte';
	import type { YearStatus } from '#lib/api/types';
	import { fr } from '#lib/i18n/fr';

	interface Props {
		status: YearStatus;
		class?: string;
	}

	let { status, class: className = '' }: Props = $props();

	const order: YearStatus[] = ['preparee', 'ouverte', 'en_deliberation', 'cloturee'];
	const currentIndex = $derived(order.indexOf(status));
</script>

<ol
	class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between {className}"
	aria-label="Statut de l’année"
>
	{#each order as step, i (step)}
		{@const done = i < currentIndex}
		{@const current = i === currentIndex}
		<li class="flex flex-1 items-center gap-3 sm:flex-col sm:items-center sm:text-center">
			<div class="flex w-full items-center gap-3 sm:flex-col sm:gap-2">
				<span
					class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 text-sm font-semibold
						{done
						? 'border-[var(--color-success)] bg-[var(--color-success)] text-white'
						: current
							? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
							: 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted)]'}"
					aria-current={current ? 'step' : undefined}
				>
					{#if done}
						<Check class="size-4" aria-hidden="true" />
					{:else}
						{i + 1}
					{/if}
				</span>
				<span
					class="text-sm font-medium
						{current
						? 'text-[var(--color-primary)]'
						: done
							? 'text-[var(--color-success)]'
							: 'text-[var(--color-muted)]'}"
				>
					{fr.yearStatus[step]}
				</span>
			</div>
		</li>
	{/each}
</ol>
