<script lang="ts">
	import { api, type Enrollment, type Level, type ResultRow, type StatutPaiementFamille, type Year } from '#lib/api';
	import { openBlob } from '#lib/utils/format';
	import { auth } from '#lib/stores/auth.svelte';
	import BulletinCard from '#lib/components/domain/BulletinCard.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';

	let enrollment = $state<Enrollment | null>(null);
	let year = $state<Year | null>(null);
	let levels = $state<Level[]>([]);
	let attestationOk = $state(false);
	let loading = $state(true);
	let paiement = $state<StatutPaiementFamille | null>(null);

	async function load() {
		loading = true;
		try {
			const identifiant = auth.user?.identifiant;
			if (!identifiant) return;
			const [years, lvls] = await Promise.all([api.getYears(), api.getLevels()]);
			levels = lvls;
			year =
				years.find((y) => y.statut === 'ouverte' || y.statut === 'en_deliberation') ??
				years.find((y) => y.statut !== 'preparee') ??
				years.at(-1) ??
				null;
			const enrs = await api.getEnrollments({ q: identifiant, per_page: 100 });
			const mine = enrs.data.filter((e) => e.catechumene.identifiant === identifiant);
			enrollment = mine.find((e) => e.year_id === year?.id) ?? mine.at(-1) ?? null;
			if (auth.user?.role === 'catechumene') {
				paiement = await api.getStatutPaiement().catch(() => null);
			}
			if (!enrollment) return;
			if (enrollment.year_id !== year?.id) year = years.find((y) => y.id === enrollment?.year_id) ?? year;

			// Attestation : niveau 5 admis (décision finale) sur une année clôturée.
			const level5 = levels.find((l) => l.numero === 5)?.id;
			const history: ResultRow[] = await api.getCatechumeneHistory(enrollment.catechumene.id);
			const closed = new Set(years.filter((y) => y.statut === 'cloturee').map((y) => y.id));
			const allClasses = await api.getClasses({});
			attestationOk = history.some((h) => {
				const cls = allClasses.find((c) => c.id === h.class_id);
				return h.level_id === level5 && h.decision_finale === 'admis' && !!cls && closed.has(cls.year_id);
			});
		} finally {
			loading = false;
		}
	}

	const levelLabel = $derived(
		enrollment ? (levels.find((l) => l.id === enrollment?.level_id)?.libelle ?? 'Niveau ' + enrollment.level_id) : ''
	);

	$effect(() => {
		if (auth.user) void load();
	});
</script>

<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Mes documents</h1>
	{#if paiement}
		<div class="card-surface p-4">
			<p class="font-semibold">Paiement</p>
			<p class="text-sm">{paiement.paye ? 'Payé' : 'En attente de paiement'}</p>
			{#if paiement.paiement_id}
				<Button class="mt-3" variant="secondary" onclick={async () => openBlob(await api.downloadRecu(paiement!.paiement_id!))}>Télécharger le reçu</Button>
			{/if}
		</div>
	{/if}
	{#if loading}
		<Skeleton class="h-32" />
	{:else if !enrollment}
		<EmptyState title="Aucun document" description="Vos bulletins apparaîtront ici dès votre inscription." />
	{:else}
		{#if year?.statut !== 'cloturee'}
			<div class="card-surface p-4">
				<p class="font-semibold">{enrollment.catechumene.prenoms} {enrollment.catechumene.nom}</p>
				<p class="text-sm text-[var(--color-muted)]">Bulletin {year?.libelle ?? ''} · {levelLabel}</p>
				<p class="mt-2 text-sm text-[var(--color-warning)]">Disponible dès que le Curé clôture l'année</p>
				<Button class="mt-3" disabled data-testid="btn-bulletin">Télécharger le bulletin</Button>
			</div>
		{:else}
			<BulletinCard
				nom={enrollment.catechumene.nom}
				prenoms={enrollment.catechumene.prenoms}
				yearLabel={'Bulletin ' + (year?.libelle ?? '')}
				{levelLabel}
				ondownload={async () => {
					if (!enrollment) return;
					const blob = await api.downloadBulletin(enrollment.id);
					window.open(URL.createObjectURL(blob), '_blank');
				}}
			/>
		{/if}
		{#if attestationOk}
			<BulletinCard
				nom={enrollment.catechumene.nom}
				prenoms={enrollment.catechumene.prenoms}
				yearLabel="Attestation niveau 5"
				levelLabel="Parcours achevé"
				ondownload={async () => {
					if (!enrollment) return;
					const blob = await api.downloadAttestation(enrollment.catechumene.id);
					window.open(URL.createObjectURL(blob), '_blank');
				}}
			/>
		{/if}
	{/if}
</div>
