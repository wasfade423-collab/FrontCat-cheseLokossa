export function handleError({ error }: { error: unknown }): { message: string } {
	console.error(error);
	return { message: error instanceof Error ? error.message : 'Erreur inattendue' };
}
