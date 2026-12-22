import node from '@astrojs/node';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://rolandsramble.ca',
  output: 'server',
  security: { allowedDomains: [
    { hostname: 'rolandsramble.ca', protocol: 'https' },
    { hostname: '127.0.0.1', protocol: 'http' },
    { hostname: 'localhost', protocol: 'http' },
  ] },
  adapter: node({ mode: 'standalone', bodySizeLimit: 8 * 1024 * 1024 }),
});
