import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { index: 'packages/qasimha-react/src/index.ts' },
  outDir: 'packages/qasimha-react/dist',
  format: ['esm'],
  dts: { compilerOptions: { composite: false } },
  tsconfig: 'packages/qasimha-react/tsconfig.json',
  target: 'es2020',
  clean: true,
  sourcemap: true,
  treeshake: true,
  external: ['react', 'react/jsx-runtime'],
});
