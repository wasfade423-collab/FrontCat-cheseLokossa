<script lang="ts">
	import { api, type Evaluation, type Year } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';
	import { formatDate } from '#lib/utils/format';
	import { canAction } from '#lib/utils/permissions';
	import { activeYear } from '#lib/utils/years';
	import { fr } from '#lib/i18n/fr';

	let evaluations = $state<Evaluation[]>([]);
	let year = $state<Year | null>(null);
	let intitule = $state('');
	let date = $state('');
	let coefficient = $state(2);
	let loading = $state(true);
	let saving = $state(false);
	let error = $state('');

	const canManage = $derived(canAction(auth.user?.role, 'gerer_evaluations'));
	const yearLocked = $derived(year?.statut === 'cloturee');

	async function load() {
		loading = true;
		error = '';
		try {
			const years = await api.getYears();
			year = activeYear(years) ?? null;
			evaluations = await api.getEvaluations({ year_id: year?.id });
		} catch (e) {
			error = e instanceof Error ? e.message : 'Erreur';
			evaluations = [];
		} finally {
			loading = false;
		}
	}

	async function create() {
		if (!canManage || !year || yearLocked) return;
		saving = true;
		try {
			await api.createEvaluation({
				year_id: year.id,
				intitule,
				date,
				level_ids: [1, 2, 3, 4, 5],
				coefficient: Number(coefficient)
			});
			ui.toast('Évaluation créée. Les catéchistes concernés ont été notifiés.', 'success');
			intitule = '';
			date = '';
			await load();
		} catch (e) {
			ui.toast(e instanceof Error ? e.message : 'Création impossible', 'error');
		} finally {
			saving = false;
		}
	}

	$effect(() => {
		void load();
	});
</script>

<div class="page space-y-4">
	<div>
		<h1 class="font-serif text-2xl text-[var(--color-primary)]">Évaluations</h1>
		{#if year}
			<p class="mt-1 text-sm text-[var(--color-muted)]">
				Année {year.libelle} · {fr.yearStatus[year.statut]}
			</p>
		{/if}
	</div>

	{#if canManage && year && !yearLocked}
		<Card title="Créer une évaluation" subtitle="Les catéchistes concernés recevront une notification pour saisir les notes.">
			<div class="grid gap-3 sm:grid-cols-3">
				<Input label="Intitulé" bind:value={intitule} />
				<Input label="Date" type="date" bind:value={date} />
				<Input label="Coefficient" type="number" bind:value={coefficient} />
			</div>
			<Button class="mt-4" onclick={create} loading={saving} disabled={!intitule.trim() || !date}>
				Créer
			</Button>
		</Card>
	{:else if canManage && yearLocked}
		<p class="rounded-xl bg-[var(--warning-soft)] px-3 py-2 text-sm text-[var(--color-warning)]">
			L’année est clôturée : les évaluations sont en lecture seule.
		</p>
	{/if}

	{#if loading}
		<Skeleton class="h-32" />
	{:else if error}
		<Card>
			<p class="text-[var(--color-danger)]">{error}</p>
			<Button class="mt-3" onclick={load}>Réessayer</Button>
		</Card>
	{:else if evaluations.length === 0}
		<EmptyState
			title="Aucune évaluation"
			description={canManage
				? 'Créez la première évaluation de l’année en cours. Les catéchistes pourront ensuite saisir les notes.'
				: 'Aucune évaluation n’a encore été créée par le Directeur ou le Curé pour l’année en cours.'}
		/>
	{:else}
		<div class="space-y-2">
			{#each evaluations as e (e.id)}
				<div class="card-surface p-4">
					<p class="font-semibold">{e.intitule}</p>
					<p class="text-sm text-[var(--color-muted)]">{formatDate(e.date)} · coef {e.coefficient}</p>
					{#if canManage}
						<p class="mt-1 text-xs text-[var(--color-muted)]">
							Lu par {e.lus_catechistes ?? 0}/{e.total_catechistes ?? 0} catéchistes · notes {e.notes_saisies}/{e.notes_total}
						</p>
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
	{/if}
</div>
