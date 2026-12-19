<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Role } from '#lib/api/types';
	import Sidebar from './Sidebar.svelte';
	import BottomNav from './BottomNav.svelte';
	import Topbar from './Topbar.svelte';
	import OfflineBanner from './OfflineBanner.svelte';

	let {
		role,
		children
	}: {
		role: Role;
		title?: string;
		children?: Snippet;
	} = $props();

	const browser = typeof window !== 'undefined';
	let menuOpen = $state(false);
	let collapsed = $state(browser && localStorage.getItem('sidebar-collapsed') === '1');

	function toggleMenu() {
		if (browser && window.matchMedia('(min-width: 1024px)').matches) {
			collapsed = !collapsed;
			localStorage.setItem('sidebar-collapsed', collapsed ? '1' : '0');
		} else {
			menuOpen = !menuOpen;
		}
	}
</script>

<div class="app-canvas min-h-dvh lg:flex">
	<Sidebar {role} bind:open={menuOpen} {collapsed} />
	<div class="relative z-10 flex min-h-dvh min-w-0 flex-1 flex-col">
		<OfflineBanner />
		<Topbar onmenu={toggleMenu} />
		<main class="flex-1 pb-24 lg:pb-8">
			{#if children}
				{@render children()}
			{/if}
		</main>
		<BottomNav {role} />
	</div>
</div>
