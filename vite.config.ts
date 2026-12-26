import { defineConfig } from 'vite';
import { version } from './package.json';

export default defineConfig({
  plugins: [
    {
      // Open games look at this file to find out that there's a newer one. See src/updates.ts.
      name: 'version-file',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.txt', source: version });
      },
    },
  ],
});
