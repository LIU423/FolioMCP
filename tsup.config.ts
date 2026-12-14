import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/schema.ts', 'src/layout.ts', 'src/typst.ts', 'src/typst-runtime.ts', 'src/server.ts', 'src/index.ts'],
  format: ['esm'],
  target: 'node22',
  removeNodeProtocol: false, // node:sqlite has no bare 'sqlite' builtin alias.
  dts: true,
  clean: true,
});
