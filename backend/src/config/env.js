import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '../..');
const workspaceRoot = path.resolve(backendRoot, '..');

// Load backend/.env first, then fallback to root .env without overriding existing env vars
const backendEnvPath = path.join(backendRoot, '.env');
const rootEnvPath = path.join(workspaceRoot, '.env');

if (fs.existsSync(backendEnvPath)) {
  dotenv.config({path: backendEnvPath});
}
if (fs.existsSync(rootEnvPath)) {
  dotenv.config({path: rootEnvPath});
}

export function getClientUrl() {
  return (
    process.env.CLIENT_URL?.trim() ||
    process.env.APP_URL?.trim() ||
    'http://localhost:5173'
  );
}

export function getAllowedOrigins() {
  const isProd = process.env.NODE_ENV === 'production';
  const rawSources = [
    process.env.CLIENT_URL,
    process.env.ALLOWED_ORIGINS,
    process.env.APP_URL,
    ...(isProd
      ? []
      : [
          'http://localhost:3000',
          'http://localhost:5173',
          'http://127.0.0.1:3000',
          'http://127.0.0.1:5173',
        ]),
  ];

  const candidates = rawSources
    .filter(Boolean)
    .flatMap((entry) => String(entry).split(','))
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  return [...new Set(candidates)];
}

export function validateEnv() {
  const warnings = [];
  const isProd = process.env.NODE_ENV === 'production';

  const port = Number(process.env.PORT || 5000);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    warnings.push('PORT must be a valid TCP port (1-65535); defaulting to 5000.');
  }

  if (isProd) {
    const clientUrl = process.env.CLIENT_URL?.trim().toLowerCase() || '';
    if (
      clientUrl &&
      (clientUrl.includes('localhost') || clientUrl.includes('127.0.0.1'))
    ) {
      warnings.push(
        'CLIENT_URL points to localhost while NODE_ENV=production. Set CLIENT_URL to your deployed HTTPS frontend URL.'
      );
    }
  }

  return {
    valid: warnings.length === 0,
    missing: [],
    warnings,
    port: Number.isInteger(port) && port > 0 && port <= 65535 ? port : 5000,
    nodeEnv: process.env.NODE_ENV || 'development',
    clientUrl: getClientUrl(),
  };
}
