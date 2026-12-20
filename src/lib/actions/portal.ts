/** Déplace le nœud vers `document.body` pour échapper aux stacking contexts (transform, filter, isolation). */
export function portal(node: HTMLElement, target: HTMLElement | string = 'body') {
	const dest =
		typeof target === 'string' ? (document.querySelector(target) as HTMLElement | null) : target;
	dest?.appendChild(node);
	return {
		destroy() {
			node.remove();
		}
	};
}
