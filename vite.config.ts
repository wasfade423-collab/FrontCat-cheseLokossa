import adapter from '@sveltejs/adapter-static';
import { withPwa } from '@vite-pwa/sveltekit';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	preview: {
		host: true,
		allowedHosts: true
	},
	server: {
		host: true,
		allowedHosts: true
	},
	plugins: [
		tailwindcss(),
		withPwa(
			{
				compilerOptions: {
					runes: ({ filename }) =>
						filename.split(/[/\\]/).includes('node_modules') ? undefined : true
				},
				paths: {
					relative: false
				},
				adapter: adapter({
					fallback: 'index.html',
					strict: false
				})
			},
			{
				registerType: 'autoUpdate',
				injectRegister: false,
				manifestFilename: 'manifest.webmanifest',
				manifest: {
					id: '/',
					name: 'Catéchèse Paroissiale',
					short_name: 'Catéchèse',
					description: 'Plateforme de gestion de la catéchèse paroissiale',
					lang: 'fr',
					display: 'standalone',
					theme_color: '#1B355B',
					background_color: '#FAF8F4',
					start_url: '/',
					scope: '/',
					icons: [
						{ src: '/pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
						{ src: '/pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
						{
							src: '/pwa-192-maskable.png',
							sizes: '192x192',
							type: 'image/png',
							purpose: 'maskable'
						},
						{
							src: '/pwa-512-maskable.png',
							sizes: '512x512',
							type: 'image/png',
							purpose: 'maskable'
						}
					]
				},
				kit: {
					includeVersionFile: true,
					adapterFallback: 'index.html',
					spa: {
						fallbackMapping: '/'
					}
				},
				generateSW: {
					globStrict: false,
					globPatterns: ['client/**/*.{js,css,ico,png,svg,webp,woff,woff2,webmanifest}'],
					navigateFallback: '/',
					navigateFallbackDenylist: [/^\/api/, /\/health$/],
					runtimeCaching: [
						{
							urlPattern: ({ url }) =>
								url.pathname.endsWith('/health') || url.pathname.includes('/api/v1/health'),
							handler: 'NetworkOnly'
						},
						{
							urlPattern: ({ url }) =>
								url.pathname.includes('/api') &&
								!url.pathname.endsWith('/health') &&
								!url.pathname.includes('/api/v1/health'),
							handler: 'NetworkFirst',
							options: {
								cacheName: 'api-cache',
								networkTimeoutSeconds: 5
							}
						}
					]
				},
				devOptions: {
					enabled: false
				}
			}
		)
	]
});
