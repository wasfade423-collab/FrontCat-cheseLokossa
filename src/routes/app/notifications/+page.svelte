<script lang="ts">
	import { api, type AppNotification, type ParentDashboardEnfant } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import { notifications } from '#lib/stores/notifications.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';
	import { formatDate } from '#lib/utils/format';

	let items = $state<AppNotification[]>([]);
	let enfants = $state<ParentDashboardEnfant[]>([]);
	let filtre = $state(0);
	let loading = $state(true);

	async function load() {
		loading = true;
		try {
			if (auth.user?.role === 'parent') {
				enfants = await api.getParentEnfants();
			}
			items = await api.getNotifications(filtre ? { catechumene_id: filtre } : undefined);
			await notifications.load();
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		void filtre;
		void load();
	});
</script>

<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Notifications</h1>
	{#if auth.user?.role === 'parent' && enfants.length > 1}
		<div class="flex flex-wrap gap-2">
			<button
				class="rounded-xl px-3 py-2 text-sm {filtre === 0 ? 'bg-[var(--color-primary)] text-white' : 'bg-[var(--color-primary-50)]'}"
				onclick={() => (filtre = 0)}>Tous</button
			>
			{#each enfants as e}
				<button
					class="rounded-xl px-3 py-2 text-sm {filtre === e.catechumene.id
						? 'bg-[var(--color-primary)] text-white'
						: 'bg-[var(--color-primary-50)]'}"
					onclick={() => (filtre = e.catechumene.id)}>{e.catechumene.prenoms}</button
				>
			{/each}
		</div>
	{/if}
	{#if loading}
		<Skeleton class="h-32" />
	{:else if items.length === 0}
		<EmptyState title="Aucune notification" />
	{:else}
		<div class="space-y-2">
			{#each items as n (n.id)}
				<button
					class="card-surface w-full p-4 text-left {!n.lu ? 'bg-[var(--color-accent-50)]' : ''}"
					onclick={async () => {
						await notifications.markRead(n.id);
						n.lu = true;
					}}
				>
					<p class="font-semibold">{n.titre}</p>
					<p class="text-sm text-[var(--color-muted)]">{n.message}</p>
					<p class="mt-1 text-xs text-[var(--color-muted)]">{formatDate(n.date)}</p>
				</button>
			{/each}
		</div>
	{/if}
</div>
