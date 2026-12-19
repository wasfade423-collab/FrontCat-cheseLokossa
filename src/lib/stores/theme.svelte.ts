export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'catechese-theme';
const THEME_COLOR: Record<Theme, string> = {
	light: '#1B355B',
	dark: '#0B101B'
};

function systemTheme(): Theme {
	if (typeof window === 'undefined') return 'light';
	return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function readStored(): Theme | null {
	if (typeof window === 'undefined') return null;
	try {
		const value = localStorage.getItem(STORAGE_KEY);
		return value === 'light' || value === 'dark' ? value : null;
	} catch {
		return null;
	}
}

function applyTheme(theme: Theme) {
	if (typeof document === 'undefined') return;
	document.documentElement.setAttribute('data-theme', theme);
	document.documentElement.style.colorScheme = theme;
	const meta = document.querySelector('meta[name="theme-color"]');
	if (meta) meta.setAttribute('content', THEME_COLOR[theme]);
}

class ThemeStore {
	theme = $state<Theme>('light');
	ready = $state(false);
	private media: MediaQueryList | null = null;

	init() {
		if (typeof window === 'undefined' || this.ready) return;
		const stored = readStored();
		this.theme = stored ?? systemTheme();
		applyTheme(this.theme);
		this.ready = true;

		this.media = window.matchMedia('(prefers-color-scheme: dark)');
		this.media.addEventListener('change', this.onSystemChange);
	}

	private onSystemChange = () => {
		if (readStored()) return;
		this.theme = systemTheme();
		applyTheme(this.theme);
	};

	set(theme: Theme) {
		this.theme = theme;
		try {
			localStorage.setItem(STORAGE_KEY, theme);
		} catch {
			/* ignore quota / private mode */
		}
		applyTheme(theme);
	}

	toggle() {
		this.set(this.theme === 'dark' ? 'light' : 'dark');
	}
}

export const theme = new ThemeStore();
