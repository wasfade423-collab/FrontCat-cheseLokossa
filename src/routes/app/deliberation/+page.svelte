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
	let decision = $state<'admis'|'refuse'>('admis');
	let motif = $state('');
	let date_reunion = $state(new Date().toISOString().slice(0,10));
	let mode = $state<'comite'|'cure'>('comite');
	async function load() {
		sites = await api.getSites();
		const site_id = auth.user?.role === 'responsable_local' ? (auth.user.site_id ?? undefined) : tab.startsWith('site-') ? Number(tab.slice(5)) : undefined;
		rows = await api.getResults({ year_id: 2, site_id, level_id: level === '0' ? undefined : Number(level) });
	}
	const filtered = $derived(rows.filter((r) => {
		const n = (r.catechumene.prenoms + ' ' + r.catechumene.nom).toLowerCase();
		return !q || n.includes(q.toLowerCase());
	}));
	function openAction(row: ResultRow, m: 'comite'|'cure') {
		selected = row; mode = m; decision = row.decision_finale === 'admis' ? 'refuse' : 'admis'; motif = ''; modal = true;
	}
	async function apply() {
		if (!selected) return;
		try {
			if (mode === 'comite') await api.putDeliberation(selected.enrollment_id, { decision, motif, date_reunion });
			else await api.putCureDecision(selected.enrollment_id, { decision, motif });
			ui.toast('Décision enregistrée', 'success');
			modal = false; await load();
		} catch (e) { ui.toast(e instanceof Error ? e.message : 'Erreur', 'error'); }
	}
	$effect(() => { void tab; void level; void load(); });
</script>
<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Résultats & délibération</h1>
	<Tabs bind:value={tab} tabs={[{id:'paroisse',label:'Paroisse'}, ...sites.filter(s=>!s.est_paroisse).map(s=>({id:'site-'+s.id,label:s.nom}))]} />
	<div class="flex flex-wrap gap-2">
		{#each ['0','1','2','3','4','5'] as l}
			<button class="min-h-10 rounded-xl px-3 text-sm font-semibold {level===l?'bg-[var(--color-primary)] text-white':'bg-[var(--color-primary-50)] text-[var(--color-primary)]'}" onclick={() => (level=l)}>{l==='0'?'Tous':'N'+l}</button>
		{/each}
	</div>
	<SearchInput bind:value={q} />
	{#if auth.user?.role === 'directeur'}
		<div class="flex flex-wrap gap-2">
			<Button variant="secondary" onclick={async () => { await api.confirmAutoDecisions(filtered.map(r=>r.enrollment_id), date_reunion); ui.toast('Décisions auto confirmées', 'success'); await load(); }}>Confirmer les décisions automatiques</Button>
			<Button onclick={async () => { await api.publishDecisions(2); ui.toast('Décisions publiées', 'success'); }}>Publier les décisions</Button>
		</div>
	{/if}
	<div class="space-y-2">
		{#each filtered as r}
			<div class="card-surface p-4">
				<div class="flex flex-wrap items-start justify-between gap-3">
					<button class="text-left" onclick={() => { selected = r; drawer = true; }}>
						<p class="font-semibold">{r.catechumene.prenoms} {r.catechumene.nom}</p>
						<p class="text-sm text-[var(--color-muted)]">Moy. {r.moyenne ?? '—'} · {formatPercent(r.taux_presence)}</p>
					</button>
					<div class="flex flex-wrap gap-2">
						<DecisionBadge decision={r.decision_auto} />
						<DecisionBadge decision={r.decision_comite} />
						<DecisionBadge decision={r.decision_cure} modifiedByCure={!!r.decision_cure} />
						<strong class="text-sm">Finale :</strong>
						<DecisionBadge decision={r.decision_finale} modifiedByCure={!!r.decision_cure} />
					</div>
				</div>
				<div class="mt-3 flex flex-wrap gap-2">
					{#if auth.user?.role === 'directeur'}
						<Button variant="secondary" onclick={() => openAction(r, 'comite')}>Admettre / Refuser</Button>
					{/if}
					{#if auth.user?.role === 'cure'}
						<Button variant="accent" onclick={() => openAction(r, 'cure')}>Recaler</Button>
					{/if}
				</div>
			</div>
		{/each}
	</div>
</div>
<Drawer bind:open={drawer} title="Timeline des décisions">
	{#if selected}<DecisionTimeline row={selected} />{/if}
</Drawer>
<Modal bind:open={modal} title={mode === 'cure' ? 'Recaler' : 'Décision du comité'}>
	<div class="space-y-3">
		<div class="flex gap-2">
			<Button variant={decision==='admis'?'primary':'secondary'} onclick={() => (decision='admis')}>Admis</Button>
			<Button variant={decision==='refuse'?'danger':'secondary'} onclick={() => (decision='refuse')}>Refusé</Button>
		</div>
		{#if mode === 'comite'}<Input label="Date de réunion" type="date" bind:value={date_reunion} required />{/if}
		<Input label="Motif" bind:value={motif} required />
		<Button class="w-full" onclick={apply}>Enregistrer</Button>
	</div>
</Modal>
