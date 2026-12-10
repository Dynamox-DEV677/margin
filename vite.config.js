import { defineConfig, loadEnv } from 'vite';

// In development, serve /api/ask from api/ask.js so the app runs fully on localhost.
// On Vercel the same file runs as a serverless function.
export default defineConfig(({ mode }) => {
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''));
  return {
    plugins: [{
      name: 'margin-api',
      configureServer(server) {
        server.middlewares.use('/api/ask', async (req, res) => {
          const mod = await server.ssrLoadModule('/api/ask.js');
          await mod.default(req, res);
        });
      },
    }],
  };
});
