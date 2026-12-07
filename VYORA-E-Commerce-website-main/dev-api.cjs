const { spawn } = require('node:child_process');
const path = require('node:path');

const apiPort = process.env.API_PORT || '3001';
const backendPath = path.resolve(__dirname, '..', 'server.ts');
const backendRoot = path.dirname(backendPath);
const tsxCli = require.resolve('tsx/cli');
const backendArgs = process.argv.includes('--watch') ? ['watch', backendPath] : [backendPath];
const backend = spawn(process.execPath, [tsxCli, ...backendArgs], {
  cwd: backendRoot,
  env: { ...process.env, PORT: apiPort, API_PORT: apiPort },
  stdio: 'inherit'
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    if (!backend.killed) backend.kill(signal);
  });
}
backend.on('error', (error) => {
  console.error('Could not start the VYORA API server:', error);
  process.exitCode = 1;
});
backend.on('exit', (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
