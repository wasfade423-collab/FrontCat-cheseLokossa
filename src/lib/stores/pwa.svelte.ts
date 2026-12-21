export interface BeforeInstallPromptEvent extends Event {
	readonly platforms: string[];
	prompt: () => Promise<void>;
	userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface CatechesePwaBridge {
	deferredPrompt: BeforeInstallPromptEvent | null;
	installed: boolean;
}

declare global {
	interface Window {
		__catechesePwa?: CatechesePwaBridge;
	}

	interface Navigator {
		standalone?: boolean;
	}
}

const DISMISS_KEY = 'catechese-pwa-install-dismissed';
const LEGACY_DISMISS_KEY = 'pwa-install-dismissed';

function readDismissed(): boolean {
	try {
		return localStorage.getItem(DISMISS_KEY) === '1' || localStorage.getItem(LEGACY_DISMISS_KEY) === '1';
	} catch {
		return false;
	}
}

function writeDismissed() {
	try {
		localStorage.setItem(DISMISS_KEY, '1');
		localStorage.removeItem(LEGACY_DISMISS_KEY);
	} catch {
		/* ignore quota / private mode */
	}
}

export function isStandaloneDisplay(): boolean {
	if (typeof window === 'undefined') return false;
	return (
		window.matchMedia('(display-mode: standalone)').matches ||
		window.matchMedia('(display-mode: fullscreen)').matches ||
		window.matchMedia('(display-mode: minimal-ui)').matches ||
		navigator.standalone === true
	);
}

export function isIosDevice(): boolean {
	if (typeof navigator === 'undefined') return false;
	const ua = navigator.userAgent;
	const iOsUa = /iphone|ipad|ipod/i.test(ua);
	const iPadOs = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
	return iOsUa || iPadOs;
}

class PwaStore {
	ready = $state(false);
	standalone = $state(false);
	installed = $state(false);
	ios = $state(false);
	dismissed = $state(false);
	canPrompt = $state(false);
	installing = $state(false);
	guideOpen = $state(false);
	swRegistered = $state(false);

	private deferred: BeforeInstallPromptEvent | null = null;
	private started = false;

	get bannerVisible() {
		return this.ready && !this.standalone && !this.installed && !this.dismissed;
	}

	get showInstallAction() {
		return this.ready && !this.standalone && !this.installed;
	}

	init() {
		if (typeof window === 'undefined' || this.started) return;
		this.started = true;

		this.standalone = isStandaloneDisplay();
		this.ios = isIosDevice();
		this.dismissed = readDismissed();
		this.installed = this.standalone || window.__catechesePwa?.installed === true;
		this.captureDeferred(window.__catechesePwa?.deferredPrompt ?? null);

		window.addEventListener('beforeinstallprompt', this.onBeforeInstallPrompt);
		window.addEventListener('appinstalled', this.onAppInstalled);
		window.addEventListener('catechese-pwa-available', this.onBridgeAvailable);
		window.addEventListener('catechese-pwa-installed', this.onAppInstalled);

		const media = window.matchMedia('(display-mode: standalone)');
		media.addEventListener('change', this.onDisplayModeChange);

		this.ready = true;
		void this.registerServiceWorker();
	}

	dismissBanner() {
		this.dismissed = true;
		this.guideOpen = false;
		writeDismissed();
	}

	openGuide() {
		this.guideOpen = true;
	}

	closeGuide() {
		this.guideOpen = false;
	}

	async install(): Promise<'accepted' | 'dismissed' | 'unavailable' | 'installed'> {
		if (this.standalone || this.installed) return 'installed';
		if (!this.deferred) {
			this.guideOpen = true;
			return 'unavailable';
		}

		this.installing = true;
		try {
			await this.deferred.prompt();
			const choice = await this.deferred.userChoice;
			this.deferred = null;
			this.canPrompt = false;
			if (window.__catechesePwa) window.__catechesePwa.deferredPrompt = null;
			if (choice.outcome === 'accepted') {
				this.installed = true;
				this.guideOpen = false;
				return 'accepted';
			}
			return 'dismissed';
		} catch {
			this.guideOpen = true;
			return 'unavailable';
		} finally {
			this.installing = false;
		}
	}

	private captureDeferred(event: BeforeInstallPromptEvent | null) {
		if (!event || this.standalone || this.installed) return;
		this.deferred = event;
		this.canPrompt = true;
	}

	private onBeforeInstallPrompt = (event: Event) => {
		event.preventDefault();
		const promptEvent = event as BeforeInstallPromptEvent;
		if (window.__catechesePwa) window.__catechesePwa.deferredPrompt = promptEvent;
		this.captureDeferred(promptEvent);
	};

	private onBridgeAvailable = () => {
		this.captureDeferred(window.__catechesePwa?.deferredPrompt ?? null);
	};

	private onAppInstalled = () => {
		this.installed = true;
		this.standalone = true;
		this.deferred = null;
		this.canPrompt = false;
		this.guideOpen = false;
		if (window.__catechesePwa) {
			window.__catechesePwa.deferredPrompt = null;
			window.__catechesePwa.installed = true;
		}
	};

	private onDisplayModeChange = () => {
		this.standalone = isStandaloneDisplay();
		if (this.standalone) this.installed = true;
	};

	private async registerServiceWorker() {
		if (!('serviceWorker' in navigator)) return;

		const hadController = !!navigator.serviceWorker.controller;
		let reloading = false;
		navigator.serviceWorker.addEventListener('controllerchange', () => {
			if (!hadController || reloading) return;
			reloading = true;
			window.location.reload();
		});
		document.addEventListener('visibilitychange', () => {
			if (document.visibilityState !== 'visible') return;
			void navigator.serviceWorker.getRegistration().then((registration) => registration?.update());
		});

		try {
			const { registerSW } = await import('virtual:pwa-register');
			if (typeof registerSW === 'function') {
				registerSW({
					immediate: true,
					onRegisteredSW: () => {
						this.swRegistered = true;
					},
					onRegisterError: (error) => {
						console.error('SW registration error', error);
						void this.registerServiceWorkerFallback();
					}
				});
				window.setTimeout(() => {
					void navigator.serviceWorker.getRegistration().then((registration) => {
						if (registration) this.swRegistered = true;
						else void this.registerServiceWorkerFallback();
					});
				}, 1200);
				return;
			}
		} catch (error) {
			console.error('SW registration error', error);
		}

		await this.registerServiceWorkerFallback();
	}

	private async registerServiceWorkerFallback() {
		try {
			const registration = await navigator.serviceWorker.register('/sw.js', {
				scope: '/',
				updateViaCache: 'none'
			});
			void registration.update();
			this.swRegistered = Boolean(registration);
		} catch (error) {
			console.error('SW registration error', error);
		}
	}
}

export const pwa = new PwaStore();
