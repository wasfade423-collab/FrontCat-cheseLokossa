import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const pagePath = join(dirname(fileURLToPath(import.meta.url)), '+page.svelte');

describe('Étape 0 — libellé écran Délibération', () => {
	it('affiche « Mouvement » sans le poids entre parenthèses', () => {
		const source = readFileSync(pagePath, 'utf8');
		const movementLines = source
			.split('\n')
			.filter((line: string) => line.includes('taux_mouvements') && line.includes('formatPercent'));

		expect(movementLines.length).toBeGreaterThan(0);

		for (const line of movementLines) {
			expect(line).toContain('Mouvement');
			expect(line).not.toContain('Mouvements');
			expect(line).not.toContain('({r.poids_mouvements} %)');
			expect(line).not.toContain('poids_mouvements');
		}

		expect(source).not.toMatch(/· Mouvements /);
		expect(source).not.toContain('({r.poids_mouvements} %)');
	});
});
