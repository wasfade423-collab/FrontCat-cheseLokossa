<script lang="ts">
	import { goto } from '$app/navigation';
	import { auth } from '#lib/stores/auth.svelte';

	$effect(() => {
		if (!auth.ready) return;
		void goto('/app/deliberation', { replaceState: true });
	});
</script>
