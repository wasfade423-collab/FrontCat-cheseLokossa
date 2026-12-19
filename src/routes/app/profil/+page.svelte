<script lang="ts">
	import { goto } from '$app/navigation';
	import { auth } from '#lib/stores/auth.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import { api, USE_MOCK } from '#lib/api';
	import { syncStore } from '#lib/stores/sync.svelte';
	import { fr } from '#lib/i18n/fr';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import ThemeToggle from '#lib/components/ui/ThemeToggle.svelte';
	import { theme } from '#lib/stores/theme.svelte';
	let current = $state(''); let next = $state('');
	let deferredPrompt = $state<any>(null);
	$effect(() => {
		const handler = (e: Event) => { e.preventDefault(); deferredPrompt = e; };
		window.addEventListener('beforeinstallprompt', handler as any);
		return () => window.removeEventListener('beforeinstallprompt', handler as any);
	});
</script>
<div class="page max-w-xl space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Profil</h1>
	{#if auth.user}
		<Card>
			<p class="font-semibold text-lg">{auth.user.prenoms} {auth.user.nom}</p>
			<p class="text-sm text-[var(--color-muted)]">{auth.user.identifiant} · {fr.roles[auth.user.role]}</p>
		</Card>
	{/if}
	<Card title="Mot de passe">
		<div class="space-y-3">
			<Input label="Actuel" type="password" bind:value={current} />
			<Input label="Nouveau" type="password" bind:value={next} />
			<Button onclick={async () => { await auth.changePassword(current, next); ui.toast('Mot de passe changé', 'success'); current=''; next=''; }}>Changer</Button>
		</div>
	</Card>
	<Card title="Apparence">
		<p class="mb-3 text-sm text-[var(--color-muted)]">Thème actuel : {theme.theme === 'dark' ? 'Sombre' : 'Clair'}</p>
		<ThemeToggle />
	</Card>
	<Card title="Application">
		<div class="flex flex-wrap gap-2">
			<Button variant="secondary" onclick={async () => {
				const perm = await Notification.requestPermission();
				if (perm === 'granted') { await api.subscribePush({ endpoint: 'demo' }); ui.toast('Notifications activées', 'success'); }
			}}>Activer les notifications</Button>
			{#if deferredPrompt}
				<Button onclick={async () => { await deferredPrompt.prompt(); deferredPrompt = null; }}>Installer l'application</Button>
			{/if}
			<Button variant="secondary" onclick={() => syncStore.sync()} disabled={!syncStore.pending}>Synchroniser ({syncStore.pending})</Button>
		</div>
	</Card>
	{#if USE_MOCK}
		<button class="text-xs text-[var(--color-muted)] underline" onclick={async () => { await api.resetDemoData(); ui.toast('Données de démo réinitialisées', 'success'); location.reload(); }}>Réinitialiser les données de démo</button>
	{/if}
	<Button variant="danger" class="w-full" onclick={async () => { await auth.logout(); goto('/login'); }}>Déconnexion</Button>
</div>
