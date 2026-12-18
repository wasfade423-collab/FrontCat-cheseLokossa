import type { HandleClientError } from '@sveltejs/kit';

export const handleError: HandleClientError = ({ error }) => {
	console.error(error);
	return { message: error instanceof Error ? error.message : 'Erreur inattendue' };
};
