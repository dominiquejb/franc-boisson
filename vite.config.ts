import { defineConfig } from 'vite';
import { version } from './package.json';

export default defineConfig({
  build: {
    // The game, then the test pages, which its menu links to under "Dev / debug".
    rolldownOptions: {
      input: ['index.html', 'characters.html', 'visuals.html', 'car.html', 'sounds.html', 'distant-cars.html'],
    },
  },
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
