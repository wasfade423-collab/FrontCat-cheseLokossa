<script lang="ts">
	import { formatName } from '#lib/utils/format';
	import Avatar from '#lib/components/ui/Avatar.svelte';
	import Input from '#lib/components/ui/Input.svelte';

	interface Props {
		nom: string;
		prenoms: string;
		photoUrl?: string | null;
		note?: number | null;
		absent?: boolean;
		disabled?: boolean;
		error?: string;
		onchange?: (note: number | null, absent: boolean) => void;
	}

	let {
		nom,
		prenoms,
		photoUrl = null,
		note = $bindable<number | null>(null),
		absent = $bindable(false),
		disabled = false,
		error = '',
		onchange
	}: Props = $props();

	let noteText = $state(note == null ? '' : String(note));

	$effect(() => {
		noteText = note == null ? '' : String(note);
	});

	function emit(nextNote: number | null, nextAbsent: boolean) {
		onchange?.(nextAbsent ? null : nextNote, nextAbsent);
	}

	function onNoteChange() {
		if (noteText === '') {
			note = null;
		} else {
			const n = Number(String(noteText).replace(',', '.'));
			note = Number.isFinite(n) ? n : null;
		}
		if (absent) absent = false;
		emit(note, absent);
	}

	function toggleAbsent() {
		absent = !absent;
		if (absent) {
			note = null;
			noteText = '';
		}
		emit(note, absent);
	}
</script>

<div
	class="flex flex-col gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 sm:flex-row sm:items-center sm:justify-between"
>
	<div class="flex min-w-0 flex-1 items-center gap-3">
		<Avatar src={photoUrl} {nom} {prenoms} />
		<p class="truncate font-medium">{formatName(prenoms, nom)}</p>
	</div>
	<div class="flex flex-wrap items-end gap-3">
		<div class="w-28">
			<Input
				label="Note / 20"
				type="number"
				min="0"
				max="20"
				step="0.5"
				bind:value={noteText}
				{disabled}
				{error}
				oninput={onNoteChange}
			/>
		</div>
		<label class="flex min-h-11 items-center gap-2 text-sm">
			<input
				type="checkbox"
				class="size-4 rounded border-[var(--color-border)] text-[var(--color-primary)]"
				checked={absent}
				{disabled}
				onchange={toggleAbsent}
			/>
			Absent à l’évaluation
		</label>
	</div>
</div>
