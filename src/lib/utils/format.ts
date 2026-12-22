export function formatDate(iso?: string | null, opts?: Intl.DateTimeFormatOptions) {
	if (!iso) return '—';
	const d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso);
	if (Number.isNaN(d.getTime())) return iso;
	return d.toLocaleDateString('fr-FR', opts ?? { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatFcfa(n?: number | null) {
	if (n == null || Number.isNaN(n)) return '—';
	return `${Math.round(n).toLocaleString('fr-FR')} FCFA`;
}

export function formatPercent(n?: number | null, digits = 0) {
	if (n == null || Number.isNaN(n)) return '—';
	return `${n.toFixed(digits)} %`;
}

export function formatName(prenoms?: string, nom?: string) {
	return [prenoms, nom].filter(Boolean).join(' ') || '—';
}

export function initials(prenoms?: string, nom?: string) {
	const a = (prenoms || '').trim().charAt(0);
	const b = (nom || '').trim().charAt(0);
	return (a + b).toUpperCase() || '?';
}

export function escapeHtml(value: unknown): string {
	return String(value ?? '')
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&#39;');
}

export function downloadBlob(blob: Blob, filename: string) {
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = filename;
	a.click();
	URL.revokeObjectURL(url);
}

export function openBlob(blob: Blob) {
	const url = URL.createObjectURL(blob);
	window.open(url, '_blank');
}
