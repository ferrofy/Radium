export default {
  base: './',
  publicDir: 'public',
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': 'http://127.0.0.1:47821',
      '/media': 'http://127.0.0.1:47821',
    },
    watch: {
      ignored: ['**/Accounts/**', '**/Data/**', '**/release/**', '**/videos/**'],
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2023',
  },
};
