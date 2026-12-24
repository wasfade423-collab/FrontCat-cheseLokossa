<script lang="ts">
	import { syncStore } from '#lib/stores/sync.svelte';
	import { queueItemHref, removeFromQueue } from '#lib/offline/queue';
	import Button from '#lib/components/ui/Button.svelte';
</script>
{#if !syncStore.online || syncStore.pending > 0}
	<div
		class="border-b px-4 py-2 text-sm {!syncStore.online ? 'border-[var(--warning)]/30 bg-[var(--warning-soft)] text-[var(--text)]' : 'border-[var(--color-border)] bg-[var(--color-primary-50)] text-[var(--color-primary)]'}"
		data-testid="offline-banner"
	>
		<div class="flex flex-wrap items-center justify-between gap-2">
			<p class="min-w-0 leading-snug">
				{#if !syncStore.online && syncStore.retryable > 0}Hors ligne — {syncStore.retryable} saisie(s) — En attente de synchronisation.
				{:else if !syncStore.online}Hors ligne — les saisies sont enregistrées localement.
				{:else if syncStore.retryable > 0}{syncStore.retryable} saisie(s) — En attente de synchronisation.
				{:else}{syncStore.validationErrors.length} saisie(s) à corriger.{/if}
			</p>
			{#if syncStore.online && syncStore.retryable > 0}
				<Button variant="secondary" class="min-h-9 text-xs" onclick={() => syncStore.sync()} disabled={syncStore.syncing}>Synchroniser maintenant</Button>
			{/if}
		</div>
		{#if syncStore.validationErrors.length}
			<ul class="mt-2 space-y-2">
				{#each syncStore.validationErrors as item (item.client_id)}
					<li class="rounded-lg bg-[var(--danger-soft,var(--warning-soft))] px-3 py-2 text-[var(--color-text)]">
						<p class="font-semibold">À corriger (422)</p>
						<p>{item.error || 'Données invalides'}</p>
						<div class="mt-1 flex flex-wrap gap-2">
							<a class="underline" href={queueItemHref(item)}>Corriger la saisie</a>
							<button
								class="underline"
								onclick={async () => {
									await removeFromQueue(item.client_id);
									await syncStore.refresh();
								}}>Supprimer</button
							>
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
{/if}
