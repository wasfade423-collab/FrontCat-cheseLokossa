<script lang="ts">
	import { Search } from '@lucide/svelte';
	let {
		value = $bindable(''),
		placeholder = 'Rechercher…',
		testid = 'search-input'
	}: { value?: string; placeholder?: string; testid?: string } = $props();
</script>
<label class="relative block">
	<span class="sr-only">Recherche</span>
	<Search class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-muted)]" size={18} />
	<input bind:value {placeholder} class="field pl-10" data-testid={testid} />
</label>
