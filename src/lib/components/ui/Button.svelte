<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';

	type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent' | 'success';

	interface Props extends Omit<HTMLButtonAttributes, 'type'> {
		type?: 'button' | 'submit' | 'reset';
		variant?: Variant;
		loading?: boolean;
		ariaLabel?: string;
		children?: Snippet;
	}

	let {
		type = 'button',
		variant = 'primary',
		disabled = false,
		loading = false,
		class: className = '',
		onclick,
		children,
		ariaLabel,
		...rest
	}: Props = $props();

	const styles: Record<Variant, string> = {
		primary: 'bg-[var(--primary-solid)] text-white hover:bg-[var(--primary-solid-hover)]',
		secondary:
			'bg-[var(--color-primary-50)] text-[var(--color-primary)] hover:bg-[var(--color-primary-100)]',
		ghost: 'bg-transparent text-[var(--color-text)] hover:bg-[var(--color-primary-50)]',
		danger: 'bg-[var(--color-danger)] text-white hover:opacity-90',
		accent: 'bg-[var(--color-accent)] text-[var(--primary-800)] hover:opacity-90',
		success: 'bg-[var(--color-success)] text-white hover:opacity-90'
	};
</script>

<button
	{type}
	disabled={disabled || loading}
	aria-label={ariaLabel}
	aria-busy={loading || undefined}
	class="btn-base {styles[variant]} disabled:cursor-not-allowed disabled:opacity-50 {className}"
	{onclick}
	{...rest}
>
	{#if loading}
		<span
			class="size-4 animate-spin rounded-full border-2 border-current border-r-transparent"
			aria-hidden="true"
		></span>
		<span class="sr-only">Chargement…</span>
	{/if}
	{@render children?.()}
</button>
