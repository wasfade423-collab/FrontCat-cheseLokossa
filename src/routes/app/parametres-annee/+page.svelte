<script lang="ts">
	import { api, type LevelSettings, type Tarifs, type Year } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import { formatFcfa } from '#lib/utils/format';

	let year = $state<Year | null>(null);
	let levels = $state<LevelSettings[]>([]);
	let poids = $state(10);
	let fromPrev = $state('');
	let locked = $state(false);
	let figeLe = $state<string | null>(null);
	let tarifs = $state<Tarifs | null>(null);
	let fraisInscription = $state(5000);
	let fraisCarte = $state(1000);
	let reprisDe = $state('');
	const isCure = $derived(auth.user?.role === 'cure');
	const isDirecteur = $derived(auth.user?.role === 'directeur');

	async function load() {
		const years = await api.getYears();
		year = years.find((y) => y.statut !== 'cloturee') || years.at(-1)!;
		const s = await api.getYearSettings(year.id);
		levels = s.levels;
		poids = s.poids_mouvements ?? 10;
		fromPrev = s.repris_de || '';
		figeLe = s.fige_le ?? null;
		locked = year.statut !== 'preparee';
		if (isCure) {
			tarifs = await api.getTarifs(year.id);
			fraisInscription = tarifs.frais_inscription;
			fraisCarte = tarifs.frais_carte;
			reprisDe = tarifs.repris_de_libelle || '';
		}
	}
	async function save() {
		if (!year) return;
		await api.updateYearSettings(year.id, levels, Number(poids));
		ui.toast('Paramètres enregistrés', 'success');
	}
	async function saveTarifs() {
		if (!year) return;
		tarifs = await api.updateTarifs(year.id, {
			frais_inscription: Number(fraisInscription),
			frais_carte: Number(fraisCarte)
		});
		ui.toast('Tarifs enregistrés. Les paiements déjà enregistrés ne changent pas.', 'success');
	}
	async function resetTarifs() {
		if (!year || !tarifs?.repris_de_year_id) return;
		const prev = await api.getTarifs(tarifs.repris_de_year_id);
		fraisInscription = prev.frais_inscription;
		fraisCarte = prev.frais_carte;
	}
	$effect(() => {
		if (auth.user) void load();
	});
</script>
<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Paramètres de l'année</h1>
	{#if fromPrev}<p class="text-sm text-[var(--color-muted)]">Repris de {fromPrev}</p>{/if}
	{#if locked && year}<p class="rounded-xl bg-[var(--color-accent-50)] px-3 py-2 text-sm">Figé le {figeLe ?? '—'}</p>{/if}

	{#if isCure}
		<Card title="Tarifs" subtitle={reprisDe ? `Repris de ${reprisDe}` : 'Montants en FCFA, identiques pour tous les niveaux'}>
			<div class="grid gap-3 sm:grid-cols-2">
				<Input label="Frais d'inscription" type="number" bind:value={fraisInscription} />
				<Input label="Frais de carte" type="number" bind:value={fraisCarte} />
			</div>
			<p class="mt-2 text-sm text-[var(--color-muted)]">
				Actuellement {formatFcfa(Number(fraisInscription))} + {formatFcfa(Number(fraisCarte))}. Les paiements déjà enregistrés ne changent pas.
			</p>
			<div class="mt-3 flex flex-wrap gap-2">
				<Button onclick={saveTarifs}>Enregistrer les tarifs</Button>
				{#if tarifs?.repris_de_year_id}
					<Button variant="secondary" onclick={resetTarifs}>Réinitialiser</Button>
				{/if}
			</div>
		</Card>
	{/if}

	{#if isDirecteur}
		<Card title="Présence aux mouvements">
			<Input
				label="Poids de la présence aux mouvements (%)"
				type="number"
				min="0"
				max="100"
				bind:value={poids}
				disabled={locked}
				hint="Proposé à 10 % ou repris de l'année précédente. Figé au lancement."
			/>
		</Card>
		<div class="space-y-3">
			{#each levels as l, i}
				<Card title={'Niveau ' + l.level_id}>
					<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
						<Input label="Seuil moyenne" type="number" bind:value={levels[i].seuil_moyenne} disabled={locked} />
						<Input label="Seuil présence %" type="number" bind:value={levels[i].seuil_presence} disabled={locked} />
						<Input label="Coef séance" type="number" bind:value={levels[i].coef_seance} disabled={locked} />
						<Input label="Coef messe" type="number" bind:value={levels[i].coef_messe} disabled={locked} />
					</div>
				</Card>
			{/each}
		</div>
		{#if !locked}<Button onclick={save}>Enregistrer</Button>{/if}
	{/if}
</div>
