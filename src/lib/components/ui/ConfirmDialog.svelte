<script lang="ts">
	import Button from './Button.svelte';
	import Modal from './Modal.svelte';
	let { open = $bindable(false), title = 'Confirmer', message = '', confirmLabel = 'Confirmer', danger = false, onconfirm }: { open?: boolean; title?: string; message?: string; confirmLabel?: string; danger?: boolean; onconfirm?: () => void } = $props();
</script>
<Modal bind:open {title}>
	<p class="mb-5 text-sm text-[var(--color-muted)]">{message}</p>
	<div class="flex justify-end gap-2">
		<Button variant="ghost" onclick={() => (open = false)}>Annuler</Button>
		<Button variant={danger ? 'danger' : 'primary'} data-testid="confirm-dialog-confirm" onclick={() => { onconfirm?.(); open = false; }}>{confirmLabel}</Button>
	</div>
</Modal>
