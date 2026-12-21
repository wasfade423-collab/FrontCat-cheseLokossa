<script lang="ts">
	import { api, type LevelSettings, type Year } from '#lib/api';
	import { ui } from '#lib/stores/ui.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	let year = $state<Year | null>(null);
	let levels = $state<LevelSettings[]>([]);
	let poids = $state(10);
	let fromPrev = $state('');
	let locked = $state(false);
	let figeLe = $state<string | null>(null);
	async function load() {
		const years = await api.getYears();
		year = years.find((y) => y.statut !== 'cloturee') || years.at(-1)!;
		const s = await api.getYearSettings(year.id);
		levels = s.levels;
		poids = s.poids_mouvements ?? 10;
		fromPrev = s.repris_de || '';
		figeLe = s.fige_le ?? null;
		locked = year.statut !== 'preparee';
	}
	async function save() {
		if (!year) return;
		await api.updateYearSettings(year.id, levels, Number(poids));
		ui.toast('Paramètres enregistrés', 'success');
	}
	$effect(() => { void load(); });
</script>
<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Paramètres de l'année</h1>
	{#if fromPrev}<p class="text-sm text-[var(--color-muted)]">Repris de {fromPrev}</p>{/if}
	{#if locked && year}<p class="rounded-xl bg-[var(--color-accent-50)] px-3 py-2 text-sm">Figé le {figeLe ?? '—'}</p>{/if}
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
</div>
