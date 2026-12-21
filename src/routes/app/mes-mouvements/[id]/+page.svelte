<script lang="ts">
	import { page } from '$app/state';
	import { api, type Mouvement, type MouvementMembreDetail, type Repetition } from '#lib/api';
	import { ui } from '#lib/stores/ui.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';
	import Tabs from '#lib/components/ui/Tabs.svelte';
	import { formatDate, formatPercent } from '#lib/utils/format';

	const id = $derived(Number(page.params.id));
	let mouvement = $state<Mouvement | null>(null);
	let membres = $state<MouvementMembreDetail[]>([]);
	let repetitions = $state<Repetition[]>([]);
	let tab = $state('repetitions');
	let loading = $state(true);
	let error = $state('');
	let date = $state('');
	let heure = $state('16:00');
	let lieu = $state('');
	let intitule = $state('');

	async function load() {
		loading = true;
		error = '';
		try {
			mouvement = await api.getMouvement(id);
			[membres, repetitions] = await Promise.all([api.getMouvementMembres(id), api.getRepetitions(id)]);
		} catch (e) {
			error = e instanceof Error ? e.message : 'Mouvement introuvable';
		} finally {
			loading = false;
		}
	}

	async function createRep() {
		try {
			const r = await api.createRepetition(id, { date, heure, lieu, intitule });
			ui.toast('Répétition créée', 'success');
			ui.toast('E-mail envoyé aux membres et à leurs parents', 'info');
			date = '';
			await load();
			location.href = `/app/mes-mouvements/${id}/repetitions/${r.id}`;
		} catch (e) {
			ui.toast(e instanceof Error ? e.message : 'Erreur', 'error');
		}
	}

	$effect(() => {
		void id;
		void load();
	});
</script>

<div class="page space-y-4">
	{#if loading}
		<Skeleton class="h-40" />
	{:else if error || !mouvement}
		<Card><p class="text-[var(--color-danger)]">{error || 'Mouvement introuvable'}</p></Card>
	{:else}
		<h1 class="font-serif text-2xl text-[var(--color-primary)]">{mouvement.nom}</h1>
		<Tabs
			bind:value={tab}
			tabs={[
				{ id: 'repetitions', label: 'Répétitions' },
				{ id: 'membres', label: 'Membres' }
			]}
		/>
		{#if tab === 'repetitions'}
			<Card title="Créer une répétition">
				<div class="grid gap-3 sm:grid-cols-2">
					<Input label="Date" type="date" bind:value={date} required />
					<Input label="Heure" type="time" bind:value={heure} />
					<Input label="Lieu" bind:value={lieu} />
					<Input label="Intitulé" bind:value={intitule} />
				</div>
				<Button class="mt-3" onclick={createRep}>Créer</Button>
			</Card>
			<div class="space-y-2">
				{#each repetitions as r (r.id)}
					<a href="/app/mes-mouvements/{id}/repetitions/{r.id}" class="card-surface flex items-center justify-between p-4">
						<div>
							<p class="font-medium">{r.intitule || 'Répétition'} · {formatDate(r.date)}</p>
							<p class="text-sm text-[var(--color-muted)]">{r.presences_saisies ? 'Présences saisies' : 'Saisir la présence'}</p>
						</div>
						<span class="text-sm font-semibold text-[var(--color-primary)]">Ouvrir</span>
					</a>
				{/each}
			</div>
		{:else}
			<div class="space-y-2">
				{#each membres as m (m.enrollment_id)}
					<div class="card-surface p-4">
						<p class="font-medium">{m.catechumene.prenoms} {m.catechumene.nom}</p>
						<p class="text-sm text-[var(--color-muted)]">
							Présence au mouvement : {m.taux_presence == null ? '—' : formatPercent(m.taux_presence, 1)}
						</p>
					</div>
				{/each}
			</div>
		{/if}
	{/if}
</div>
