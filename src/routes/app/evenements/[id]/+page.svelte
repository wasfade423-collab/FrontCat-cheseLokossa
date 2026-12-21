<script lang="ts">
	import { page } from '$app/state';
	import { api, type Enrollment, type Evenement, type EvenementPresence, type Site } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import Badge from '#lib/components/ui/Badge.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';
	import { formatDate, downloadBlob } from '#lib/utils/format';
	import { canAction } from '#lib/utils/permissions';
	import { fr } from '#lib/i18n/fr';

	const id = $derived(Number(page.params.id));
	let ev = $state<Evenement | null>(null);
	let concernes = $state<Enrollment[]>([]);
	let presences = $state<EvenementPresence[]>([]);
	let sites = $state<Site[]>([]);
	let loading = $state(true);
	let error = $state('');
	let cancelOpen = $state(false);
	let motif = $state('');

	const canWrite = $derived(canAction(auth.user?.role, 'creer_evenement'));
	const canSaisir = $derived(
		ev?.suivi_presence &&
			!ev.annule &&
			(auth.user?.role === 'catechiste' || auth.user?.role === 'responsable_local' || auth.user?.role === 'cure')
	);

	async function load() {
		loading = true;
		error = '';
		try {
			ev = await api.getEvenement(id);
			[concernes, presences, sites] = await Promise.all([
				api.getEvenementConcernes(id),
				api.getEvenementPresences(id),
				api.getSites()
			]);
		} catch (e) {
			error = e instanceof Error ? e.message : 'Événement introuvable';
			ev = null;
		} finally {
			loading = false;
		}
	}

	function statutOf(enrollmentId: number) {
		return presences.find((p) => p.enrollment_id === enrollmentId)?.statut ?? null;
	}

	const stats = $derived({
		p: presences.filter((p) => p.statut === 'present').length,
		a: presences.filter((p) => p.statut === 'absent').length,
		j: presences.filter((p) => p.statut === 'absent_justifie').length
	});

	async function cancel() {
		if (!motif.trim()) {
			ui.toast('Le motif est obligatoire', 'error');
			return;
		}
		try {
			ev = await api.annulerEvenement(id, motif.trim());
			ui.toast('Événement annulé', 'success');
			cancelOpen = false;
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
	{:else if error || !ev}
		<Card>
			<p class="text-[var(--color-danger)]">{error || 'Événement introuvable'}</p>
			<a href="/app/evenements" class="mt-3 inline-block"><Button variant="secondary">Retour</Button></a>
		</Card>
	{:else}
		<div class="flex flex-wrap items-start justify-between gap-3">
			<div>
				<h1 class="font-serif text-2xl text-[var(--color-primary)]">{ev.titre}</h1>
				<p class="text-sm text-[var(--color-muted)]">{formatDate(ev.debut)}{#if ev.lieu}&nbsp;· {ev.lieu}{/if}</p>
			</div>
			<div class="flex flex-wrap gap-2">
				{#if ev.obligatoire}<Badge tone="danger">Obligatoire</Badge>{/if}
				{#if ev.annule}<Badge tone="warning">Annulé</Badge>{/if}
			</div>
		</div>
		{#if ev.description}<p class="text-sm">{ev.description}</p>{/if}
		{#if ev.est_retraite}
			<p class="rounded-xl bg-[var(--danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">
				Présence obligatoire : l'absence entraîne un refus automatique.
			</p>
		{/if}

		{#if ev.suivi_presence}
			<div class="grid gap-3 sm:grid-cols-3">
				<Card><p class="text-sm text-[var(--color-muted)]">Présents</p><p class="text-2xl font-semibold">{stats.p}</p></Card>
				<Card><p class="text-sm text-[var(--color-muted)]">Absents</p><p class="text-2xl font-semibold">{stats.a}</p></Card>
				<Card><p class="text-sm text-[var(--color-muted)]">Justifiés</p><p class="text-2xl font-semibold">{stats.j}</p></Card>
			</div>
		{/if}

		<div class="flex flex-wrap gap-2">
			{#if canSaisir}
				<a href="/app/evenements/{ev.id}/presences"><Button>Saisir la présence</Button></a>
			{/if}
			{#if ev.suivi_presence}
				<Button
					variant="secondary"
					onclick={async () => {
						const blob = await api.exportEvenementPresences(ev!.id);
						downloadBlob(blob, `evenement-${ev!.id}.csv`);
						ui.toast('Export téléchargé', 'success');
					}}>Export CSV</Button
				>
			{/if}
			{#if canWrite && !ev.annule}
				<Button variant="danger" onclick={() => (cancelOpen = true)}>Annuler l'événement</Button>
			{/if}
		</div>

		<Card title="Catéchumènes concernés" subtitle="{concernes.length} personne(s)">
			{#if concernes.length === 0}
				<EmptyState title="Aucun concerné" />
			{:else}
				<div class="space-y-2">
					{#each concernes as e (e.id)}
						{@const st = statutOf(e.id)}
						<div class="flex items-center justify-between rounded-xl border border-[var(--color-border)] p-3">
							<div>
								<p class="font-medium">{e.catechumene.prenoms} {e.catechumene.nom}</p>
								<p class="text-xs text-[var(--color-muted)]">
									{sites.find((s) => s.id === e.site_id)?.nom} · Niveau {e.level_id}
								</p>
							</div>
							{#if st}
								<Badge tone={st === 'present' ? 'success' : st === 'absent' ? 'danger' : 'warning'}
									>{fr.presence[st]}</Badge
								>
							{:else}
								<Badge>Non saisi</Badge>
							{/if}
						</div>
					{/each}
				</div>
			{/if}
		</Card>
	{/if}
</div>

<Modal bind:open={cancelOpen} title="Annuler l'événement">
	<div class="space-y-3">
		<Input label="Motif" bind:value={motif} required />
		<Button class="w-full" variant="danger" onclick={cancel}>Confirmer l'annulation</Button>
	</div>
</Modal>
