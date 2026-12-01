import nodeAdapter from '@sveltejs/adapter-node';
import staticAdapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { renderLabAsset } from './tooling/render-lab-asset.ts';
import { catalogAssets } from './tooling/catalog-assets.mjs';
import { browserBaseline } from './tooling/browser-baseline.mjs';

// OPENPLAN3D_STATIC=1 builds a static site without a server (preview on GitHub Pages):
// every page renders in the browser, server-only features (assistant shares, handoffs, MCP) are left out.
const staticSite = process.env.OPENPLAN3D_STATIC === '1';
const base = (process.env.OPENPLAN3D_BASE_PATH ?? '') as '' | `/${string}`;

export default defineConfig({
	build: { target: browserBaseline },
	plugins: [
    {
      name: 'require-production-build',
      apply: 'build',
      // `svelte-kit sync` resolves this config as a build without building, so check when a build starts.
      buildStart() {
        if (!this.environment.config.isProduction) {
          throw new Error('Production builds require NODE_ENV=production. Use NPM_CONFIG_INCLUDE=dev to install build tools.');
        }
      },
    },
    renderLabAsset(), catalogAssets(), tailwindcss(),
    sveltekit({
      adapter: staticSite ? staticAdapter({ fallback: '404.html', strict: false }) : nodeAdapter(),
      alias: { $lib: 'src/lib' },
      paths: { base },
    }),
  ]
});
