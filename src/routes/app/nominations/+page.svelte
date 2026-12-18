<script lang="ts">
	import { api, type Classe, type User, type Site } from '#lib/api';
	import { ui } from '#lib/stores/ui.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import Select from '#lib/components/ui/Select.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import { classOptions } from '#lib/utils/classes';
	let classes = $state<Classe[]>([]);
	let catechistes = $state<User[]>([]);
	let sites = $state<Site[]>([]);
	let classId = $state(0); let userId = $state(0); let siteId = $state(0); let respId = $state(0);
	async function load() {
		classes = await api.getClasses({ year_id: 2 });
		catechistes = await api.getUsers({ role: 'catechiste' });
		const responsables = await api.getUsers({ role: 'responsable_local' });
		catechistes = [...catechistes, ...responsables];
		sites = await api.getSites();
		classId = Number(classOptions(classes, sites)[0]?.value) || 0;
		userId = catechistes[0]?.id || 0;
		siteId = sites.find(s=>!s.est_paroisse)?.id || 0;
		respId = catechistes[0]?.id || 0;
	}
	$effect(() => { void load(); });
</script>
<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Nominations</h1>
	<Card title="Affecter un catéchiste">
		<div class="grid gap-3 sm:grid-cols-2">
			<Select label="Classe" bind:value={classId} options={classOptions(classes, sites)} />
			<Select label="Catéchiste" bind:value={userId} options={catechistes.map(u=>({value:u.id,label:u.prenoms+' '+u.nom}))} />
		</div>
		<Button class="mt-4" onclick={async () => { await api.assignCatechiste(userId, classId); ui.toast('Affectation enregistrée', 'success'); }}>Affecter</Button>
	</Card>
	<Card title="Responsable local">
		<div class="grid gap-3 sm:grid-cols-2">
			<Select label="Station" bind:value={siteId} options={sites.filter(s=>!s.est_paroisse).map(s=>({value:s.id,label:s.nom}))} />
			<Select label="Responsable" bind:value={respId} options={catechistes.map(u=>({value:u.id,label:u.prenoms+' '+u.nom}))} />
		</div>
		<Button class="mt-4" onclick={async () => { await api.setSiteResponsable(siteId, respId); ui.toast('Responsable désigné', 'success'); }}>Désigner</Button>
	</Card>
</div>
