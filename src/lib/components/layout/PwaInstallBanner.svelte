<script lang="ts">
	import { onMount } from 'svelte';
	import Button from '#lib/components/ui/Button.svelte';

	let visible = $state(false);
	let deferred = $state<any>(null);
	let iosHint = $state(false);

	onMount(() => {
		if (localStorage.getItem('pwa-install-dismissed') === '1') return;
		const standalone =
			window.matchMedia('(display-mode: standalone)').matches ||
			(navigator as any).standalone === true;
		if (standalone) return;

		const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
		const isSafari = /safari/i.test(navigator.userAgent) && !/crios|fxios|chrome/i.test(navigator.userAgent);
		if (isIos && isSafari) {
			iosHint = true;
			visible = true;
		}

		const handler = (e: Event) => {
			e.preventDefault();
			deferred = e;
			visible = true;
		};
		window.addEventListener('beforeinstallprompt', handler);
		return () => window.removeEventListener('beforeinstallprompt', handler);
	});

	function dismiss() {
		visible = false;
		localStorage.setItem('pwa-install-dismissed', '1');
	}

	async function install() {
		if (!deferred) return;
		await deferred.prompt();
		deferred = null;
		dismiss();
	}
</script>

{#if visible}
	<div
		class="fixed inset-x-3 bottom-24 z-50 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-xl lg:bottom-6 lg:left-auto lg:right-6 lg:w-96"
	>
		<p class="font-semibold text-[var(--color-primary)]">Installer Catéchèse</p>
		{#if iosHint}
			<p class="mt-1 text-sm text-[var(--color-muted)]">
				Sur iPhone : touchez <strong>Partager</strong> puis <strong>Sur l’écran d’accueil</strong>.
			</p>
		{:else}
			<p class="mt-1 text-sm text-[var(--color-muted)]">
				Ajoutez l’application à votre écran d’accueil pour un accès rapide, même hors ligne.
			</p>
		{/if}
		<div class="mt-3 flex gap-2">
			{#if deferred}
				<Button onclick={install}>Installer</Button>
			{/if}
			<Button variant="ghost" onclick={dismiss}>Plus tard</Button>
		</div>
	</div>
{/if}
