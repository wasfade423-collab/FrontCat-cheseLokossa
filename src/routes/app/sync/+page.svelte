<script lang="ts">
	import { syncStore } from '#lib/stores/sync.svelte';
	import { listQueueForCurrentUser, subscribeQueue, type QueueItem } from '#lib/offline/queue';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';

	let queue = $state<QueueItem[]>([]);

	async function refresh() {
		queue = await listQueueForCurrentUser();
		await syncStore.refresh();
	}

	$effect(() => {
		void refresh();
		return subscribeQueue(() => {
			void refresh();
		});
	});
</script>

<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Synchronisation</h1>
	<Card>
		{#if syncStore.pending === 0 && syncStore.lastConfirmed}
			<p class="font-semibold text-[var(--color-success,var(--color-primary))]">Synchronisé</p>
			<p class="text-sm text-[var(--color-muted)]">Le serveur a confirmé la réception des saisies.</p>
		{:else if syncStore.pending > 0}
			<p class="font-semibold">En attente de synchronisation</p>
			<p class="text-sm text-[var(--color-muted)]">
				{syncStore.pending} saisie(s) conservée(s) localement jusqu'à confirmation du serveur.
			</p>
		{:else}
			<p class="text-sm text-[var(--color-muted)]">Aucune saisie en attente.</p>
		{/if}
		<div class="mt-3">
			<Button
				variant="secondary"
				disabled={syncStore.syncing || syncStore.pending === 0}
				onclick={async () => {
					await syncStore.sync();
					await refresh();
				}}>Synchroniser maintenant</Button
			>
		</div>
	</Card>
	{#if queue.length}
		<ul class="space-y-2">
			{#each queue as item (item.client_id)}
				<li class="rounded-xl border border-[var(--color-border)] p-3 text-sm">
					<p class="font-semibold">{item.type}</p>
					<p class="text-[var(--color-muted)]">En attente de synchronisation · {item.client_id}</p>
				</li>
			{/each}
		</ul>
	{/if}
</div>
