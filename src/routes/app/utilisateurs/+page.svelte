<script lang="ts">
	import { api, type User } from '#lib/api';
	import { ui } from '#lib/stores/ui.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Select from '#lib/components/ui/Select.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import { fr } from '#lib/i18n/fr';
	let users = $state<User[]>([]);
	let nom = $state(''); let prenoms = $state(''); let identifiant = $state(''); let role = $state('catechiste');
	async function load() { users = await api.getUsers(); }
	async function create() {
		await api.createUser({ nom, prenoms, identifiant, role: role as any });
		ui.toast('Utilisateur créé', 'success');
		nom=''; prenoms=''; identifiant='';
		await load();
	}
	$effect(() => { void load(); });
</script>
<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Utilisateurs</h1>
	<Card title="Nouveau compte">
		<div class="grid gap-3 sm:grid-cols-2">
			<Input label="Nom" bind:value={nom} /><Input label="Prénoms" bind:value={prenoms} />
			<Input label="Identifiant" bind:value={identifiant} />
			<Select label="Rôle" bind:value={role} options={Object.entries(fr.roles).map(([value,label]) => ({value,label}))} />
		</div>
		<Button class="mt-4" onclick={create}>Créer</Button>
	</Card>
	<div class="space-y-2">
		{#each users.filter(u => !u.identifiant.startsWith('kt') || u.identifiant==='kt001') as u}
			<div class="card-surface flex flex-wrap items-center justify-between gap-3 p-4">
				<div>
					<p class="font-medium">{u.prenoms} {u.nom}</p>
					<p class="text-sm text-[var(--color-muted)]">{u.identifiant} · {fr.roles[u.role]}</p>
				</div>
				<div class="flex gap-2">
					<Button variant="secondary" onclick={async () => { const r = await api.resetPassword(u.id); ui.toast('Mot de passe: '+r.mot_de_passe_temporaire, 'info'); }}>Réinit. MDP</Button>
					<Button variant="ghost" onclick={async () => { await api.updateUser(u.id, { actif: u.actif === false }); ui.toast('Mis à jour', 'success'); await load(); }}>{u.actif === false ? 'Activer' : 'Désactiver'}</Button>
				</div>
			</div>
		{/each}
	</div>
</div>
