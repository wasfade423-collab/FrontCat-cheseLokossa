/// <reference types="@unplugin-pwa/core/vanillajs" />
/// <reference types="@unplugin-pwa/core/info" />

// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}

	interface ImportMetaEnv {
		readonly VITE_API_URL: string;
		readonly VITE_USE_MOCK?: string;
		readonly VITE_APP_NAME: string;
	}

	interface ImportMeta {
		readonly env: ImportMetaEnv;
	}
}

export {};
