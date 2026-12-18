<script lang="ts">
	import Input from './Input.svelte';

	interface Props {
		label?: string;
		value?: string;
		error?: string;
		required?: boolean;
		disabled?: boolean;
		hint?: string;
	}

	let {
		label = 'Date',
		value = $bindable(''),
		error = '',
		required = false,
		disabled = false,
		hint = ''
	}: Props = $props();
</script>

<Input
	{label}
	type="date"
	bind:value
	{error}
	{required}
	{disabled}
	{hint}
/>
