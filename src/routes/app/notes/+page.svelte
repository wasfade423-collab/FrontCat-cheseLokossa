<script lang="ts">
	import { page } from '$app/state';
	import { api, type Enrollment, type Evaluation, type Grade } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import { syncStore } from '#lib/stores/sync.svelte';
	import { persistThenSync } from '#lib/offline/save';
	import { listQueue } from '#lib/offline/queue';
	import { mergePendingGrades, pendingBadge } from '#lib/offline/pending';
	import PendingSyncBadge from '#lib/components/domain/PendingSyncBadge.svelte';
	import Select from '#lib/components/ui/Select.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import GradeRow from '#lib/components/domain/GradeRow.svelte';

	let evaluations = $state<Evaluation[]>([]);
	let evaluationId = $state(0);
	let enrollments = $state<Enrollment[]>([]);
	let notes = $state<Record<number, number | null>>({});
	let absents = $state<Record<number, boolean>>({});
	let locked = $state(false);
	let lockReason = $state('');
	let ready = $state(false);
	let pendingLabel = $state<string | null>(null);

	async function load() {
		try {
			const years = await api.getYears();
			const year = years.find((y) => y.statut === 'ouverte' || y.statut === 'en_deliberation' || y.statut === 'preparee') ?? years.at(-1);
			evaluations = await api.getEvaluations({ year_id: year?.id });
		} catch {
			evaluations = [];
		}
		const qid = Number(page.url.searchParams.get('evaluation_id') || 0);
		evaluationId =
			qid ||
			evaluations.find((e) => e.date <= new Date().toISOString().slice(0, 10))?.id ||
			evaluations[0]?.id ||
			0;
	}

	async function loadClass() {
		ready = false;
		evaluationId = Number(evaluationId) || 0;
		if (!auth.user?.class_id || !evaluationId) {
			enrollments = [];
			notes = {};
			absents = {};
			ready = true;
			return;
		}
		let grades: Grade[] = [];
		try {
			const [res, existing, lock] = await Promise.all([
				api.getEnrollments({ class_id: auth.user.class_id }),
				api.getEvaluationGrades(evaluationId, auth.user.class_id),
				api.getClassLock(auth.user.class_id)
			]);
			enrollments = res.data;
			grades = existing;
			locked = lock.locked;
			lockReason = lock.reason ?? '';
		} catch {
			/* hors-ligne : fusion des saisies locales */
		}
		const merged = mergePendingGrades(
			grades,
			await listQueue(),
			auth.user?.id ?? null,
			evaluationId,
			auth.user.class_id!
		);
		pendingLabel = merged.pending ? pendingBadge(merged.pending) : null;
		const nextNotes: Record<number, number | null> = {};
		const nextAbsents: Record<number, boolean> = {};
		for (const e of enrollments) {
			const g = merged.items.find((x) => x.enrollment_id === e.id);
			nextNotes[e.id] = g?.note ?? null;
			nextAbsents[e.id] = g?.absent ?? false;
		}
		notes = nextNotes;
		absents = nextAbsents;
		ready = true;
	}

	async function save() {
		if (locked) {
			ui.toast(lockReason || 'Validé — verrouillé', 'warning');
			return;
		}
		const items: Grade[] = enrollments.map((e) => ({
			enrollment_id: e.id,
			note: absents[e.id] ? null : (notes[e.id] ?? null),
			absent: !!absents[e.id]
		}));
		try {
			const { synced } = await persistThenSync(
				'grade',
				{
					evaluation_id: evaluationId,
					class_id: auth.user!.class_id!,
					items
				},
				`/app/notes?evaluation_id=${evaluationId}`
			);
			await syncStore.refresh();
			if (synced) {
				pendingLabel = null;
				ui.toast('Notes enregistrées', 'success');
			} else {
				pendingLabel = 'En attente de synchronisation';
				ui.toast('En attente de synchronisation', 'warning');
			}
		} catch (e) {
			ui.toast(e instanceof Error ? e.message : 'Erreur', 'error');
		}
	}

	const filled = $derived(enrollments.filter((e) => absents[e.id] || notes[e.id] != null).length);
	$effect(() => {
		void load();
	});
	$effect(() => {
		void evaluationId;
		void loadClass();
	});
</script>

<div class="page space-y-4">
	<div class="flex flex-wrap items-end justify-between gap-3">
		<div>
			<h1 class="font-serif text-2xl text-[var(--color-primary)]">Saisie des notes</h1>
			<PendingSyncBadge label={pendingLabel} />
		</div>
		<Button onclick={save} disabled={locked}>Enregistrer</Button>
	</div>
	{#if locked}
		<p class="rounded-xl bg-[var(--warning-soft)] px-3 py-2 text-sm font-semibold text-[var(--color-warning)]">
			{lockReason || 'Validé — verrouillé'}
		</p>
	{/if}
	<Select
		label="Évaluation"
		bind:value={evaluationId}
		options={evaluations.map((e) => ({ value: e.id, label: e.intitule }))}
	/>
	<p class="text-sm text-[var(--color-muted)]">{filled}/{enrollments.length} notes saisies</p>
	{#if ready}
		<div class="space-y-2">
			{#each enrollments as e (e.id)}
				<GradeRow
					prenoms={e.catechumene.prenoms}
					nom={e.catechumene.nom}
					bind:note={notes[e.id]}
					bind:absent={absents[e.id]}
					disabled={locked}
				/>
			{/each}
		</div>
	{/if}
</div>
