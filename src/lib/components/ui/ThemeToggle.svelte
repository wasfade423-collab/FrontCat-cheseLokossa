<script lang="ts">
	import { Moon, Sun } from '@lucide/svelte';
	import { theme } from '#lib/stores/theme.svelte';

	let {
		class: className = '',
		compact = false
	}: {
		class?: string;
		compact?: boolean;
	} = $props();

	const dark = $derived(theme.theme === 'dark');
	const label = $derived(dark ? 'Passer au thème clair' : 'Passer au thème sombre');
</script>

<button
	type="button"
	class="theme-toggle {compact ? 'theme-toggle-compact' : ''} {className}"
	aria-label={label}
	title={label}
	onclick={() => theme.toggle()}
>
	<span class="theme-toggle-icon" aria-hidden="true">
		{#if dark}
			<Sun size={18} />
		{:else}
			<Moon size={18} />
		{/if}
	</span>
	{#if !compact}
		<span class="theme-toggle-text">{dark ? 'Clair' : 'Sombre'}</span>
	{/if}
</button>
