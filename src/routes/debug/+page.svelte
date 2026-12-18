<script lang="ts">
	import { goto } from '$app/navigation';
	import { USE_MOCK } from '#lib/api';
	import { syncStore } from '#lib/stores/sync.svelte';
	import { listQueue, type QueueItem } from '#lib/offline/queue';

	const allowed = import.meta.env.DEV || import.meta.env.VITE_USE_MOCK === 'true';
	let queue = $state<QueueItem[]>([]);

	$effect(() => {
		if (!allowed) {
			void goto('/login', { replaceState: true });
			return;
		}
		void listQueue().then((q) => (queue = q));
	});
</script>

{#if allowed}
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
