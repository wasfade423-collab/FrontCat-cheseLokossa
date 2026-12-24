<script lang="ts">
	let {
		label,
		type = 'text',
		value = $bindable('' as string | number),
		placeholder = '',
		error = '',
		required = false,
		disabled = false,
		id = crypto.randomUUID(),
		min,
		max,
		step,
		hint = '',
		testid = '',
		oninput,
		onchange
	}: {
		label: string;
		type?: string;
		value?: string | number;
		placeholder?: string;
		error?: string;
		required?: boolean;
		disabled?: boolean;
		id?: string;
		min?: string | number;
		max?: string | number;
		step?: string | number;
		hint?: string;
		testid?: string;
		oninput?: (e: Event) => void;
		onchange?: (e: Event) => void;
	} = $props();
</script>

<label class="block space-y-1.5" for={id}>
	<span class="text-sm font-medium text-[var(--color-text)]">
		{label}{#if required}<span class="text-[var(--color-danger)]"> *</span>{/if}
	</span>
	<input
		{id}
		{type}
		{placeholder}
		{required}
		{disabled}
		{min}
		{max}
		{step}
		data-testid={testid || undefined}
		bind:value
		{oninput}
		{onchange}
		aria-invalid={error ? 'true' : undefined}
		aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
		class="min-h-11 w-full rounded-xl border bg-[var(--color-surface)] px-3 text-[var(--color-text)] outline-none transition
			{error
			? 'border-[var(--color-danger)]'
			: 'border-[var(--color-border)] focus:border-[var(--color-primary-600)] focus:ring-2 focus:ring-[var(--color-primary)]/15'}"
	/>
	{#if error}
		<span id="{id}-error" class="text-xs text-[var(--color-danger)]" role="alert">{error}</span>
	{:else if hint}
		<span id="{id}-hint" class="text-xs text-[var(--color-muted)]">{hint}</span>
	{/if}
</label>
