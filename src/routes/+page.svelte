<script lang="ts">
	import { goto } from '$app/navigation';
	import { auth } from '#lib/stores/auth.svelte';
	import { homePathForRole } from '#lib/utils/dashboard';
	$effect(() => {
		if (!auth.ready) return;
		if (auth.user) goto(homePathForRole(auth.user.role));
		else goto('/login');
	});
</script>
<div class="flex min-h-dvh items-center justify-center text-[var(--color-muted)]">Chargement…</div>
