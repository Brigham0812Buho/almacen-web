import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true, proxy: { "/api-compras": { target: "http://127.0.0.1:8002", rewrite: path => path.replace(/^\/api-compras/, "") } } },
  build: {
    rolldownOptions: {
      output: {
        // Librerías en chunks propios: se cachean aparte del código de la app.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules\/(react|react-dom|scheduler|react-router|cookie)\// },
            { name: 'mui', test: /node_modules\/(@mui\/(material|system|utils|styled-engine|private-theming|types|icons-material)|@emotion|@popperjs|react-transition-group|stylis|clsx|prop-types|react-is)\// },
            { name: 'dexie', test: /node_modules\/dexie\// },
          ],
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
