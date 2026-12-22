<script lang="ts">
	import { goto } from '$app/navigation';
	import { ui } from '#lib/stores/ui.svelte';
	import { auth } from '#lib/stores/auth.svelte';
	import { homePathForRole } from '#lib/utils/dashboard';

	$effect(() => {
		ui.toast('Action réservée au secrétariat', 'warning');
		goto(auth.user ? homePathForRole(auth.user.role) : '/login');
	});
</script>
<p class="page text-sm text-[var(--color-muted)]">Redirection…</p>
