<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import favicon from '#lib/assets/favicon.svg';
	import PwaInstallBanner from '#lib/components/layout/PwaInstallBanner.svelte';
	import Toast from '#lib/components/ui/Toast.svelte';
	import { auth } from '#lib/stores/auth.svelte';
	import { pwa } from '#lib/stores/pwa.svelte';
	import { syncStore } from '#lib/stores/sync.svelte';
	import { theme } from '#lib/stores/theme.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	$effect(() => {
		theme.init();
		pwa.init();
		void auth.restore();
		syncStore.init();
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>{import.meta.env.VITE_APP_NAME ?? 'Catéchèse Paroissiale'}</title>
</svelte:head>

<Toast />
<PwaInstallBanner />
{#key page.url.pathname}
	<div
		class="page-enter"
		onanimationend={(e) => {
			if (e.target === e.currentTarget) e.currentTarget.classList.add('is-settled');
		}}
	>
		{@render children()}
	</div>
{/key}
