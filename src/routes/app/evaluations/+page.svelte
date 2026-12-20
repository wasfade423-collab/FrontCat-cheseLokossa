<script lang="ts">
	import { api, type Evaluation } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import { formatDate } from '#lib/utils/format';
	import Badge from '#lib/components/ui/Badge.svelte';
	let evaluations = $state<Evaluation[]>([]);
	let intitule = $state(''); let date = $state(''); let coefficient = $state(2);
	async function load() { evaluations = await api.getEvaluations({ year_id: 2 }); }
	async function create() {
		if (auth.user?.role !== 'directeur') return;
		await api.createEvaluation({ year_id: 2, intitule, date, level_ids: [1,2,3,4,5], coefficient: Number(coefficient) });
		ui.toast('Les catéchistes concernés seront notifiés', 'success');
		intitule = ''; date = '';
		await load();
	}
	$effect(() => { void load(); });
</script>
<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Évaluations</h1>
	{#if auth.user?.role === 'directeur'}
		<Card title="Créer une évaluation">
			<div class="grid gap-3 sm:grid-cols-3">
				<Input label="Intitulé" bind:value={intitule} />
				<Input label="Date" type="date" bind:value={date} />
				<Input label="Coefficient" type="number" bind:value={coefficient} />
			</div>
			<Button class="mt-4" onclick={create}>Créer</Button>
		</Card>
	{/if}
	<div class="space-y-2">
		{#each evaluations as e}
			<div class="card-surface p-4">
				<p class="font-semibold">{e.intitule}</p>
				<p class="text-sm text-[var(--color-muted)]">{formatDate(e.date)} · coef {e.coefficient}</p>
				{#if auth.user?.role === 'directeur'}
					<p class="mt-1 text-xs text-[var(--color-muted)]">Lu par {e.lus_catechistes ?? 0}/{e.total_catechistes ?? 0} catéchistes · notes {e.notes_saisies}/{e.notes_total}</p>
				{/if}
				{#if auth.user?.role === 'catechiste' || auth.user?.role === 'responsable_local'}
					<Button
						class="mt-3"
						variant="secondary"
						onclick={async () => {
							await api.acknowledgeEvaluation(e.id);
							ui.toast('Prise de connaissance enregistrée', 'success');
							await load();
						}}>J'ai pris connaissance</Button
					>
				{/if}
			</div>
		{/each}
	</div>
</div>
