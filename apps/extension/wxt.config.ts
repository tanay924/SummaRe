import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  outDir: process.env.WXT_OUT_DIR ?? '.output',
  manifest: () => {
    const apiBaseUrl = process.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:4317';
    const apiOrigin = new URL(apiBaseUrl).origin;
    return {
      name: 'Research Skimmer',
      description: 'Skim research papers with every important claim linked to evidence.',
      permissions: ['activeTab', 'storage', 'scripting'],
      content_security_policy: {
        extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';",
      },
      host_permissions: [
        `${apiOrigin}/*`,
        'https://identitytoolkit.googleapis.com/*',
        'https://securetoken.googleapis.com/*',
      ],
      optional_host_permissions: ['http://*/*', 'https://*/*'],
      action: {
        default_title: 'Open in Research Skimmer',
      },
    };
  },
});
