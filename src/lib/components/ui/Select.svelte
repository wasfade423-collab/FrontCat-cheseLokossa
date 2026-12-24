<script lang="ts">
	type Option = { value: string | number; label: string; group?: string };
	let {
		label,
		value = $bindable<string | number | undefined>(''),
		options = [],
		error = '',
		required = false,
		id = crypto.randomUUID(),
		testid = ''
	}: {
		label: string;
		value?: string | number;
		options: Option[];
		error?: string;
		required?: boolean;
		id?: string;
		testid?: string;
	} = $props();

	const ungrouped = $derived(options.filter((o) => !o.group));
	const groups = $derived.by(() => {
		const map = new Map<string, Option[]>();
		for (const o of options) {
			if (!o.group) continue;
			if (!map.has(o.group)) map.set(o.group, []);
			map.get(o.group)!.push(o);
		}
		return [...map.entries()];
	});
</script>
<label class="block space-y-1.5" for={id}>
	<span class="text-sm font-medium">{label}{#if required}<span class="text-[var(--color-danger)]"> *</span>{/if}</span>
	<select {id} {required} bind:value
		data-testid={testid || undefined}
		class="field">
		{#each ungrouped as o}
			<option value={o.value}>{o.label}</option>
		{/each}
		{#each groups as [group, items]}
			<optgroup label={group}>
				{#each items as o}
					<option value={o.value}>{o.label}</option>
				{/each}
			</optgroup>
		{/each}
	</select>
	{#if error}<span class="text-xs text-[var(--color-danger)]">{error}</span>{/if}
</label>
