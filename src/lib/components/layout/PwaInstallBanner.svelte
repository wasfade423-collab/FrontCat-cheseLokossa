<script lang="ts">
	import { page } from '$app/state';
	import { Download, Share, SquarePlus, X } from '@lucide/svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import { pwa } from '#lib/stores/pwa.svelte';
	import { ui } from '#lib/stores/ui.svelte';

	const inApp = $derived(page.url.pathname.startsWith('/app'));

	async function install() {
		const result = await pwa.install();
		if (result === 'accepted') ui.toast('Catéchèse Paroissiale a été ajoutée à l’écran d’accueil.', 'success');
	}
</script>

{#if pwa.bannerVisible}
	<div
		class="pointer-events-none fixed inset-x-0 z-[60] px-3 {inApp
			? 'bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-6'
			: 'bottom-[calc(0.75rem+env(safe-area-inset-bottom))]'}"
		role="dialog"
		aria-labelledby="pwa-install-title"
		aria-describedby="pwa-install-desc"
	>
		<div
			class="pointer-events-auto mx-auto flex w-full max-w-lg items-center gap-2 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-2 shadow-[var(--shadow-elevated)] lg:ml-auto lg:mr-6 lg:max-w-md"
		>
			<img
				src="/pwa-192.png"
				alt=""
				width="36"
				height="36"
				class="h-9 w-9 shrink-0 rounded-xl ring-1 ring-[var(--color-border)]"
			/>
			<div class="min-w-0 flex-1">
				<p id="pwa-install-title" class="truncate text-sm font-semibold leading-tight text-[var(--color-primary)]">
					Installer Catéchèse
				</p>
				<p id="pwa-install-desc" class="truncate text-xs leading-snug text-[var(--color-muted)]">
					{#if pwa.ios}
						<span class="inline-flex items-center gap-1">
							<Share class="inline h-3.5 w-3.5" /> Partager, puis
							<SquarePlus class="inline h-3.5 w-3.5" /> écran d’accueil
						</span>
					{:else if pwa.canPrompt}
						Ajoutez l’icône sur l’écran d’accueil.
					{:else}
						Menu ⋮ → Installer l’application
					{/if}
				</p>
			</div>
			{#if pwa.canPrompt}
				<Button class="shrink-0 px-3" onclick={install} loading={pwa.installing}>
					<Download class="h-4 w-4" />
					Installer
				</Button>
			{/if}
			<button
				type="button"
				class="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl px-2 text-sm font-medium text-[var(--color-muted)] hover:bg-[var(--color-primary-50)]"
				aria-label="Fermer l’invite d’installation"
				onclick={() => pwa.dismissBanner()}
			>
				Plus tard
				<X class="h-4 w-4" />
			</button>
		</div>
	</div>
{/if}
