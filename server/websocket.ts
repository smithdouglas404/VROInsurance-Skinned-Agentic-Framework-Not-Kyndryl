import { WebSocketServer, WebSocket } from 'ws';
import { Server } from 'http';
import { log } from './log';
import { ALLIANZ_VRO_CONFIG_ID } from '@shared/vroAgent';

let wss: WebSocketServer | null = null;
const clients = new Set<WebSocket>();
const vroSubscriptions = new Map<WebSocket, string>();

export function setupWebSocket(server: Server) {
  // Share the HTTP server with Vite's HMR socket. A path-bound WebSocketServer
  // attached with `{ server, path }` rejects upgrades for every other path,
  // including Vite's `/vite-hmr`, before Vite can handle them.
  wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
    if (pathname !== '/ws' || !wss) return;

    wss.handleUpgrade(request, socket, head, (client) => {
      wss?.emit('connection', client, request);
    });
  });

  wss.on('connection', (ws) => {
    clients.add(ws);
    log('WebSocket client connected', 'websocket');

    ws.on('message', (message) => {
      try {
        const data = JSON.parse(message.toString());
        if (data.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong' }));
        } else if (data.type === 'subscribe_vro' && data.configId === ALLIANZ_VRO_CONFIG_ID) {
          // The current live Monday webhook mapping is explicitly scoped to the Allianz demo tenant.
          vroSubscriptions.set(ws, ALLIANZ_VRO_CONFIG_ID);
        }
      } catch (e) {
        log('Invalid WebSocket message received', 'websocket');
      }
    });

    ws.on('close', () => {
      clients.delete(ws);
      vroSubscriptions.delete(ws);
      log('WebSocket client disconnected', 'websocket');
    });

    ws.on('error', (error) => {
      log(`WebSocket error: ${error.message}`, 'websocket');
      clients.delete(ws);
      vroSubscriptions.delete(ws);
    });

    ws.send(JSON.stringify({ type: 'connected', message: 'Real-time notifications active' }));
  });

  log('WebSocket server initialized on /ws', 'websocket');
  return wss;
}

/** Sends only a tenant-scoped invalidation signal; no source values or notes travel over the socket. */
export function broadcastVroRefresh(
  configId: string,
  details?: { entityId?: string; entityType?: string; targetFields?: string[] },
) {
  if (!wss || configId !== ALLIANZ_VRO_CONFIG_ID) return;
  const payload = JSON.stringify({
    type: 'vro-value-updated',
    data: {
      configId,
      ...(details?.entityId ? { entityId: details.entityId } : {}),
      ...(details?.entityType ? { entityType: details.entityType } : {}),
      ...(details?.targetFields?.length ? { targetFields: details.targetFields } : {}),
    },
  });
  vroSubscriptions.forEach((subscribedConfig, client) => {
    if (subscribedConfig === configId && client.readyState === WebSocket.OPEN) client.send(payload);
  });
}

export function broadcastNotification(notification: {
  id: string;
  type: string;
  title: string;
  message: string;
  severity?: string;
  source?: string;
  sourceId?: string;
  actionUrl?: string;
  createdAt?: string;
}) {
  if (!wss) return;

  const payload = JSON.stringify({
    type: 'notification',
    data: notification
  });

  clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  });

  log(`Broadcast notification: ${notification.title}`, 'websocket');
}

export function broadcastCriticalAlert(alert: {
  id: string;
  title: string;
  message: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  projectName?: string;
  agentSource?: string;
}) {
  if (!wss) return;

  const payload = JSON.stringify({
    type: 'critical_alert',
    data: alert
  });

  clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  });

  log(`Broadcast critical alert: ${alert.title}`, 'websocket');
}

export function getConnectedClientCount(): number {
  return clients.size;
}
