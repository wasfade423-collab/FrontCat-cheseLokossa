<script lang="ts">
	import { api, ApiClientError, type Classe, type Role, type Site, type User } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Select from '#lib/components/ui/Select.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import { fr } from '#lib/i18n/fr';

	let users = $state<User[]>([]);
	let sites = $state<Site[]>([]);
	let classes = $state<Classe[]>([]);
	let nom = $state('');
	let prenoms = $state('');
	let identifiant = $state('');
	let email = $state('');
	let role = $state<Role>('catechiste');
	let siteId = $state('');
	let classId = $state('');
	let errors = $state<Record<string, string>>({});
	let createdOpen = $state(false);
	let createdId = $state('');
	let createdPwd = $state('');
	let createdRole = $state<Role>('catechiste');

	const roleOptions = $derived(
		Object.entries(fr.roles)
			.filter(([value]) => auth.user?.role === 'admin' || value !== 'admin')
			.map(([value, label]) => ({ value, label }))
	);

	const needsSite = $derived(role === 'responsable_local' || role === 'catechiste' || role === 'catechumene' || role === 'responsable_mouvement');
	const needsClass = $derived(role === 'catechiste' || role === 'catechumene');
	const classOptions = $derived(
		classes
			.filter((c) => !siteId || c.site_id === Number(siteId))
			.map((c) => ({ value: String(c.id), label: c.nom }))
	);

	const successByRole: Record<Role, string> = {
		catechiste: 'Catéchiste créé avec succès',
		responsable_local: 'Responsable local créé avec succès',
		catechumene: 'Catéchumène créé avec succès',
		directeur: 'Directeur / Comité créé avec succès',
		cure: 'Curé créé avec succès',
		admin: 'Administrateur créé avec succès',
		parent: 'Parent créé avec succès',
		responsable_mouvement: 'Responsable de mouvement créé avec succès',
		secretaire: 'Secrétaire créé avec succès'
	};

	async function load() {
		[users, sites, classes] = await Promise.all([
			api.getUsers(),
			api.getSites(),
			api.getClasses({ year_id: 2 })
		]);
	}

	function validate(): boolean {
		const next: Record<string, string> = {};
		if (!nom.trim()) next.nom = 'Le nom est obligatoire';
		if (!prenoms.trim()) next.prenoms = 'Les prénoms sont obligatoires';
		if (!identifiant.trim()) next.identifiant = "L'identifiant est obligatoire";
		if (needsSite && !siteId) next.site_id = 'Le site est obligatoire';
		if (needsClass && !classId) next.class_id = 'La classe est obligatoire';
		if (users.some((u) => u.identifiant === identifiant.trim())) {
			next.identifiant = 'Cet identifiant existe déjà';
		}
		errors = next;
		return Object.keys(next).length === 0;
	}

	async function create() {
		if (!validate()) return;
		try {
			const res = await api.createUser({
				nom: nom.trim(),
				prenoms: prenoms.trim(),
				identifiant: identifiant.trim(),
				email: email.trim() || undefined,
				role,
				site_id: siteId ? Number(siteId) : null,
				class_id: classId ? Number(classId) : null
			});
			createdId = res.user.identifiant;
			createdPwd = res.mot_de_passe_temporaire;
			createdRole = res.user.role;
			createdOpen = true;
			ui.toast(successByRole[res.user.role], 'success');
			nom = '';
			prenoms = '';
			identifiant = '';
			email = '';
			siteId = '';
			classId = '';
			errors = {};
			await load();
		} catch (e) {
			if (e instanceof ApiClientError && e.errors) {
				const next: Record<string, string> = {};
				for (const [k, v] of Object.entries(e.errors)) next[k] = v[0] ?? e.message;
				errors = next;
			} else {
				ui.toast(e instanceof Error ? e.message : 'Erreur', 'error');
			}
		}
	}

	async function copyCreds() {
		await navigator.clipboard.writeText(`Identifiant : ${createdId}\nMot de passe : ${createdPwd}`);
		ui.toast('Identifiants copiés', 'success');
	}

	function printCreds() {
		const w = window.open('', '_blank');
		if (!w) return;
		w.document.write(
			`<!DOCTYPE html><html lang="fr"><head><title>Compte créé</title></head><body style="font-family:sans-serif;padding:2rem">
			<h1>Compte créé</h1>
			<p>Identifiant : <strong>${createdId}</strong></p>
			<p>Mot de passe temporaire : <strong>${createdPwd}</strong></p>
			<p>Affiché une seule fois.</p>
			<script>window.print()<\/script>
			</body></html>`
		);
		w.document.close();
	}

	$effect(() => {
		void load();
	});
</script>

<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Utilisateurs</h1>
	<Card title="Nouveau compte">
		<div class="grid gap-3 sm:grid-cols-2">
			<Input label="Nom" bind:value={nom} error={errors.nom} required />
			<Input label="Prénoms" bind:value={prenoms} error={errors.prenoms} required />
			<Input label="Identifiant" bind:value={identifiant} error={errors.identifiant} required />
			<Input label="E-mail" type="email" bind:value={email} error={errors.email} />
			<Select label="Rôle" bind:value={role} options={roleOptions} testid="user-role" />
			{#if needsSite}
				<Select
					label="Site"
					bind:value={siteId}
					error={errors.site_id}
					required
					options={[{ value: '', label: 'Choisir un site' }, ...sites.map((s) => ({ value: String(s.id), label: s.nom }))]}
				/>
			{/if}
			{#if needsClass}
				<Select
					label="Classe"
					bind:value={classId}
					error={errors.class_id}
					required
					options={[{ value: '', label: 'Choisir une classe' }, ...classOptions]}
				/>
			{/if}
		</div>
		<Button class="mt-4" onclick={create} data-testid="btn-creer-utilisateur">Créer</Button>
	</Card>
	<div class="space-y-2">
		{#each users.filter((u) => (!u.identifiant.startsWith('kt') || u.identifiant === 'kt001') && (auth.user?.role === 'admin' || u.role !== 'admin')) as u}
			<div class="card-surface flex flex-wrap items-center justify-between gap-3 p-4" data-testid="user-row" data-identifiant={u.identifiant}>
				<div>
					<p class="font-medium">{u.prenoms} {u.nom}</p>
					<p class="text-sm text-[var(--color-muted)]">{u.identifiant} · {fr.roles[u.role]}</p>
				</div>
				<div class="flex gap-2">
					<Button
						variant="secondary"
						onclick={async () => {
							const r = await api.resetPassword(u.id);
							createdId = u.identifiant;
							createdPwd = r.mot_de_passe_temporaire;
							createdOpen = true;
						}}>Réinit. MDP</Button
					>
					<Button
						variant="ghost"
						onclick={async () => {
							await api.updateUser(u.id, { actif: u.actif === false });
							ui.toast('Mis à jour', 'success');
							await load();
						}}>{u.actif === false ? 'Activer' : 'Désactiver'}</Button
					>
				</div>
			</div>
		{/each}
	</div>
</div>

<Modal bind:open={createdOpen} title="Compte créé">
	<div class="space-y-3" id="created-creds" data-testid="temp-password-modal">
		<p class="text-sm font-semibold text-[var(--color-warning)]">Affiché une seule fois</p>
		<p>Identifiant : <strong>{createdId}</strong></p>
		<p>Mot de passe temporaire : <strong data-testid="temp-password">{createdPwd}</strong></p>
		<div class="flex flex-wrap gap-2">
			<Button variant="secondary" onclick={copyCreds}>Copier</Button>
			<Button variant="secondary" onclick={printCreds}>Imprimer</Button>
		</div>
	</div>
</Modal>
