// Starts the Node demo merchant backend for this store. The backend builds the return URLs from
// STORE_ORIGIN, so it defaults to this store's port rather than the Angular store's.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../../../sdks/node/examples/demo-merchant-server/', import.meta.url));
const env = {
  ...process.env,
  STORE_ORIGIN: process.env.STORE_ORIGIN || `http://localhost:${Number(process.env.DEMO_PORT) || 4240}`,
};
const child = spawn('npm', ['start'], { cwd, env, stdio: 'inherit', shell: process.platform === 'win32' });
child.on('exit', (code, signal) => process.exit(signal ? 1 : (code ?? 0)));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
