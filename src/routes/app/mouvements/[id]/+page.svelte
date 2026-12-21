<script lang="ts">
	import { page } from '$app/state';
	import {
		api,
		type Enrollment,
		type Mouvement,
		type MouvementMembreDetail,
		type Repetition
	} from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import SearchInput from '#lib/components/ui/SearchInput.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';
	import Tabs from '#lib/components/ui/Tabs.svelte';
	import { formatDate, formatPercent } from '#lib/utils/format';

	const id = $derived(Number(page.params.id));
	let mouvement = $state<Mouvement | null>(null);
	let membres = $state<MouvementMembreDetail[]>([]);
	let repetitions = $state<Repetition[]>([]);
	let tab = $state('membres');
	let loading = $state(true);
	let error = $state('');
	let q = $state('');
	let candidats = $state<Enrollment[]>([]);
	let nom = $state('');
	let description = $state('');

	const canEdit = $derived(auth.user?.role === 'responsable_local' || auth.user?.role === 'admin');

	async function load() {
		loading = true;
		error = '';
		try {
			mouvement = await api.getMouvement(id);
			[membres, repetitions] = await Promise.all([
				api.getMouvementMembres(id),
				api.getRepetitions(id)
			]);
			nom = mouvement.nom;
			description = mouvement.description ?? '';
			if (mouvement) {
				const res = await api.getEnrollments({
					site_id: mouvement.site_id,
					year_id: 2,
					q: q || undefined,
					per_page: 50
				});
				candidats = res.data.filter((e) => !membres.some((m) => m.enrollment_id === e.id));
			}
		} catch (e) {
			error = e instanceof Error ? e.message : 'Mouvement introuvable';
			mouvement = null;
		} finally {
			loading = false;
		}
	}

	async function add(enrollmentId: number) {
		try {
			membres = await api.addMouvementMembres(id, [enrollmentId]);
			ui.toast('Membre ajouté', 'success');
			await load();
		} catch (e) {
			ui.toast(e instanceof Error ? e.message : 'Erreur', 'error');
		}
	}

	async function remove(enrollmentId: number) {
		try {
			await api.removeMouvementMembre(id, enrollmentId);
			ui.toast('Membre retiré', 'success');
			await load();
		} catch (e) {
			ui.toast(e instanceof Error ? e.message : 'Erreur', 'error');
		}
	}

	const tauxMoyen = $derived.by(() => {
		const vals = membres.map((m) => m.taux_presence).filter((x): x is number => x != null);
		if (!vals.length) return null;
		return Math.round((vals.reduce((s, x) => s + x, 0) / vals.length) * 10) / 10;
	});

	$effect(() => {
		void id;
		void q;
		void load();
	});
</script>

<div class="page space-y-4">
	{#if loading}
		<Skeleton class="h-40" />
	{:else if error || !mouvement}
		<Card>
			<p class="text-[var(--color-danger)]">{error || 'Mouvement introuvable'}</p>
			<a href="/app/mouvements"><Button class="mt-3" variant="secondary">Retour</Button></a>
		</Card>
	{:else}
		<h1 class="font-serif text-2xl text-[var(--color-primary)]">{mouvement.nom}</h1>
		<p class="text-sm text-[var(--color-muted)]">{mouvement.effectif} membres · taux moyen {tauxMoyen == null ? '—' : formatPercent(tauxMoyen, 1)}</p>
		<Tabs
			bind:value={tab}
			tabs={[
				{ id: 'membres', label: 'Membres' },
				{ id: 'repetitions', label: 'Répétitions' },
				{ id: 'infos', label: 'Infos' }
			]}
		/>
		{#if tab === 'membres'}
			{#if canEdit}
				<SearchInput bind:value={q} placeholder="Rechercher un catéchumène de la station" />
				<div class="space-y-2">
					{#each candidats.slice(0, 8) as e (e.id)}
						<div class="flex items-center justify-between rounded-xl border border-[var(--color-border)] p-3">
							<span>{e.catechumene.prenoms} {e.catechumene.nom}</span>
							<Button variant="secondary" onclick={() => add(e.id)}>Ajouter</Button>
						</div>
					{/each}
				</div>
			{/if}
			<div class="space-y-2">
				{#each membres as m (m.enrollment_id)}
					<div class="card-surface flex items-center justify-between p-4">
						<div>
							<p class="font-medium">{m.catechumene.prenoms} {m.catechumene.nom}</p>
							<p class="text-xs text-[var(--color-muted)]">
								Adhésion {formatDate(m.date_adhesion)} · {m.taux_presence == null ? '—' : formatPercent(m.taux_presence, 1)}
							</p>
						</div>
						{#if canEdit}
							<Button variant="ghost" onclick={() => remove(m.enrollment_id)}>Retirer</Button>
						{/if}
					</div>
				{/each}
			</div>
		{:else if tab === 'repetitions'}
			<div class="space-y-2">
				{#each repetitions as r (r.id)}
					<div class="card-surface p-4">
						<p class="font-medium">{r.intitule || 'Répétition'} · {formatDate(r.date)}</p>
						<p class="text-sm text-[var(--color-muted)]">{r.presences_saisies ? 'Présences saisies' : 'À saisir'}</p>
					</div>
				{:else}
					<p class="text-sm text-[var(--color-muted)]">Aucune répétition.</p>
				{/each}
			</div>
		{:else}
			<Card>
				<div class="space-y-3">
					<Input label="Nom" bind:value={nom} disabled={!canEdit} />
					<Input label="Description" bind:value={description} disabled={!canEdit} />
					{#if canEdit}
						<Button
							onclick={async () => {
								await api.updateMouvement(id, { nom, description });
								ui.toast('Mouvement mis à jour', 'success');
							}}>Enregistrer</Button
						>
						<Button
							variant="danger"
							onclick={async () => {
								await api.updateMouvement(id, { actif: false });
								ui.toast('Mouvement désactivé', 'success');
								await load();
							}}>Désactiver</Button
						>
					{/if}
				</div>
			</Card>
		{/if}
	{/if}
</div>
