<script lang="ts">
	import { api, type AuditLog } from '#lib/api';
	import { formatDate } from '#lib/utils/format';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	let logs = $state<AuditLog[]>([]);
	$effect(() => {
		void api.getAuditLogs({ per_page: 200 }).then((l) => (logs = l.data));
	});
</script>

<div class="page space-y-6">
	<header>
		<h1>Journal d'audit</h1>
		<p class="mt-2 text-sm text-[var(--color-muted)]">Historique des actions sensibles effectuées dans l'application.</p>
	</header>
	{#if logs.length === 0}
		<EmptyState title="Aucune entrée" description="Le journal est vide pour le moment." />
	{:else}
		<div class="card-surface overflow-x-auto">
			<table class="min-w-full text-left text-sm">
				<thead>
					<tr>
						<th class="px-5 py-3">Date</th>
						<th class="px-4 py-3">Utilisateur</th>
						<th class="px-4 py-3">Action</th>
						<th class="px-5 py-3">Détails</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-[var(--color-border)]">
					{#each logs as l (l.id)}
						<tr class="hover:bg-[var(--color-primary-50)]/50">
							<td class="px-5 py-3 whitespace-nowrap text-[var(--color-muted)]">
								{formatDate(l.created_at, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
							</td>
							<td class="px-4 py-3 font-medium">{l.user_identifiant ?? `#${l.user_id}`}</td>
							<td class="px-4 py-3"><code class="rounded bg-[var(--color-primary-50)] px-2 py-0.5 text-xs text-[var(--color-primary)]">{l.action}</code></td>
							<td class="px-5 py-3">{l.details ?? '—'}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>
