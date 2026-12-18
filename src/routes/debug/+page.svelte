<script lang="ts">
	import { USE_MOCK } from '#lib/api';
	import { syncStore } from '#lib/stores/sync.svelte';
	import { listQueue } from '#lib/offline/queue';
	import { browser } from '$app/environment';
	let queue = $state<any[]>([]);
	$effect(() => { if (browser) void listQueue().then((q) => (queue = q)); });
</script>
{#if import.meta.env.PROD}
	<p class="page">Page indisponible en production.</p>
{:else}
	<div class="page space-y-3">
		<h1 class="font-serif text-2xl">Debug</h1>
		<p>Mode : {USE_MOCK ? 'mock' : 'réel'}</p>
		<p>API : {import.meta.env.VITE_API_URL}</p>
		<p>Réseau : {syncStore.online ? 'en ligne' : 'hors ligne'}</p>
		<p>File : {queue.length}</p>
		<p>Version : 0.0.1</p>
		<pre class="overflow-auto rounded-xl bg-black/5 p-3 text-xs">{JSON.stringify(queue, null, 2)}</pre>
	</div>
{/if}
