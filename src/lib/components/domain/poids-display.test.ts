import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');

describe('Affichage du poids des mouvements', () => {
	it('n’affiche plus le pourcentage de poids et utilise le singulier Mouvement', () => {
		const files = [
			'lib/components/domain/DecisionTimeline.svelte',
			'routes/app/catechumenes/[id]/+page.svelte',
			'routes/app/enfant/[id]/+page.svelte',
			'routes/app/deliberation/+page.svelte'
		];
		for (const file of files) {
			const source = readFileSync(join(root, file), 'utf8');
			expect(source).not.toContain('poids {');
			expect(source).not.toContain('poids_mouvements} %');
			expect(source).not.toMatch(/· Mouvements /);
		}
		const timeline = readFileSync(join(root, 'lib/components/domain/DecisionTimeline.svelte'), 'utf8');
		expect(timeline).toContain('Mouvement :');
		expect(timeline).not.toContain('Mouvements :');
	});
});
