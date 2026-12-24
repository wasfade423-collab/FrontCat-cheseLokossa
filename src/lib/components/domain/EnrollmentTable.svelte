<script lang="ts">
	import type { Enrollment } from '#lib/api/types';
	import { fr } from '#lib/i18n/fr';
	import { formatName, formatPercent } from '#lib/utils/format';
	import Avatar from '#lib/components/ui/Avatar.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import Table from '#lib/components/ui/Table.svelte';

	interface Props {
		rows: Enrollment[];
		presence?: Record<number, number>;
		moyennes?: Record<number, number | null>;
		onopen?: (enrollment: Enrollment) => void;
		/** @deprecated use rows */
		enrollments?: Enrollment[];
		onselect?: (enrollment: Enrollment) => void;
	}

	let {
		rows,
		presence = {},
		moyennes = {},
		onopen,
		enrollments,
		onselect
	}: Props = $props();

	const list = $derived(rows?.length ? rows : (enrollments ?? []));

	function open(e: Enrollment) {
		(onopen ?? onselect)?.(e);
	}
</script>

{#if list.length === 0}
	<EmptyState title={fr.empty.catechumens} description={fr.empty.defaultMessage} />
{:else}
	<!-- Mobile -->
	<div class="space-y-2 md:hidden">
		{#each list as e (e.id)}
			<button
				type="button"
				class="card-surface flex w-full items-center gap-3 p-3 text-left"
				data-testid="class-row"
				onclick={() => open(e)}
			>
				<Avatar
					src={e.catechumene.photo_url}
					nom={e.catechumene.nom}
					prenoms={e.catechumene.prenoms}
				/>
				<div class="min-w-0 flex-1">
					<p class="truncate font-medium">
						{formatName(e.catechumene.prenoms, e.catechumene.nom)}
					</p>
					<p class="text-xs text-[var(--color-muted)]">
						Présence {formatPercent(presence[e.id] ?? 0)}
						{#if moyennes[e.id] != null}
							· Moy. {String(moyennes[e.id]).replace('.', ',')}
						{/if}
					</p>
				</div>
			</button>
		{/each}
	</div>

	<!-- Desktop -->
	<div class="card-surface hidden overflow-hidden md:block">
		<Table>
			<thead>
				<tr class="border-b border-[var(--color-border)] text-[var(--color-muted)]">
					<th class="px-4 py-3 font-medium">Catéchumène</th>
					<th class="px-4 py-3 font-medium">Identifiant</th>
					<th class="px-4 py-3 font-medium">Présence</th>
					<th class="px-4 py-3 font-medium">Moyenne</th>
				</tr>
			</thead>
			<tbody>
				{#each list as e (e.id)}
					<tr
						class="cursor-pointer border-b border-[var(--color-border)] last:border-0 hover:bg-[var(--color-primary-50)]/60"
						data-testid="class-row"
						onclick={() => open(e)}
					>
						<td class="px-4 py-3">
							<div class="flex items-center gap-2">
								<Avatar
									src={e.catechumene.photo_url}
									nom={e.catechumene.nom}
									prenoms={e.catechumene.prenoms}
									size="sm"
								/>
								<span class="font-medium"
									>{formatName(e.catechumene.prenoms, e.catechumene.nom)}</span
								>
							</div>
						</td>
						<td class="px-4 py-3 text-[var(--color-muted)]">{e.catechumene.identifiant}</td>
						<td class="px-4 py-3 tabular-nums">{formatPercent(presence[e.id] ?? 0)}</td>
						<td class="px-4 py-3 tabular-nums">
							{moyennes[e.id] == null ? '—' : String(moyennes[e.id]).replace('.', ',')}
						</td>
					</tr>
				{/each}
			</tbody>
		</Table>
	</div>
{/if}
