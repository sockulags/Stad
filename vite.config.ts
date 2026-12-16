import { defineConfig } from 'vite'

export default defineConfig({
  // Avoid a Vite reload when the analysis worker is first requested.
  optimizeDeps: { include: ['@babel/parser'] },
  base: './',
})
