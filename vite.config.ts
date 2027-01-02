import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

const HERO_SLIDE1_WEBP_DEV_PATH = '/src/assets/images/hero_royal_couture_1793694603599.webp';

function heroSlide1PreloadPlugin(): Plugin {
  let isBuild = false;
  return {
    name: 'vyora-hero-slide1-preload',
    configResolved(config) {
      isBuild = config.command === 'build';
    },
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        let href = HERO_SLIDE1_WEBP_DEV_PATH;
        if (isBuild && ctx.bundle) {
          const match = Object.values(ctx.bundle).find(
            (item) =>
              item.type === 'asset' &&
              item.fileName.includes('hero_royal_couture_1793694603599') &&
              item.fileName.endsWith('.webp')
          );
          if (!match) return [];
          href = `/${match.fileName.replace(/^\/+/, '')}`;
        }
        return [
          {
            tag: 'link',
            attrs: {
              rel: 'preload',
              as: 'image',
              type: 'image/webp',
              href,
              fetchpriority: 'high',
            },
            injectTo: 'head',
          },
        ];
      },
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), heroSlide1PreloadPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname),
      },
      dedupe: ['react', 'react-dom'],
    },
    optimizeDeps: {
      // Pre-bundle only the explicit client dependency list so Vite 8 computes a
      // single deterministic browserHash instead of mutating ?v= during dev
      // crawl discovery (which otherwise loads duplicate React copies across
      // lazy routes like AdminLoginPage). Add any new client npm import here.
      noDiscovery: true,
      include: [
        'react',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'react-dom',
        'react-dom/client',
        'scheduler',
        'motion/react',
        'lucide-react',
        'three',
        'three/addons/controls/OrbitControls.js',
        'three/addons/environments/RoomEnvironment.js',
        'three/addons/loaders/GLTFLoader.js',
      ],
      exclude: ['pg', 'dotenv'],
    },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'react-vendor',
                test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                priority: 30,
              },
              {
                name: 'three-addons-vendor',
                test: /[\\/]node_modules[\\/]three[\\/](?:examples|addons)[\\/]/,
                priority: 30,
                includeDependenciesRecursively: false,
              },
              {
                name: 'three-vendor',
                test: /[\\/]node_modules[\\/]three[\\/]/,
                priority: 25,
                includeDependenciesRecursively: false,
              },
              {
                name: 'motion-vendor',
                test: /[\\/]node_modules[\\/](motion|framer-motion)[\\/]/,
                priority: 20,
              },
              {
                name: 'icons-vendor',
                test: /[\\/]node_modules[\\/]lucide-react[\\/]/,
                priority: 20,
              },
            ],
          },
        },
      },
    },
    server: {
      port: 3000,
      strictPort: true,
      host: '0.0.0.0',
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
