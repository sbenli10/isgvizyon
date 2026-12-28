import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

export default defineConfig(({ mode }) => ({
  server: {
    host: "127.0.0.1",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [
    react(), 
    mode === "development" && componentTagger()
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      canvas: path.resolve(__dirname, "./src/test/mocks/canvas.ts"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, "/");
          if (
            normalized.includes("commonjsHelpers") ||
            normalized.includes("vite/preload-helper") ||
            /\/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom|clsx|tailwind-merge|class-variance-authority)\//.test(normalized)
          ) {
            return "react-vendor";
          }
          if (!normalized.includes("/node_modules/")) return undefined;

          if (normalized.includes("/node_modules/@tanstack/react-query/")) {
            return "query-vendor";
          }
          if (normalized.includes("/node_modules/@supabase/")) {
            return "supabase-vendor";
          }
          if (normalized.includes("/node_modules/@sentry/")) {
            return "sentry-vendor";
          }
          if (/\/node_modules\/(recharts|d3-[^/]+|victory-vendor)\//.test(normalized)) {
            return "charts-vendor";
          }
          if (normalized.includes("/node_modules/pdfjs-dist/")) {
            return "pdfjs-vendor";
          }
          if (normalized.includes("/node_modules/fabric/")) {
            return "fabric-vendor";
          }
          if (/\/node_modules\/(jspdf|jspdf-autotable|html2canvas)\//.test(normalized)) {
            return "pdf-export-vendor";
          }
          if (/\/node_modules\/(docx|docxtemplater|pizzip|jszip|mammoth)\//.test(normalized)) {
            return "office-vendor";
          }
          if (/\/node_modules\/(react-hook-form|zod)\//.test(normalized)) {
            return "form-vendor";
          }
          if (normalized.includes("/node_modules/lucide-react/")) {
            return "icons-vendor";
          }
          return undefined;
        }
      }
    },
    chunkSizeWarningLimit: 1500, // 1.5MB'a çıkar
    sourcemap: mode === 'development',
    minify: 'esbuild',
    target: 'esnext',
    cssCodeSplit: true,
    assetsInlineLimit: 4096,
  },
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react-router-dom',
      '@supabase/supabase-js',
      'lucide-react'
    ]
  },
  esbuild: {
    drop: mode === 'production' ? ['console', 'debugger'] : [],
    legalComments: 'none'
  },
  test: {
    environment: "jsdom",
    setupFiles: "./src/test/setup.ts",
    globals: true,
  },
}));
