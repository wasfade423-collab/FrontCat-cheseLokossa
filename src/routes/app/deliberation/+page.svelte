<script lang="ts">
	import { api, type ResultRow, type Site } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import Tabs from '#lib/components/ui/Tabs.svelte';
	import SearchInput from '#lib/components/ui/SearchInput.svelte';
	import DecisionBadge from '#lib/components/domain/DecisionBadge.svelte';
	import DecisionTimeline from '#lib/components/domain/DecisionTimeline.svelte';
	import Drawer from '#lib/components/ui/Drawer.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import { formatPercent } from '#lib/utils/format';

	let rows = $state<ResultRow[]>([]);
	let sites = $state<Site[]>([]);
	let tab = $state('paroisse');
	let level = $state('0');
	let q = $state('');
	let selected = $state<ResultRow | null>(null);
	let drawer = $state(false);
	let modal = $state(false);
	let decision = $state<'admis' | 'refuse'>('admis');
	let motif = $state('');
	let date_reunion = $state(new Date().toISOString().slice(0, 10));
	let mode = $state<'comite' | 'cure'>('comite');
	let selectedIds = $state<number[]>([]);
	let batchKind = $state<'admis' | 'refuse' | 'auto' | null>(null);
	let locks = $state<Record<number, boolean>>({});

	const isResp = $derived(auth.user?.role === 'responsable_local');
	const canDecide = $derived(auth.user?.role === 'directeur' || auth.user?.role === 'cure');

	async function load() {
		sites = await api.getSites();
		if (isResp && auth.user?.site_id) tab = 'site-' + auth.user.site_id;
		const site_id = isResp
			? (auth.user?.site_id ?? undefined)
			: tab.startsWith('site-')
				? Number(tab.slice(5))
				: undefined;
		rows = await api.getResults({
			year_id: 2,
			site_id,
			level_id: level === '0' ? undefined : Number(level)
		});
		const classIds = [...new Set(rows.map((r) => r.class_id))];
		const entries = await Promise.all(classIds.map(async (id) => [id, (await api.getClassLock(id)).locked] as const));
		locks = Object.fromEntries(entries);
	}

	const tabs = $derived.by(() => {
		if (isResp && auth.user?.site_id) {
			const site = sites.find((s) => s.id === auth.user?.site_id);
			return [{ id: 'site-' + auth.user.site_id, label: site?.nom ?? 'Ma station' }];
		}
		return [
			{ id: 'paroisse', label: 'Paroisse' },
			...sites.filter((s) => !s.est_paroisse).map((s) => ({ id: 'site-' + s.id, label: s.nom }))
		];
	});

	const filtered = $derived(
		rows.filter((r) => {
			const n = (r.catechumene.prenoms + ' ' + r.catechumene.nom).toLowerCase();
			return !q || n.includes(q.toLowerCase());
		})
	);

	const allSelected = $derived(filtered.length > 0 && filtered.every((r) => selectedIds.includes(r.enrollment_id)));

	function toggleAll() {
		selectedIds = allSelected ? [] : filtered.map((r) => r.enrollment_id);
	}

	function toggleOne(id: number) {
		selectedIds = selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id];
	}

	function motifRequiredFor(row: ResultRow, chosen: 'admis' | 'refuse') {
		return chosen !== row.decision_auto || chosen !== row.decision_finale;
	}

	function batchMotifRequired(kind: 'admis' | 'refuse') {
		return selectedIds.some((id) => {
			const row = rows.find((r) => r.enrollment_id === id);
			return !row || motifRequiredFor(row, kind);
		});
	}

	const motifNeeded = $derived.by(() => {
		if (batchKind === 'auto') return false;
		if (batchKind === 'admis' || batchKind === 'refuse') return batchMotifRequired(batchKind);
		if (selected) return motifRequiredFor(selected, decision);
		return false;
	});

	async function saveCureDecision(enrollmentId: number, chosen: 'admis' | 'refuse', reason?: string) {
		await api.putCureDecision(enrollmentId, {
			decision: chosen,
			motif: reason?.trim() || undefined
		});
	}

	async function openRecaler(row: ResultRow) {
		if (locks[row.class_id]) {
			ui.toast('Validé — verrouillé', 'warning');
			return;
		}
		selected = row;
		mode = 'cure';
		decision = row.decision_finale === 'admis' ? 'refuse' : 'admis';
		motif = '';
		batchKind = null;
		modal = true;
	}

	async function openAction(row: ResultRow, m: 'comite' | 'cure', d: 'admis' | 'refuse') {
		if (locks[row.class_id]) {
			ui.toast('Validé — verrouillé', 'warning');
			return;
		}
		selected = row;
		mode = m;
		decision = d;
		motif = '';
		batchKind = null;
		if (m === 'cure' && !motifRequiredFor(row, d)) {
			try {
				await saveCureDecision(row.enrollment_id, d);
				ui.toast('Décision enregistrée', 'success');
				await load();
			} catch (e) {
				ui.toast(e instanceof Error ? e.message : 'Erreur', 'error');
			}
			return;
		}
		modal = true;
	}

	async function openBatch(kind: 'admis' | 'refuse' | 'auto') {
		if (!selectedIds.length) {
			ui.toast('Sélectionnez au moins un catéchumène', 'warning');
			return;
		}
		batchKind = kind;
		selected = null;
		decision = kind === 'refuse' ? 'refuse' : 'admis';
		motif = '';
		mode = auth.user?.role === 'cure' ? 'cure' : 'comite';
		if (kind !== 'auto' && mode === 'cure' && !batchMotifRequired(kind)) {
			try {
				await api.putCureDecisionsBatch(selectedIds, { decision: kind });
				ui.toast('Décisions enregistrées', 'success');
				selectedIds = [];
				await load();
			} catch (e) {
				ui.toast(e instanceof Error ? e.message : 'Erreur', 'error');
			}
			return;
		}
		modal = true;
	}

	async function apply() {
		try {
			if (motifNeeded && !motif.trim()) {
				ui.toast('Le motif est obligatoire', 'error');
				return;
			}
			if (batchKind) {
				if (batchKind === 'auto') {
					await api.confirmAutoDecisions(selectedIds, date_reunion);
				} else if (mode === 'cure') {
					await api.putCureDecisionsBatch(selectedIds, {
						decision: batchKind,
						motif: motif.trim() || undefined
					});
				} else {
					await api.putDeliberationsBatch(selectedIds, {
						decision: batchKind,
						motif: motif.trim() || undefined,
						date_reunion
					});
				}
				ui.toast('Décisions enregistrées', 'success');
				selectedIds = [];
			} else if (selected) {
				if (mode === 'comite') {
					await api.putDeliberation(selected.enrollment_id, {
						decision,
						motif: motif.trim() || undefined,
						date_reunion
					});
				} else {
					await saveCureDecision(selected.enrollment_id, decision, motif);
				}
				ui.toast('Décision enregistrée', 'success');
			}
			modal = false;
			await load();
		} catch (e) {
			ui.toast(e instanceof Error ? e.message : 'Erreur', 'error');
		}
	}

	$effect(() => {
		void tab;
		void level;
		void load();
	});
</script>

<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Résultats & délibération</h1>
	{#if !isResp}
		<Tabs bind:value={tab} {tabs} />
	{/if}
	<div class="flex flex-wrap gap-2">
		{#each ['0', '1', '2', '3', '4', '5'] as l}
			<button
				class="min-h-10 rounded-xl px-3 text-sm font-semibold {level === l
					? 'bg-[var(--color-primary)] text-white'
					: 'bg-[var(--color-primary-50)] text-[var(--color-primary)]'}"
				onclick={() => (level = l)}>{l === '0' ? 'Tous' : 'N' + l}</button
			>
		{/each}
	</div>
	<SearchInput bind:value={q} />
	{#if auth.user?.role === 'directeur'}
		<div class="flex flex-wrap gap-2">
			<Button
				variant="secondary"
				onclick={async () => {
					await api.confirmAutoDecisions(
						filtered.map((r) => r.enrollment_id),
						date_reunion
					);
					ui.toast('Décisions auto confirmées', 'success');
					await load();
				}}>Confirmer les décisions automatiques</Button
			>
			<Button
				onclick={async () => {
					await api.publishDecisions(2);
					ui.toast('Décisions publiées', 'success');
				}}>Publier les décisions</Button
			>
		</div>
	{/if}

	{#if canDecide}
		<div
			class="sticky top-16 z-20 flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--color-border)] bg-[var(--surface-glass)] p-3 backdrop-blur-md"
		>
			<label class="flex items-center gap-2 text-sm font-medium">
				<input type="checkbox" checked={allSelected} onchange={toggleAll} />
				Tout sélectionner
			</label>
			<Button variant="success" onclick={() => openBatch('admis')}>Admettre la sélection</Button>
			<Button variant="danger" onclick={() => openBatch('refuse')}>Refuser la sélection</Button>
			<Button variant="secondary" onclick={() => openBatch('auto')}
				>Confirmer la décision automatique pour la sélection</Button
			>
		</div>
	{/if}

	<div class="space-y-2">
		{#each filtered as r (r.enrollment_id)}
			<div class="card-surface p-4" data-testid="deliberation-row">
				<div class="flex flex-wrap items-start justify-between gap-3">
					<div class="flex items-start gap-3">
						{#if canDecide}
							<input
								type="checkbox"
								class="mt-1"
								checked={selectedIds.includes(r.enrollment_id)}
								onchange={() => toggleOne(r.enrollment_id)}
							/>
						{/if}
						<button class="text-left" onclick={() => { selected = r; drawer = true; }}>
							<p class="font-semibold">{r.catechumene.prenoms} {r.catechumene.nom}</p>
							<p class="text-sm text-[var(--color-muted)]">Moy. {r.moyenne ?? '—'} · {formatPercent(r.taux_presence)}</p>
							<p class="text-xs text-[var(--color-muted)]">
								Catéchèse {formatPercent(r.taux_presence_catechese, 1)}
								{#if r.taux_mouvements != null}
									· Mouvement {formatPercent(r.taux_mouvements, 1)}
								{/if}
							</p>
							{#if r.motif_auto}<p class="text-xs font-semibold text-[var(--color-danger)]">{r.motif_auto}</p>{/if}
						</button>
					</div>
					<div class="flex flex-wrap items-center gap-2">
						<span class="rounded-full bg-[var(--color-primary-50)] px-2 py-1 text-xs font-semibold">
							Retraite {r.retraite_ok == null ? '—' : r.retraite_ok ? '✓' : '✗'}
						</span>
						<span class="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-muted)]">
							Automatique
							<DecisionBadge decision={r.decision_auto} testid="decision-auto" />
						</span>
						<span class="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-muted)]">
							Comité
							<DecisionBadge decision={r.decision_comite} testid="decision-comite" />
						</span>
						<span class="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-muted)]">
							Curé
							<DecisionBadge
								decision={r.decision_cure}
								modifiedByCure={!!r.decision_cure}
								testid="decision-cure"
							/>
						</span>
						<strong class="text-sm">Finale :</strong>
						<DecisionBadge decision={r.decision_finale} testid="decision-finale" />
					</div>
				</div>
				{#if locks[r.class_id]}
					<p class="mt-2 text-xs font-semibold text-[var(--color-warning)]">Validé — verrouillé</p>
				{/if}
				<div class="mt-3 flex flex-wrap gap-2">
					{#if auth.user?.role === 'directeur'}
						<Button variant="success" data-testid="btn-admettre" onclick={() => openAction(r, 'comite', 'admis')}>Admis</Button>
						<Button variant="danger" data-testid="btn-refuser" onclick={() => openAction(r, 'comite', 'refuse')}>Refusé</Button>
					{/if}
					{#if auth.user?.role === 'cure'}
						<Button variant="success" data-testid="btn-admettre" onclick={() => openAction(r, 'cure', 'admis')}>Admis</Button>
						<Button variant="danger" data-testid="btn-refuser" onclick={() => openAction(r, 'cure', 'refuse')}>Refusé</Button>
						<Button variant="secondary" data-testid="btn-recaler" onclick={() => openRecaler(r)}>Recaler</Button>
					{/if}
				</div>
			</div>
		{/each}
	</div>
</div>
<Drawer bind:open={drawer} title="Timeline des décisions">
	{#if selected}<DecisionTimeline row={selected} />{/if}
</Drawer>
<Modal
	bind:open={modal}
	title={batchKind
		? 'Décision groupée'
		: mode === 'cure'
			? decision === 'admis'
				? 'Admettre'
				: 'Refuser'
			: 'Décision du comité'}
>
	<div class="space-y-3">
		{#if !batchKind}
			<p class="text-sm text-[var(--color-muted)]">
				Décision : <strong>{decision === 'admis' ? 'Admis' : 'Refusé'}</strong>
			</p>
		{:else}
			<p class="text-sm text-[var(--color-muted)]">{selectedIds.length} catéchumène(s) sélectionné(s)</p>
		{/if}
		{#if mode === 'comite' || batchKind === 'auto'}
			<Input label="Date de réunion" type="date" bind:value={date_reunion} required />
		{/if}
		{#if motifNeeded}
			<Input label="Motif" bind:value={motif} required />
		{/if}
		<Button class="w-full" onclick={apply} data-testid="btn-enregistrer">Enregistrer</Button>
	</div>
</Modal>
