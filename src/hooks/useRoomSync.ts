import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  RidePing,
  RiderState,
  SharedDestination,
  SyncStatus,
  TravelModeKey,
} from '../types';

interface UseRoomSyncOptions {
  roomId: string;
  onDestinationRemote?: (
    dest: SharedDestination | null,
    travelMode: TravelModeKey,
    updatedBy: string
  ) => void;
  onTravelModeRemote?: (mode: TravelModeKey, updatedBy: string) => void;
  onPingRemote?: (ping: RidePing) => void;
}

function getWebSocketUrl(roomId: string): string {
  const customBase = (import.meta.env.VITE_WS_URL as string | undefined)?.trim();
  if (customBase) {
    const sep = customBase.includes('?') ? '&' : '?';
    return `${customBase}${sep}room=${encodeURIComponent(roomId)}`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws?room=${encodeURIComponent(roomId)}`;
}

/**
 * Synchronizes riders, shared destination, travel mode, and quick ride pings
 * over WebSocket (with BroadcastChannel fallback for local multi-tab testing).
 */
export function useRoomSync({
  roomId,
  onDestinationRemote,
  onTravelModeRemote,
  onPingRemote,
}: UseRoomSyncOptions) {
  const [ridersMap, setRidersMap] = useState<Record<string, RiderState>>({});
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('connecting');
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [pings, setPings] = useState<RidePing[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const bcRef = useRef<BroadcastChannel | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const lastSelfRef = useRef<RiderState | null>(null);
  const unmountedRef = useRef(false);
  const connectedOnceRef = useRef(false);

  const onDestRef = useRef(onDestinationRemote);
  const onModeRef = useRef(onTravelModeRemote);
  const onPingRef = useRef(onPingRemote);

  useEffect(() => {
    onDestRef.current = onDestinationRemote;
    onModeRef.current = onTravelModeRemote;
    onPingRef.current = onPingRemote;
  });

  const handleIncomingMessage = useCallback((msg: Record<string, unknown>) => {
    const type = msg.type;
    if (type === 'room:state') {
      const next: Record<string, RiderState> = {};
      if (Array.isArray(msg.riders)) {
        for (const r of msg.riders as RiderState[]) {
          if (r && r.id) next[r.id] = r;
        }
      }
      setRidersMap(next);
      if (Array.isArray(msg.pings)) {
        setPings(msg.pings as RidePing[]);
      }
      if (msg.destination !== undefined) {
        const mode = (msg.travelMode as TravelModeKey) || 'DRIVING';
        onDestRef.current?.(
          msg.destination as SharedDestination | null,
          mode,
          (msg.destination as SharedDestination | null)?.sharedByName || 'Group'
        );
      }
      return;
    }

    if (type === 'rider:upsert') {
      const rider = msg.rider as RiderState | undefined;
      if (!rider || !rider.id) return;
      setRidersMap((prev) => ({ ...prev, [rider.id]: rider }));
      return;
    }

    if (type === 'rider:remove') {
      const riderId = msg.riderId as string | undefined;
      if (!riderId) return;
      setRidersMap((prev) => {
        if (!(riderId in prev)) return prev;
        const copy = { ...prev };
        delete copy[riderId];
        return copy;
      });
      return;
    }

    if (type === 'destination:updated') {
      onDestRef.current?.(
        (msg.destination as SharedDestination | null) ?? null,
        (msg.travelMode as TravelModeKey) || 'DRIVING',
        (msg.updatedBy as string) || 'Rider'
      );
      return;
    }

    if (type === 'travelMode:updated') {
      onModeRef.current?.(
        (msg.travelMode as TravelModeKey) || 'DRIVING',
        (msg.updatedBy as string) || 'Rider'
      );
      return;
    }

    if (type === 'pong') {
      if (typeof msg.clientTs === 'number') {
        const rtt = Math.max(1, Date.now() - msg.clientTs);
        setLatencyMs(rtt);
      }
      return;
    }

    if (type === 'ride:ping') {
      const ping = msg.ping as RidePing | undefined;
      if (!ping) return;
      setPings((prev) => [...prev.slice(-19), ping]);
      onPingRef.current?.(ping);
    }
  }, []);

  useEffect(() => {
    unmountedRef.current = false;
    setRidersMap({});
    setPings([]);
    setSyncStatus('connecting');

    // Local cross-tab channel so testing two tabs works even without backend
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(`ridesync-room-${roomId}`);
      bcRef.current = bc;
      bc.onmessage = (ev) => {
        if (wsRef.current?.readyState === WebSocket.OPEN) return;
        if (ev.data && typeof ev.data === 'object') {
          handleIncomingMessage(ev.data as Record<string, unknown>);
        }
      };
    }

    let retryAttempt = 0;

    function connect() {
      if (unmountedRef.current) return;
      let ws: WebSocket;
      try {
        ws = new WebSocket(getWebSocketUrl(roomId));
      } catch {
        setSyncStatus('local');
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmountedRef.current) {
          ws.close();
          return;
        }
        retryAttempt = 0;
        connectedOnceRef.current = true;
        setSyncStatus('live');
        ws.send(JSON.stringify({ type: 'ping', clientTs: Date.now() }));
        if (lastSelfRef.current) {
          ws.send(JSON.stringify({ type: 'rider:join', rider: lastSelfRef.current }));
        }
      };

      ws.onmessage = (event) => {
        try {
          const parsed = JSON.parse(String(event.data));
          if (parsed && typeof parsed === 'object') {
            handleIncomingMessage(parsed as Record<string, unknown>);
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (unmountedRef.current) return;
        if (!connectedOnceRef.current && retryAttempt >= 2) {
          setSyncStatus('local');
        } else {
          setSyncStatus('reconnecting');
        }
        retryAttempt += 1;
        const delay = Math.min(8000, 1200 * retryAttempt);
        reconnectTimerRef.current = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        // Close event handles state & reconnect
      };
    }

    connect();

    const keepAlive = window.setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'ping', clientTs: Date.now() }));
      }
    }, 5000);

    return () => {
      unmountedRef.current = true;
      window.clearInterval(keepAlive);
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      if (bcRef.current) {
        bcRef.current.close();
        bcRef.current = null;
      }
    };
  }, [roomId, handleIncomingMessage]);

  const sendRaw = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
      return;
    }
    if (bcRef.current) {
      if (payload.type === 'rider:join' || payload.type === 'rider:update') {
        bcRef.current.postMessage({ type: 'rider:upsert', rider: payload.rider });
      } else if (payload.type === 'destination:set') {
        bcRef.current.postMessage({
          type: 'destination:updated',
          destination: payload.destination,
          travelMode: payload.travelMode,
          updatedBy: payload.updatedBy,
        });
      } else if (payload.type === 'travelMode:set') {
        bcRef.current.postMessage({
          type: 'travelMode:updated',
          travelMode: payload.travelMode,
          updatedBy: payload.updatedBy,
        });
      } else if (payload.type === 'ride:ping') {
        bcRef.current.postMessage({
          type: 'ride:ping',
          ping: {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            ...payload,
            createdAt: Date.now(),
          },
        });
      }
    }
  }, []);

  const publishRider = useCallback(
    (rider: RiderState) => {
      lastSelfRef.current = rider;
      sendRaw({ type: 'rider:update', rider });
    },
    [sendRaw]
  );

  const publishDestination = useCallback(
    (dest: SharedDestination | null, travelMode: TravelModeKey, updatedBy: string) => {
      sendRaw({
        type: 'destination:set',
        destination: dest,
        travelMode,
        updatedBy,
      });
    },
    [sendRaw]
  );

  const publishTravelMode = useCallback(
    (travelMode: TravelModeKey, updatedBy: string) => {
      sendRaw({ type: 'travelMode:set', travelMode, updatedBy });
    },
    [sendRaw]
  );

  const publishPing = useCallback(
    (ping: {
      riderId: string;
      riderName: string;
      riderIcon: string;
      riderColor: string;
      kind: string;
      message: string;
      lat: number | null;
      lng: number | null;
    }) => {
      const localPing: RidePing = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ...ping,
        createdAt: Date.now(),
      };
      if (wsRef.current?.readyState !== WebSocket.OPEN) {
        setPings((prev) => [...prev.slice(-19), localPing]);
        onPingRef.current?.(localPing);
      }
      sendRaw({ type: 'ride:ping', ...ping });
    },
    [sendRaw]
  );

  return {
    ridersMap,
    syncStatus,
    latencyMs,
    pings,
    publishRider,
    publishDestination,
    publishTravelMode,
    publishPing,
  };
}
