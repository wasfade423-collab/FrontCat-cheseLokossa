export function reveal(node: HTMLElement, delay = 0) {
	if (typeof window === 'undefined') return;

	const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	if (reduced) {
		node.classList.add('is-revealed');
		return;
	}

	node.classList.add('reveal');
	if (delay) node.style.setProperty('--reveal-delay', `${delay}ms`);

	const revealNow = () => {
		node.classList.add('is-revealed');
	};

	const rect = node.getBoundingClientRect();
	if (rect.top < window.innerHeight && rect.bottom > 0) {
		revealNow();
		return;
	}

	const observer = new IntersectionObserver(
		(entries) => {
			for (const entry of entries) {
				if (!entry.isIntersecting) continue;
				revealNow();
				observer.disconnect();
			}
		},
		{ threshold: 0.01, rootMargin: '0px 0px 12% 0px' }
	);

	observer.observe(node);

	return {
		destroy() {
			observer.disconnect();
		}
	};
}
