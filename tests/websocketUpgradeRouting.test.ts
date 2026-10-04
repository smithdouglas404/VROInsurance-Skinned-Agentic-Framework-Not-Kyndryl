import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import WebSocket, { WebSocketServer } from 'ws';
import { setupWebSocket } from '../server/websocket.ts';

test('the notification socket leaves Vite HMR upgrades available on the same server', async () => {
  const httpServer = createServer();
  const notificationServer = setupWebSocket(httpServer);
  const hmrServer = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    if (new URL(request.url ?? '/', 'http://localhost').pathname !== '/vite-hmr') return;
    hmrServer.handleUpgrade(request, socket, head, client => {
      hmrServer.emit('connection', client, request);
    });
  });

  await new Promise<void>((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(0, '127.0.0.1', resolve);
  });

  const { port } = httpServer.address() as AddressInfo;
  const hmrClient = new WebSocket(`ws://127.0.0.1:${port}/vite-hmr`, 'vite-hmr');

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('HMR websocket did not open')), 3000);
      hmrClient.once('open', () => {
        clearTimeout(timeout);
        resolve();
      });
      hmrClient.once('error', error => {
        clearTimeout(timeout);
        reject(error);
      });
    });
    assert.equal(hmrClient.readyState, WebSocket.OPEN);
  } finally {
    hmrClient.terminate();
    await Promise.all([
      new Promise<void>(resolve => notificationServer.close(() => resolve())),
      new Promise<void>(resolve => hmrServer.close(() => resolve())),
      new Promise<void>(resolve => httpServer.close(() => resolve())),
    ]);
  }
});