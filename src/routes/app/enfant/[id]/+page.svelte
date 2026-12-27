<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import {
		api,
		type GradeWithEvaluation,
		type ParentDashboardEnfant,
		type ParentEnfantPresences,
		type Classe,
		type ResultRow,
		type StatutPaiementFamille,
		type Year
	} from '#lib/api';
	import { openBlob } from '#lib/utils/format';
	import { ui } from '#lib/stores/ui.svelte';
	import Avatar from '#lib/components/ui/Avatar.svelte';
	import Badge from '#lib/components/ui/Badge.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import ProgressRing from '#lib/components/ui/ProgressRing.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';
	import Tabs from '#lib/components/ui/Tabs.svelte';
	import DecisionBadge from '#lib/components/domain/DecisionBadge.svelte';
	import { formatDate, formatPercent } from '#lib/utils/format';
	import { fr } from '#lib/i18n/fr';
	import { bulletinAvailable, latestClosedYear } from '#lib/utils/years';

	const id = $derived(Number(page.params.id));
	let enfant = $state<ParentDashboardEnfant | null>(null);
	let presences = $state<ParentEnfantPresences | null>(null);
	let notes = $state<GradeWithEvaluation[]>([]);
	let resultats = $state<ResultRow[]>([]);
	let paiement = $state<StatutPaiementFamille | null>(null);
	let years = $state<Year[]>([]);
	let classes = $state<Classe[]>([]);
	let tab = $state('presences');
	let loading = $state(true);
	let denied = $state(false);
	const bulletinLocked = $derived(!bulletinAvailable(years));
	const bulletinEnrollmentId = $derived.by(() => {
		const closed = latestClosedYear(years);
		if (!closed) return null;
		const row = resultats.find((r) => classes.find((c) => c.id === r.class_id)?.year_id === closed.id);
		return row?.enrollment_id ?? null;
	});

	async function load() {
		loading = true;
		denied = false;
		try {
			const enfants = await api.getParentEnfants();
			enfant = enfants.find((e) => e.catechumene.id === id) ?? null;
			if (!enfant) {
				denied = true;
				ui.toast('Accès non autorisé', 'warning');
				goto('/app/dashboard');
				return;
			}
			[presences, notes, resultats, paiement, years, classes] = await Promise.all([
				api.getParentEnfantPresences(id),
				api.getParentEnfantNotes(id),
				api.getParentEnfantResultats(id),
				api.getStatutPaiement(id),
				api.getYears(),
				api.getClasses({})
			]);
		} catch (e) {
			denied = true;
			ui.toast(e instanceof Error ? e.message : 'Accès non autorisé', 'warning');
			goto('/app/dashboard');
		} finally {
			loading = false;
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
	{:else if denied || !enfant}
		<Card>
			<p>Accès non autorisé</p>
			<a href="/app/dashboard"><Button class="mt-3">Retour au tableau de bord</Button></a>
		</Card>
	{:else}
		<Card>
			<div class="flex items-center gap-4">
				<Avatar prenoms={enfant.catechumene.prenoms} nom={enfant.catechumene.nom} size="lg" />
				<div>
					<h1 class="font-serif text-2xl text-[var(--color-primary)]">
						{enfant.catechumene.prenoms} {enfant.catechumene.nom}
					</h1>
					<p class="text-sm text-[var(--color-muted)]">{enfant.classe_nom} · {enfant.catechiste_nom}</p>
				</div>
			</div>
			<div class="mt-4 flex items-center gap-6">
				<ProgressRing value={enfant.taux_presence} />
				<p>Moyenne provisoire : <strong>{enfant.moyenne ?? '—'}</strong></p>
			</div>
		</Card>
		{#if paiement}
			<Card title="Paiement">
				<p>{paiement.paye ? 'Payé' : 'En attente de paiement'}</p>
				{#if paiement.date_paiement}<p class="text-sm text-[var(--color-muted)]">Date : {formatDate(paiement.date_paiement)}</p>{/if}
				{#if paiement.paiement_id}
					<Button class="mt-3" variant="secondary" onclick={async () => openBlob(await api.downloadRecu(paiement!.paiement_id!))}>Télécharger le reçu</Button>
				{/if}
			</Card>
		{/if}

		<Tabs
			bind:value={tab}
			tabs={[
				{ id: 'presences', label: 'Présences' },
				{ id: 'notes', label: 'Notes' },
				{ id: 'resultats', label: 'Résultats' },
				{ id: 'documents', label: 'Documents' },
				{ id: 'historique', label: 'Historique' }
			]}
		/>

		{#if tab === 'presences' && presences}
			<div class="space-y-4">
				<Card title="Séances et messes">
					{#each presences.seances as a (a.session_id)}
						<div class="mb-2 flex items-center justify-between rounded-xl border border-[var(--color-border)] p-3">
							<span>{a.intitule || a.type} · {formatDate(a.date)}</span>
							<Badge tone={a.statut === 'present' ? 'success' : a.statut === 'absent' ? 'danger' : 'warning'}
								>{fr.presence[a.statut]}</Badge
							>
						</div>
					{/each}
				</Card>
				<Card title="Mouvements">
					{#each presences.mouvements as m (m.mouvement.id)}
						<p class="mb-2 font-medium">{m.mouvement.nom} · {m.taux == null ? '—' : formatPercent(m.taux, 1)}</p>
						{#each m.items as it (it.repetition.id)}
							<p class="text-sm text-[var(--color-muted)]">
								{formatDate(it.repetition.date)} · {it.statut ? fr.presence[it.statut] : 'Non saisi'}
							</p>
						{/each}
					{:else}
						<p class="text-sm text-[var(--color-muted)]">Aucun mouvement.</p>
					{/each}
				</Card>
				<Card title="Événements">
					{#each presences.evenements as ev (ev.evenement.id)}
						<div class="mb-2 flex justify-between text-sm">
							<span>{ev.evenement.titre} · {formatDate(ev.evenement.debut)}</span>
							<span>{ev.statut ? fr.presence[ev.statut] : '—'}</span>
						</div>
					{/each}
				</Card>
			</div>
		{:else if tab === 'notes'}
			<div class="space-y-2">
				{#each notes as g (g.evaluation_id)}
					<div class="card-surface flex justify-between p-4">
						<span>{g.intitule}</span>
						<span>{g.absent ? 'Absent' : (g.note ?? '—')}</span>
					</div>
				{/each}
			</div>
		{:else if tab === 'resultats'}
			{#each resultats as r (r.enrollment_id)}
				<Card>
					<p>Taux global : {formatPercent(r.taux_presence, 1)}</p>
					<p class="text-sm text-[var(--color-muted)]">
						Catéchèse {formatPercent(r.taux_presence_catechese, 1)}
						{#if r.taux_mouvements != null}
							· Mouvement {formatPercent(r.taux_mouvements, 1)}
						{/if}
					</p>
					<div class="mt-2"><DecisionBadge decision={r.decision_finale} /></div>
					{#if r.motif_auto}<p class="mt-2 text-sm text-[var(--color-danger)]">{r.motif_auto}</p>{/if}
				</Card>
			{/each}
		{:else if tab === 'documents'}
			<Card>
				<p class="text-sm text-[var(--color-muted)]">Le bulletin est disponible après la clôture de l'année.</p>
				<Button
					class="mt-3"
					variant="secondary"
					disabled={bulletinLocked || !bulletinEnrollmentId}
					data-testid="btn-bulletin"
					onclick={async () => {
						if (bulletinLocked || !bulletinEnrollmentId) return;
						try {
							const blob = await api.downloadBulletin(bulletinEnrollmentId);
							window.open(URL.createObjectURL(blob), '_blank');
						} catch (e) {
							ui.toast(e instanceof Error ? e.message : 'Bulletin indisponible', 'error');
						}
					}}>Ouvrir le bulletin</Button
				>
			</Card>
		{:else}
			{#each resultats as r (r.enrollment_id)}
				<div class="card-surface p-4">
					<p>Niveau {r.level_id} · moyenne {r.moyenne ?? '—'}</p>
					<DecisionBadge decision={r.decision_finale} />
				</div>
			{/each}
		{/if}
	{/if}
</div>
