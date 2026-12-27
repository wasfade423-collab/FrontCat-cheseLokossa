import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiRequest, InvalidResponseError } from './client';

describe('Étape 2 — réponses vides ou non JSON', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('lève InvalidResponseError sur un portail captif HTML 200', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue(
				new Response('<html><body>Rechargez la page</body></html>', {
					status: 200,
					headers: { 'Content-Type': 'text/html' }
				})
			)
		);

		await expect(apiRequest('/sync', { method: 'POST', body: { items: [] } })).rejects.toBeInstanceOf(
			InvalidResponseError
		);
	});

	it('lève InvalidResponseError sur une réponse vide hors 204', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue(
				new Response('', {
					status: 200,
					headers: { 'Content-Type': 'application/json' }
				})
			)
		);

		await expect(apiRequest('/auth/me')).rejects.toBeInstanceOf(InvalidResponseError);
	});

	it('accepte un 204 explicitement sans corps', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
		);

		await expect(apiRequest('/auth/logout', { method: 'POST', allowEmpty: true })).resolves.toBeUndefined();
	});

	it('traduit un 429 en message français clair', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue(
				new Response('', {
					status: 429,
					statusText: 'Too Many Requests',
					headers: { 'Content-Type': 'application/json' }
				})
			)
		);

		await expect(apiRequest('/auth/login', { method: 'POST' })).rejects.toMatchObject({
			status: 429,
			message: 'Trop de requêtes. Veuillez patienter une minute avant de réessayer.'
		});
	});

	it('parse une réponse JSON valide', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue(
				new Response(JSON.stringify({ ok: true }), {
					status: 200,
					headers: { 'Content-Type': 'application/json' }
				})
			)
		);

		await expect(apiRequest<{ ok: boolean }>('/sync', { method: 'POST' })).resolves.toEqual({ ok: true });
	});
});
