<script lang="ts">
	let { label }: { label: string | null } = $props();
</script>
{#if label}
	<p
		class="rounded-xl bg-[var(--color-primary-50)] px-3 py-2 text-sm font-semibold text-[var(--color-primary)]"
		data-testid="pending-sync-badge"
	>
		{label}
	</p>
{/if}
