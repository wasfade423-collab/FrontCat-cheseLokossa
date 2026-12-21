<script lang="ts">
	import { goto } from '$app/navigation';
	import { api, type EvenementPortee, type Level, type Site } from '#lib/api';
	import { ui } from '#lib/stores/ui.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import Input from '#lib/components/ui/Input.svelte';

	let step = $state(1);
	let kind = $state<'retraite' | 'autre'>('retraite');
	let titre = $state('Retraite');
	let description = $state('');
	let debut = $state('');
	let heure = $state('08:00');
	let fin = $state('');
	let lieu = $state('');
	let suivi = $state(true);
	let paroisse = $state(true);
	let siteIds = $state<number[]>([]);
	let levelIds = $state<number[]>([3, 5]);
	let sites = $state<Site[]>([]);
	let levels = $state<Level[]>([]);
	let preview = $state(0);
	let yearId = $state(2);
	let saving = $state(false);

	$effect(() => {
		if (kind === 'retraite') {
			if (!titre || titre === '') titre = 'Retraite';
			suivi = true;
		}
	});

	async function init() {
		const years = await api.getYears();
		yearId = (years.find((y) => y.statut !== 'cloturee') ?? years.at(-1))!.id;
		[sites, levels] = await Promise.all([api.getSites(), api.getLevels()]);
		await refreshPreview();
	}

	function portee(): EvenementPortee {
		return {
			paroisse,
			site_ids: paroisse ? [] : siteIds,
			level_ids: levelIds
		};
	}

	async function refreshPreview() {
		try {
			preview = (await api.previewEvenementPortee(yearId, portee())).count;
		} catch {
			preview = 0;
		}
	}

	function toggleSite(id: number) {
		siteIds = siteIds.includes(id) ? siteIds.filter((x) => x !== id) : [...siteIds, id];
		void refreshPreview();
	}
	function toggleLevel(id: number) {
		levelIds = levelIds.includes(id) ? levelIds.filter((x) => x !== id) : [...levelIds, id];
		void refreshPreview();
	}

	async function submit() {
		if (kind === 'autre' && !titre.trim()) {
			ui.toast('Le nom de l\'événement est obligatoire', 'error');
			return;
		}
		if (!debut) {
			ui.toast('La date est obligatoire', 'error');
			return;
		}
		saving = true;
		try {
			const ev = await api.createEvenement({
				est_retraite: kind === 'retraite',
				titre: kind === 'retraite' ? titre.trim() || 'Retraite' : titre.trim(),
				description: description || undefined,
				debut: `${debut}T${heure}:00`,
				fin: fin ? `${fin}T${heure}:00` : undefined,
				lieu: lieu || undefined,
				portee: portee(),
				suivi_presence: kind === 'retraite' ? true : suivi
			});
			ui.toast('Événement créé. Les personnes concernées ont été notifiées.', 'success');
			ui.toast('E-mail envoyé aux catéchumènes, catéchistes et parents concernés', 'info');
			goto(`/app/evenements/${ev.id}`);
		} catch (e) {
			ui.toast(e instanceof Error ? e.message : 'Erreur', 'error');
		} finally {
			saving = false;
		}
	}

	$effect(() => {
		void init();
	});
</script>

<div class="page max-w-2xl space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Créer un événement</h1>
	<p class="text-sm text-[var(--color-muted)]">Étape {step} / 3</p>

	{#if step === 1}
		<Card title="Type et informations">
			<div class="mb-4 grid gap-2 sm:grid-cols-2">
				<button
					class="rounded-xl border p-4 text-left {kind === 'retraite'
						? 'border-[var(--color-primary)] bg-[var(--color-primary-50)]'
						: 'border-[var(--color-border)]'}"
					onclick={() => {
						kind = 'retraite';
						titre = 'Retraite';
						levelIds = [3, 5];
						suivi = true;
					}}
				>
					<p class="font-semibold">Retraite</p>
					<p class="text-xs text-[var(--color-muted)]">Présence obligatoire pour l'admission</p>
				</button>
				<button
					class="rounded-xl border p-4 text-left {kind === 'autre'
						? 'border-[var(--color-primary)] bg-[var(--color-primary-50)]'
						: 'border-[var(--color-border)]'}"
					onclick={() => {
						kind = 'autre';
						titre = '';
						levelIds = [];
					}}
				>
					<p class="font-semibold">Autre événement</p>
					<p class="text-xs text-[var(--color-muted)]">Nom libre, présence optionnelle</p>
				</button>
			</div>
			<div class="space-y-3">
				<Input
					label={kind === 'retraite' ? 'Titre' : 'Nom de l\'événement'}
					bind:value={titre}
					required
				/>
				<Input label="Date de début" type="date" bind:value={debut} required />
				<Input label="Heure" type="time" bind:value={heure} />
				<Input label="Date de fin" type="date" bind:value={fin} />
				<Input label="Lieu" bind:value={lieu} />
				<Input label="Description" bind:value={description} />
				<label class="flex items-center gap-2 text-sm">
					<input type="checkbox" bind:checked={suivi} disabled={kind === 'retraite'} class="h-5 w-5" />
					Suivre la présence
				</label>
			</div>
		</Card>
	{:else if step === 2}
		<Card title="Portée">
			<label class="mb-3 flex items-center gap-2 text-sm">
				<input
					type="checkbox"
					bind:checked={paroisse}
					class="h-5 w-5"
					onchange={() => refreshPreview()}
				/>
				Toute la paroisse
			</label>
			{#if !paroisse}
				<p class="mb-2 text-sm font-medium">Stations</p>
				<div class="mb-4 flex flex-wrap gap-2">
					{#each sites as s}
						<button
							class="rounded-xl px-3 py-2 text-sm {siteIds.includes(s.id)
								? 'bg-[var(--color-primary)] text-white'
								: 'bg-[var(--color-primary-50)]'}"
							onclick={() => toggleSite(s.id)}>{s.nom}</button
						>
					{/each}
				</div>
			{/if}
			<p class="mb-2 text-sm font-medium">Niveaux</p>
			<div class="mb-4 flex flex-wrap gap-2">
				{#each levels as l}
					<button
						class="rounded-xl px-3 py-2 text-sm {levelIds.includes(l.id)
							? 'bg-[var(--color-primary)] text-white'
							: 'bg-[var(--color-primary-50)]'}"
						onclick={() => toggleLevel(l.id)}>{l.libelle}</button
					>
				{/each}
			</div>
			<p class="rounded-xl bg-[var(--color-accent-50)] px-3 py-2 text-sm">
				Aperçu : <strong>{preview}</strong> catéchumène{preview > 1 ? 's' : ''} concerné{preview > 1 ? 's' : ''}
			</p>
		</Card>
	{:else}
		<Card title="Récapitulatif">
			<ul class="space-y-2 text-sm">
				<li><strong>{kind === 'retraite' ? 'Retraite' : 'Événement'}</strong> — {titre}</li>
				<li>Début : {debut} {heure}</li>
				<li>Lieu : {lieu || '—'}</li>
				<li>Portée : {paroisse ? 'Toute la paroisse' : 'Stations sélectionnées'} · niveaux {levelIds.length ? levelIds.join(', ') : 'tous'}</li>
				<li>{preview} catéchumène(s) concerné(s)</li>
			</ul>
			<p class="mt-4 text-sm">Les catéchumènes, catéchistes et parents concernés seront notifiés.</p>
			{#if kind === 'retraite'}
				<p class="mt-2 rounded-xl bg-[var(--danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">
					Présence obligatoire pour l'admission.
				</p>
			{/if}
		</Card>
	{/if}

	<div class="flex justify-between">
		{#if step > 1}
			<Button variant="ghost" onclick={() => (step -= 1)}>Retour</Button>
		{:else}
			<a href="/app/evenements"><Button variant="ghost">Annuler</Button></a>
		{/if}
		{#if step < 3}
			<Button
				onclick={() => {
					if (step === 1 && kind === 'autre' && !titre.trim()) {
						ui.toast('Le nom de l\'événement est obligatoire', 'error');
						return;
					}
					if (step === 1 && !debut) {
						ui.toast('La date est obligatoire', 'error');
						return;
					}
					step += 1;
					if (step === 2) void refreshPreview();
				}}>Suivant</Button
			>
		{:else}
			<Button loading={saving} onclick={submit}>Créer et notifier</Button>
		{/if}
	</div>
</div>
