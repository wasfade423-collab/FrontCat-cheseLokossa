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
			? 'bottom-[calc(5.5rem+env(safe-area-inset-bottom))] lg:bottom-6'
			: 'bottom-[calc(0.75rem+env(safe-area-inset-bottom))]'}"
		role="dialog"
		aria-labelledby="pwa-install-title"
		aria-describedby="pwa-install-desc"
	>
		<div
			class="pointer-events-auto mx-auto w-full max-w-lg rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 shadow-[var(--shadow-elevated)] lg:ml-auto lg:mr-6 lg:max-w-md"
		>
			<div class="flex items-start gap-3">
				<img
					src="/pwa-192.png"
					alt=""
					width="44"
					height="44"
					class="h-11 w-11 shrink-0 rounded-2xl ring-1 ring-[var(--color-border)]"
				/>
				<div class="min-w-0 flex-1">
					<p id="pwa-install-title" class="font-semibold leading-tight text-[var(--color-primary)]">
						Installer Catéchèse Paroissiale
					</p>
					<p id="pwa-install-desc" class="mt-1 text-sm leading-snug text-[var(--color-muted)]">
						Ajoutez l’icône sur l’écran d’accueil pour ouvrir l’application directement.
					</p>
				</div>
				<button
					type="button"
					class="btn-touch -mr-1 -mt-1 inline-flex items-center justify-center rounded-xl text-[var(--color-muted)] hover:bg-[var(--color-primary-50)]"
					aria-label="Fermer l’invite d’installation"
					onclick={() => pwa.dismissBanner()}
				>
					<X class="h-5 w-5" />
				</button>
			</div>

			{#if pwa.ios}
				<ol class="mt-2.5 space-y-1.5 rounded-xl bg-[var(--color-primary-50)] px-3 py-2 text-sm text-[var(--color-text)]">
					<li class="flex items-center gap-2">
						<span
							class="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--primary-solid)] text-[11px] font-semibold text-white"
							>1</span
						>
						<span class="flex items-center gap-1.5">
							Appuyez sur <Share class="inline h-4 w-4 text-[var(--color-primary)]" />
							<strong>Partager</strong>
						</span>
					</li>
					<li class="flex items-center gap-2">
						<span
							class="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--primary-solid)] text-[11px] font-semibold text-white"
							>2</span
						>
						<span class="flex items-center gap-1.5">
							Puis <SquarePlus class="inline h-4 w-4 text-[var(--color-primary)]" />
							<strong>Sur l’écran d’accueil</strong>
						</span>
					</li>
				</ol>
			{:else if !pwa.canPrompt}
				<p class="mt-2.5 rounded-xl bg-[var(--color-primary-50)] px-3 py-2 text-sm text-[var(--color-text)]">
					Menu <strong>⋮</strong> → <strong>Installer l’application</strong>
				</p>
			{/if}

			<div class="mt-2.5 flex flex-wrap gap-2">
				{#if pwa.canPrompt}
					<Button onclick={install} loading={pwa.installing}>
						<Download class="h-4 w-4" />
						Installer
					</Button>
				{/if}
				<Button variant="ghost" onclick={() => pwa.dismissBanner()}>Plus tard</Button>
			</div>
		</div>
	</div>
{/if}
