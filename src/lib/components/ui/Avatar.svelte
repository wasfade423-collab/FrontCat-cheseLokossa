<script lang="ts">
	import { initials } from '#lib/utils/format';
	let { prenoms = '', nom = '', src = null as string | null | undefined, size = 'md' }: { prenoms?: string; nom?: string; src?: string | null; size?: 'sm'|'md'|'lg' } = $props();
	const sizes = { sm: 'h-8 w-8 text-xs', md: 'h-10 w-10 text-sm', lg: 'h-14 w-14 text-base' };
</script>
{#if src}
	<img {src} alt="" class="rounded-full object-cover {sizes[size]}" />
{:else}
	<div class="flex items-center justify-center rounded-full bg-[var(--color-primary-50)] font-semibold text-[var(--color-primary)] {sizes[size]}">{initials(prenoms, nom)}</div>
{/if}
