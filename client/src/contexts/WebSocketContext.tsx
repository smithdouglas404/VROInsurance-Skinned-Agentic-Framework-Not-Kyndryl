import { createContext, useContext, useEffect, useRef, useState, useCallback, ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { shouldInvalidateVroQuery, isVroQueryKey } from '@/lib/vroQueryInvalidation';
import { toast } from 'sonner';

type WebSocketMessage = {
  type: string;
  data?: any;
  message?: string;
};

interface WebSocketContextType {
  isConnected: boolean;
  lastMessage: WebSocketMessage | null;
  sendMessage: (message: object) => void;
}

const WebSocketContext = createContext<WebSocketContextType>({
  isConnected: false,
  lastMessage: null,
  sendMessage: () => {},
});

export function useWebSocketContext() {
  return useContext(WebSocketContext);
}

export function WebSocketProvider({ children }: { children: ReactNode }) {
  const [isConnected, setIsConnected] = useState(false);
  const [lastMessage, setLastMessage] = useState<WebSocketMessage | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const heartbeatIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectAttempts = useRef(0);
  const isClosingRef = useRef(false);
  const hasConnectedRef = useRef(false);
  const queryClient = useQueryClient();

  const startHeartbeat = useCallback(() => {
    if (heartbeatIntervalRef.current) {
      clearInterval(heartbeatIntervalRef.current);
    }
    heartbeatIntervalRef.current = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'ping' }));
      }
    }, 25000);
  }, []);

  const stopHeartbeat = useCallback(() => {
    if (heartbeatIntervalRef.current) {
      clearInterval(heartbeatIntervalRef.current);
      heartbeatIntervalRef.current = null;
    }
  }, []);

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;
    isClosingRef.current = false;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);

    ws.onopen = () => {
      setIsConnected(true);
      reconnectAttempts.current = 0;
      startHeartbeat();
      // Reconnect catch-up: while the socket was down we may have missed
      // tenant-scoped VRO refreshes. Refetch ONLY the VRO queries (each refetch
      // is tenant-scoped by its own key) rather than a blanket invalidation, and
      // only on a re-open — the initial connect's queries are already fresh.
      if (hasConnectedRef.current) {
        queryClient.invalidateQueries({ predicate: query => isVroQueryKey(query.queryKey) });
      }
      hasConnectedRef.current = true;
      console.log('[WebSocket] Connected to real-time notifications');
    };

    ws.onmessage = (event) => {
      try {
        const message: WebSocketMessage = JSON.parse(event.data);

        if (message.type === 'pong') {
          return;
        }

        setLastMessage(message);

        if (message.type === 'notification') {
          queryClient.invalidateQueries({ queryKey: ['notifications'] });
          
          if (message.data?.severity === 'critical' || message.data?.severity === 'high') {
            toast.error(message.data.title, {
              description: message.data.message,
              duration: 8000,
            });
          } else {
            toast.info(message.data.title, {
              description: message.data.message,
              duration: 5000,
            });
          }
        }

        if (message.type === 'critical_alert') {
          queryClient.invalidateQueries({ queryKey: ['notifications'] });
          queryClient.invalidateQueries({ queryKey: ['interventions'] });
          
          toast.error(`🚨 ${message.data.title}`, {
            description: message.data.message,
            duration: 10000,
            action: message.data.projectName ? {
              label: 'View',
              onClick: () => {
                window.location.href = '/dashboard';
              }
            } : undefined,
          });
        }

        if ((message.type === 'vro-value-updated' || message.type === 'vro_refresh') && typeof message.data?.configId === 'string') {
          const configId = message.data.configId;
          queryClient.invalidateQueries({
            predicate: query => shouldInvalidateVroQuery(query.queryKey, {
              configId,
              ...(typeof message.data?.entityId === 'string' ? { entityId: message.data.entityId } : {}),
              ...(typeof message.data?.entityType === 'string' ? { entityType: message.data.entityType } : {}),
              ...(Array.isArray(message.data?.targetFields)
                ? { targetFields: message.data.targetFields.filter((field: unknown): field is string => typeof field === 'string') }
                : {}),
            }),
          });
        }
      } catch (e) {
        console.error('[WebSocket] Failed to parse message:', e);
      }
    };

    ws.onclose = () => {
      setIsConnected(false);
      stopHeartbeat();

      if (isClosingRef.current) {
        return;
      }

      console.log('[WebSocket] Disconnected, attempting reconnect...');
      
      const backoffDelay = Math.min(1000 * Math.pow(2, reconnectAttempts.current), 30000);
      reconnectAttempts.current += 1;
      
      reconnectTimeoutRef.current = setTimeout(() => {
        connect();
      }, backoffDelay);
    };

    ws.onerror = (error) => {
      console.error('[WebSocket] Error:', error);
    };

    wsRef.current = ws;
  }, [queryClient, startHeartbeat, stopHeartbeat]);

  useEffect(() => {
    connect();

    return () => {
      isClosingRef.current = true;
      stopHeartbeat();
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [connect, stopHeartbeat]);

  const sendMessage = useCallback((message: object) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
    }
  }, []);

  return (
    <WebSocketContext.Provider value={{ isConnected, lastMessage, sendMessage }}>
      {children}
    </WebSocketContext.Provider>
  );
}
