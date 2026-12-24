<script lang="ts">
	import { goto } from '$app/navigation';
	import { auth } from '#lib/stores/auth.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import { api, ApiClientError, USE_MOCK } from '#lib/api';
	import { syncStore } from '#lib/stores/sync.svelte';
	import { fr } from '#lib/i18n/fr';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import ThemeToggle from '#lib/components/ui/ThemeToggle.svelte';
	import { theme } from '#lib/stores/theme.svelte';
	import { pwa } from '#lib/stores/pwa.svelte';
	import type { NotificationPreferences } from '#lib/api';

	let current = $state('');
	let next = $state('');
	let nom = $state('');
	let prenoms = $state('');
	let currentError = $state('');
	let nextError = $state('');
	let nomError = $state('');
	let prenomsError = $state('');
	let prefs = $state<NotificationPreferences | null>(null);

	$effect(() => {
		if (auth.user?.role === 'parent') {
			void api.getNotificationPreferences().then((p) => (prefs = p));
		}
	});

	$effect(() => {
		if (auth.user) {
			nom = auth.user.nom;
			prenoms = auth.user.prenoms;
		}
	});

	async function saveProfile() {
		nomError = '';
		prenomsError = '';
		if (!nom.trim()) nomError = 'Le nom est obligatoire';
		if (!prenoms.trim()) prenomsError = 'Les prénoms sont obligatoires';
		if (nomError || prenomsError) return;
		try {
			await auth.updateProfile({ nom: nom.trim(), prenoms: prenoms.trim() });
			ui.toast('Profil mis à jour', 'success');
		} catch (e) {
			ui.toast(e instanceof Error ? e.message : 'Erreur', 'error');
		}
	}

	async function changePwd() {
		currentError = '';
		nextError = '';
		if (!current) currentError = 'Mot de passe actuel requis';
		if (!next) nextError = 'Nouveau mot de passe requis';
		else if (next.length < 8) nextError = 'Minimum 8 caractères';
		if (currentError || nextError) return;
		try {
			await auth.changePassword(current, next);
			ui.toast('Mot de passe changé', 'success');
			current = '';
			next = '';
		} catch (e) {
			if (e instanceof ApiClientError) {
				currentError = e.errors?.current_password?.[0] ?? '';
				nextError = e.errors?.new_password?.[0] ?? '';
				if (!currentError && !nextError) ui.toast(e.message, 'error');
				else if (e.errors?.current_password) currentError = e.errors.current_password[0] ?? e.message;
			} else {
				ui.toast(e instanceof Error ? e.message : 'Erreur', 'error');
			}
		}
	}
</script>

<div class="page max-w-xl space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Profil</h1>
	{#if auth.user}
		<Card>
			<p class="text-lg font-semibold">{auth.user.prenoms} {auth.user.nom}</p>
			<p class="text-sm text-[var(--color-muted)]">{auth.user.identifiant} · {fr.roles[auth.user.role]}</p>
		</Card>
	{/if}
	<Card title="Identité">
		<div class="space-y-3">
			<Input label="Nom" bind:value={nom} error={nomError} />
			<Input label="Prénoms" bind:value={prenoms} error={prenomsError} />
			<Button onclick={saveProfile}>Enregistrer</Button>
		</div>
	</Card>
	<Card title="Mot de passe">
		<div class="space-y-3">
			<Input label="Actuel" type="password" bind:value={current} error={currentError} />
			<Input label="Nouveau" type="password" bind:value={next} error={nextError} hint="Minimum 8 caractères" />
			<Button onclick={changePwd} data-testid="btn-change-password">Changer</Button>
		</div>
	</Card>
	{#if auth.user?.role === 'parent' && prefs}
		<Card title="Préférences de notification">
			<div class="space-y-2 text-sm">
				{#each [
					['evenement', 'Événements'],
					['absence', 'Absences'],
					['evaluation', 'Évaluations'],
					['decision', 'Décisions'],
					['bulletin', 'Bulletins'],
					['repetition', 'Répétitions']
				] as [key, label]}
					<label class="flex items-center gap-2">
						<input
							type="checkbox"
							class="h-5 w-5"
							checked={prefs[key as keyof NotificationPreferences]}
							onchange={async (e) => {
								const checked = (e.currentTarget as HTMLInputElement).checked;
								prefs = await api.updateNotificationPreferences({ [key]: checked });
								ui.toast('Préférences enregistrées', 'success');
							}}
						/>
						{label}
					</label>
				{/each}
			</div>
		</Card>
	{/if}
	<Card title="Apparence">
		<p class="mb-3 text-sm text-[var(--color-muted)]">Thème actuel : {theme.theme === 'dark' ? 'Sombre' : 'Clair'}</p>
		<ThemeToggle />
	</Card>
	<Card title="Application">
		<div class="flex flex-wrap gap-2">
			<Button
				variant="secondary"
				onclick={async () => {
					const perm = await Notification.requestPermission();
					if (perm === 'granted') {
						await api.subscribePush({ endpoint: 'demo' });
						ui.toast('Notifications activées', 'success');
					}
				}}>Activer les notifications</Button
			>
			{#if pwa.showInstallAction}
				<Button
					onclick={async () => {
						const result = await pwa.install();
						if (result === 'accepted') {
							ui.toast('Catéchèse Paroissiale a été ajoutée à l’écran d’accueil.', 'success');
						}
					}}
					loading={pwa.installing}>Installer l'application</Button
				>
			{:else if pwa.standalone || pwa.installed}
				<p class="self-center text-sm text-[var(--color-muted)]">Application installée</p>
			{/if}
			<Button variant="secondary" onclick={() => syncStore.sync()} disabled={!syncStore.pending}
				data-testid="btn-synchroniser"
				>Synchroniser ({syncStore.pending})</Button
			>
		</div>
		{#if pwa.showInstallAction && (pwa.guideOpen || pwa.ios || !pwa.canPrompt)}
			<div class="mt-3 rounded-xl bg-[var(--color-primary-50)] p-3 text-sm text-[var(--color-text)]">
				{#if pwa.ios}
					<p>
						Sur iPhone ou iPad : appuyez sur <strong>Partager</strong> puis
						<strong>Sur l’écran d’accueil</strong>.
					</p>
				{:else}
					<p>
						Menu <strong>⋮</strong> → <strong>Installer l’application</strong> /
						<strong>Ajouter à l’écran d’accueil</strong>
					</p>
				{/if}
			</div>
		{/if}
	</Card>
	{#if USE_MOCK}
		<button
			class="text-xs text-[var(--color-muted)] underline"
			onclick={async () => {
				await api.resetDemoData();
				ui.toast('Données de démo réinitialisées', 'success');
				location.reload();
			}}>Réinitialiser les données de démo</button
		>
	{/if}
	<Button
		variant="danger"
		class="w-full"
		onclick={async () => {
			await auth.logout();
			goto('/login');
		}}>Déconnexion</Button
	>
</div>
