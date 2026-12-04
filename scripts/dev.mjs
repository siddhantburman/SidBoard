import {spawn} from 'child_process';
import fs from 'fs';
import net from 'net';
import path from 'path';
import {fileURLToPath} from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const backendDir = path.join(rootDir, 'backend');

function isPortOpen(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = net.createConnection({port, host});
    socket.setTimeout(400);
    socket.on('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.on('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.on('error', () => {
      socket.destroy();
      resolve(false);
    });
  });
}

async function main() {
  const children = [];
  const backendPort = Number(process.env.BACKEND_PORT || 5000);
  const backendAlreadyRunning = await isPortOpen(backendPort);
  const hasBackendInstalled = fs.existsSync(
    path.join(backendDir, 'node_modules', 'express')
  );

  if (!backendAlreadyRunning && hasBackendInstalled) {
    const backendChild = spawn(process.execPath, ['src/server.js'], {
      cwd: backendDir,
      stdio: 'inherit',
      env: {
        ...process.env,
        PORT: String(backendPort),
      },
    });
    children.push(backendChild);
    backendChild.on('exit', (code) => {
      if (code && code !== 0) {
        console.warn(`[dev] Backend exited with code ${code}`);
      }
    });
  }

  const viteBin = path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');
  const frontendChild = spawn(
    process.execPath,
    [viteBin, '--port=3000', '--host=0.0.0.0'],
    {
      cwd: rootDir,
      stdio: 'inherit',
      env: process.env,
    }
  );
  children.push(frontendChild);

  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    for (const child of children) {
      if (child && !child.killed) {
        child.kill(signal);
      }
    }
    setTimeout(() => process.exit(0), 200);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  frontendChild.on('exit', (code) => {
    shutdown('SIGTERM');
    process.exit(code ?? 0);
  });
}

main().catch((error) => {
  console.error('[dev] Failed to launch development servers:', error);
  process.exit(1);
});
