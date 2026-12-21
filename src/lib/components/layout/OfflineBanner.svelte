<script lang="ts">
	import { syncStore } from '#lib/stores/sync.svelte';
	import Button from '#lib/components/ui/Button.svelte';
</script>
{#if !syncStore.online || syncStore.pending > 0}
	<div class="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-sm {!syncStore.online ? 'border-[var(--warning)]/30 bg-[var(--warning-soft)] text-[var(--text)]' : 'border-[var(--color-border)] bg-[var(--color-primary-50)] text-[var(--color-primary)]'}">
		<p>
			{#if !syncStore.online}Hors ligne — les saisies sont enregistrées localement.
			{:else}{syncStore.pending} saisie(s) — En attente de synchronisation.{/if}
		</p>
		{#if syncStore.online && syncStore.pending > 0}
			<Button variant="secondary" class="min-h-9 text-xs" onclick={() => syncStore.sync()} disabled={syncStore.syncing}>Synchroniser maintenant</Button>
		{/if}
	</div>
{/if}
