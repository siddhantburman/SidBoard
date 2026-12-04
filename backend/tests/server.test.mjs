import assert from 'node:assert/strict';
import {after, before, describe, it} from 'node:test';
import app from '../src/app.js';
import {getAllowedOrigins, getClientUrl, validateEnv} from '../src/config/env.js';

describe('Backend Environment & Express API', () => {
  let server;
  let baseUrl;

  before(async () => {
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const address = server.address();
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });

  it('validates environment configuration without MongoDB or JWT requirements', () => {
    const result = validateEnv();
    assert.equal(result.valid, true);
    assert.deepEqual(result.missing, []);
    assert.ok(Number.isInteger(result.port) && result.port > 0);
    assert.ok(typeof getClientUrl() === 'string' && getClientUrl().length > 0);
    assert.ok(Array.isArray(getAllowedOrigins()) && getAllowedOrigins().length > 0);
  });

  it('returns 200 OK on GET /api/health', async () => {
    const response = await fetch(`${baseUrl}/api/health`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.service, 'SidBoard API');
    assert.ok(typeof body.timestamp === 'string');
  });

  it('returns 404 NOT_FOUND on unknown /api routes', async () => {
    const response = await fetch(`${baseUrl}/api/nonexistent-endpoint`);
    assert.equal(response.status, 404);
    const body = await response.json();
    assert.equal(body.code, 'NOT_FOUND');
  });

  it('enforces CORS policy for allowed vs disallowed origins', async () => {
    const allowedOrigin = getAllowedOrigins()[0];
    const allowedRes = await fetch(`${baseUrl}/api/health`, {
      headers: {Origin: allowedOrigin},
    });
    assert.equal(allowedRes.status, 200);
    assert.equal(
      allowedRes.headers.get('access-control-allow-origin'),
      allowedOrigin
    );

    const blockedRes = await fetch(`${baseUrl}/api/health`, {
      headers: {Origin: 'https://evil.example.invalid'},
    });
    assert.equal(blockedRes.status, 403);
    const blockedBody = await blockedRes.json();
    assert.equal(blockedBody.code, 'CORS_FORBIDDEN');
  });
});
