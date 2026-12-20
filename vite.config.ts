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
				adapter: adapter({
					fallback: 'index.html',
					strict: false
				}),
			},
			{
				registerType: 'autoUpdate',
				manifest: {
					name: 'Catéchèse Paroissiale',
					short_name: 'Catéchèse',
					description: 'Plateforme de gestion de la catéchèse paroissiale',
					lang: 'fr',
					display: 'standalone',
					theme_color: '#1F3A5F',
					background_color: '#FAF8F4',
					start_url: '/',
					icons: [
						{ src: '/pwa-192.png', sizes: '192x192', type: 'image/png' },
						{ src: '/pwa-512.png', sizes: '512x512', type: 'image/png' },
						{
							src: '/pwa-512.png',
							sizes: '512x512',
							type: 'image/png',
							purpose: 'maskable'
						}
					]
				},
				kit: {
					includeVersionFile: true,
					adapterFallback: 'index.html',
					spa: true
				},
				generateSW: {
					globStrict: false,
					globPatterns: ['client/**/*.{js,css,ico,png,svg,webp,woff,woff2,html}', '*.html'],
					navigateFallback: '/index.html',
					navigateFallbackDenylist: [/^\/api/],
					runtimeCaching: [
						{
							urlPattern: ({ url }) => url.pathname.includes('/api'),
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
