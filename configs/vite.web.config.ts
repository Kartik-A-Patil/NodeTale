import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig(({ mode }) => ({
  root: path.resolve(__dirname, '..'),
  server: {
    port: 3000,
    host: '0.0.0.0',
  },
  plugins: [react()],
  define: {
    // `--mode tauri` builds the same app for the desktop.
    'import.meta.env.VITE_PLATFORM': JSON.stringify(mode === 'tauri' ? 'tauri' : 'web'),
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '../src'),
    }
  },
  build: {
    // The Rust core is awaited at the top of src/index.tsx.
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'flow-vendor': ['reactflow'],
        }
      }
    },
    minify: 'esbuild',
    sourcemap: false,
  }
}));
