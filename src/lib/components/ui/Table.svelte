<script lang="ts">
	import type { Snippet } from 'svelte';
	let {
		children,
		class: className = ''
	}: {
		children?: Snippet;
		class?: string;
	} = $props();
</script>

<div class="overflow-x-auto {className}">
	<table class="min-w-full text-left text-sm">
		{#if children}
			{@render children()}
		{/if}
	</table>
</div>
