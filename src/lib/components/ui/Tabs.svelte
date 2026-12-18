<script lang="ts">
	import type { Snippet } from 'svelte';

	export interface TabItem {
		id: string;
		label: string;
		disabled?: boolean;
	}

	interface Props {
		tabs: TabItem[];
		value?: string;
		children?: Snippet<[string]>;
		onchange?: (id: string) => void;
	}

	let { tabs, value = $bindable(''), children, onchange }: Props = $props();

	$effect(() => {
		if (!value && tabs.length) value = tabs.find((t) => !t.disabled)?.id ?? tabs[0].id;
	});

	function select(id: string) {
		value = id;
		onchange?.(id);
	}
</script>

<div class="w-full">
	<div
		role="tablist"
		aria-label="Onglets"
		class="flex gap-1 overflow-x-auto border-b border-[var(--color-border)]"
	>
		{#each tabs as tab (tab.id)}
			<button
				type="button"
				role="tab"
				id="tab-{tab.id}"
				aria-selected={value === tab.id}
				aria-controls="panel-{tab.id}"
				disabled={tab.disabled}
				class="relative min-h-11 shrink-0 px-3 text-sm font-medium transition-colors disabled:opacity-40
					{value === tab.id
					? 'text-[var(--color-primary)]'
					: 'text-[var(--color-muted)] hover:text-[var(--color-text)]'}"
				onclick={() => select(tab.id)}
			>
				{tab.label}
				{#if value === tab.id}
					<span
						class="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-[var(--color-primary)]"
					></span>
				{/if}
			</button>
		{/each}
	</div>
	{#if children}
		<div role="tabpanel" id="panel-{value}" aria-labelledby="tab-{value}" class="pt-4">
			{@render children(value)}
		</div>
	{/if}
</div>
