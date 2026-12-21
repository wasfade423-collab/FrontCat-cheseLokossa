<script lang="ts">
	import type { ResultRow } from '#lib/api/types';
	import DecisionBadge from './DecisionBadge.svelte';
	let { row }: { row: ResultRow } = $props();
	const steps = $derived([
		{ label: 'Automatique', value: row.decision_auto, motif: row.motif_auto ?? null },
		{ label: 'Comité', value: row.decision_comite, motif: row.motif_comite },
		{ label: 'Curé', value: row.decision_cure, motif: row.motif_cure },
		{ label: 'Finale', value: row.decision_finale, motif: null }
	]);
</script>
<div class="mb-4 rounded-xl bg-[var(--color-primary-50)] p-3 text-sm">
	<p>Moyenne : <strong>{row.moyenne ?? '—'}</strong></p>
	<p>Catéchèse : <strong>{row.taux_presence_catechese} %</strong></p>
	<p>
		Mouvements :
		<strong>{row.taux_mouvements == null ? '—' : `${row.taux_mouvements} %`}</strong>
		· poids {row.poids_mouvements} %
	</p>
	<p>Taux global : <strong>{row.taux_presence} %</strong></p>
	<p>
		Retraite :
		<strong
			>{row.retraite_ok == null ? 'non concerné' : row.retraite_ok ? 'présent' : 'absent / non saisi'}</strong
		>
	</p>
	{#if row.motif_auto}<p class="mt-1 text-[var(--color-danger)]">{row.motif_auto}</p>{/if}
</div>
<ol class="space-y-4">
	{#each steps as s, i}
		<li class="relative pl-6">
			<span class="absolute left-0 top-1.5 h-3 w-3 rounded-full {s.value ? 'bg-[var(--color-primary)]' : 'bg-[var(--color-border)]'}"></span>
			{#if i < steps.length - 1}<span class="absolute bottom-[-16px] left-[5px] top-4 w-px bg-[var(--color-border)]"></span>{/if}
			<p class="text-xs font-semibold uppercase text-[var(--color-muted)]">{s.label}</p>
			<div class="mt-1"><DecisionBadge decision={s.value} modifiedByCure={s.label==='Curé' && !!s.value} /></div>
			{#if s.motif}<p class="mt-1 text-sm text-[var(--color-muted)]">{s.motif}</p>{/if}
		</li>
	{/each}
</ol>
