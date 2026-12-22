import react from '@vitejs/plugin-react';
import { nxViteTsPaths } from '@nx/vite/plugins/nx-tsconfig-paths.plugin';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'node:child_process';
import {
  cpSync,
  createReadStream,
  existsSync,
  readFileSync,
  statSync,
} from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

function getAppVersion() {
  try {
    return execSync('git describe --tag', {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim();
  } catch {
    return execSync('git rev-parse --short HEAD', {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim();
  }
}

function copyWebAssets(): Plugin {
  const files = ['favicon.ico', 'manifest.json'];
  const assetsDir = resolve(__dirname, 'src/assets');
  const contentTypes: Record<string, string> = {
    '.ico': 'image/x-icon',
    '.json': 'application/json',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.jpeg': 'image/jpeg',
    '.jpg': 'image/jpeg',
    '.ttf': 'font/ttf',
    '.woff2': 'font/woff2',
    '.csv': 'text/csv',
  };

  return {
    name: 'copy-web-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = req.url?.split('?')[0];
        const file = files.find((asset) => pathname === `/${asset}`);

        if (file) {
          const extension = file.slice(file.lastIndexOf('.'));
          res.setHeader(
            'Content-Type',
            contentTypes[extension] || 'text/plain',
          );
          res.end(readFileSync(resolve(__dirname, 'src', file)));
          return;
        }

        if (pathname?.startsWith('/assets/')) {
          const assetPath = resolve(
            assetsDir,
            pathname.slice('/assets/'.length),
          );

          if (assetPath.startsWith(assetsDir) && existsSync(assetPath)) {
            const extension = assetPath.slice(assetPath.lastIndexOf('.'));
            res.setHeader(
              'Content-Type',
              contentTypes[extension] || 'application/octet-stream',
            );
            res.end(readFileSync(assetPath));
            return;
          }
        }

        next();
      });
    },
    closeBundle() {
      const outDir = resolve(__dirname, '../../dist/apps/web');

      for (const file of files) {
        cpSync(resolve(__dirname, 'src', file), resolve(outDir, file));
      }

      if (existsSync(assetsDir)) {
        cpSync(assetsDir, resolve(outDir, 'assets'), { recursive: true });
      }
    },
  };
}

/**
 * Serves the CBCT viewer built by scripts/build-cbcter.mjs at /cbcter/ in
 * development, where the production build has it as plain files.
 */
function serveCbcter(): Plugin {
  const root = resolve(__dirname, '../../dist/cbcter');
  const types: Record<string, string> = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.mjs': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.webmanifest': 'application/manifest+json',
    '.wasm': 'application/wasm',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
  };
  return {
    name: 'serve-cbcter',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = decodeURIComponent(req.url?.split('?')[0] ?? '');
        if (!pathname.startsWith('/cbcter/')) return next();
        const file = resolve(
          root,
          pathname.slice('/cbcter/'.length) || 'index.html',
        );
        if (
          !file.startsWith(root + sep) ||
          !existsSync(file) ||
          !statSync(file).isFile()
        ) {
          res.statusCode = 404;
          res.end();
          return;
        }
        res.setHeader(
          'Content-Type',
          types[extname(file)] || 'application/octet-stream',
        );
        createReadStream(file).pipe(res);
      });
    },
  };
}

export default defineConfig(({ command, mode }) => {
  const isProduction = mode === 'production';
  const devKeyPath = resolve(__dirname, '../../.dev/certs/localhost-key.pem');
  const devCertPath = resolve(__dirname, '../../.dev/certs/localhost.pem');
  const devHttps =
    command === 'serve' && existsSync(devKeyPath) && existsSync(devCertPath)
      ? {
          key: readFileSync(devKeyPath),
          cert: readFileSync(devCertPath),
        }
      : undefined;

  return {
    root: __dirname,
    cacheDir: '../../node_modules/.vite/apps/web',
    publicDir: false,
    server: {
      host: 'localhost',
      port: 4200,
      strictPort: false,
      https: devHttps,
      proxy: {
        '/api': {
          target: 'https://localhost:4201',
          secure: false,
        },
      },
    },
    preview: {
      host: 'localhost',
      port: 4300,
    },
    define: {
      global: 'globalThis',
      MERE_APP_VERSION: JSON.stringify(getAppVersion()),
      IS_DEMO: JSON.stringify(process.env['IS_DEMO'] || 'disabled'),
      MERE_STORAGE_BACKEND: JSON.stringify(
        process.env['VITE_MERE_STORAGE_BACKEND'] || 'rxdb',
      ),
      // Origins whose packages may import without a confirmation. Set by
      // whoever deploys the app, never by the link — see
      // docs/sharing-a-package-by-link.md.
      MERE_TRUSTED_PACKAGE_ORIGINS: JSON.stringify(
        process.env['VITE_MERE_TRUSTED_PACKAGE_ORIGINS'] || '',
      ),
      'process.env.NODE_ENV': JSON.stringify(
        isProduction ? 'production' : 'development',
      ),
      'process.env.PUBLIC_URL': JSON.stringify(''),
    },
    resolve: {
      alias: {
        assert: join(__dirname, 'src/empty-module.ts'),
        fs: join(__dirname, 'src/empty-module.ts'),
      },
    },
    build: {
      outDir: '../../dist/apps/web',
      emptyOutDir: true,
      sourcemap: !isProduction,
      reportCompressedSize: true,
    },
    esbuild: {
      // A production build carries no `console.log` / `.debug` / `.info`.
      //
      // 231 console statements shipped, and some of them printed record
      // content: a preferences provider dumping the whole document on every
      // change, a timeline card logging on every render. For an app whose
      // pitch is "self-hosted, privacy-focused" — and which bundles an in-app
      // console viewer — clinical data reaching the console should be a
      // decision, not a leftover.
      //
      // `warn` and `error` stay: a self-hoster debugging a failed sync needs
      // them, and they are the two that carry a message rather than a payload.
      pure: isProduction
        ? ['console.log', 'console.debug', 'console.info']
        : [],
    },
    plugins: [
      react(),
      nxViteTsPaths(),
      copyWebAssets(),
      serveCbcter(),
      VitePWA({
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'service-worker.ts',
        // The manifest is `src/manifest.json`, linked from index.html. Left to
        // its default the plugin also wrote and linked a second one — named
        // after the npm package, themed in Vue green, with no icons — which
        // only stayed inert because browsers read the first link.
        manifest: false,
        injectManifest: {
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
          // The default is js, css and html, which left the typeface out: the
          // app worked offline, in the system font. The hashed woff2 files are
          // what the CSS points at; the unhashed copies under assets/fonts are
          // the sources `copyWebAssets` carries along and nothing loads.
          // The allergy check has to work offline too, so its list comes along.
          globPatterns: [
            '**/*.{js,css,html,woff2}',
            'assets/drug-allergy/*.json',
          ],
          // The CBCT viewer under cbcter/ has its own service worker.
          globIgnores: ['assets/fonts/**', 'cbcter/**'],
          // Only names with a hash in them can go without a revision. The
          // default is everything under assets/, which would have kept the
          // first allergy list on a device for good.
          dontCacheBustURLsMatching: /-[\w-]{8}\.(?:js|css|woff2)$/,
        },
      }),
    ],
    css: {
      postcss: resolve(__dirname, 'postcss.config.js'),
    },
  };
});
