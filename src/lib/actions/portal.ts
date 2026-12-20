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

/**
 * Portal vers `document.body` tant que `enabled` est vrai, puis restaure
 * le nœud à sa place d’origine. Utile pour la sidebar mobile, qui doit
 * rester dans le layout sticky sur desktop.
 */
export function portalWhen(node: HTMLElement, enabled: boolean) {
	const parent = node.parentNode;
	const placeholder = document.createComment('portal-when');
	parent?.insertBefore(placeholder, node);

	function sync(on: boolean) {
		if (on) {
			if (node.parentNode !== document.body) document.body.appendChild(node);
			return;
		}
		if (placeholder.parentNode && node.previousSibling !== placeholder) {
			placeholder.parentNode.insertBefore(node, placeholder.nextSibling);
		}
	}

	sync(enabled);

	return {
		update(on: boolean) {
			sync(on);
		},
		destroy() {
			placeholder.remove();
		}
	};
}
