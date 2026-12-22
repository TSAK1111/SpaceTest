import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

function htmlSourceEntryPlugin() {
  return {
    name: 'html-source-entry-plugin',
    transformIndexHtml: {
      order: 'pre' as const,
      handler(html: string) {
        // If the HTML on disk is the production bundle for GitHub Pages root hosting,
        // dynamically restore <script type="module" src="/src/main.tsx"></script> so Vite dev and build
        // always compile from source TypeScript seamlessly!
        let transformed = html
          .replace(/<script type="module" crossorigin src="\.\/assets\/[^"]+"><\/script>/g, '')
          .replace(/<link rel="stylesheet" crossorigin href="\.\/assets\/[^"]+">/g, '');
        if (!transformed.includes('/src/main.tsx')) {
          transformed = transformed.replace('</body>', '    <script type="module" src="/src/main.tsx"></script>\n  </body>');
        }
        return transformed;
      },
    },
  };
}

export default defineConfig(() => {
  return {
    base: './',
    plugins: [htmlSourceEntryPlugin(), react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
