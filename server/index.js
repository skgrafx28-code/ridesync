import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PORT = Number(process.env.PORT || 3001);

const ROOM_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours after last activity
const STALE_RIDER_MS = 1000 * 60 * 10; // Hide inactive riders after 10 min

const app = express();
app.use(express.json({ limit: '64kb' }));

/**
 * In-memory ephemeral room registry (no persistent storage of map/location data).
 * Map<roomId, {
 *   id: string,
 *   createdAt: number,
 *   updatedAt: number,
 *   riders: Map<riderId, RiderState>,
 *   destination: SharedDestination | null,
 *   travelMode: string,
 *   pings: RidePing[],
 *   clients: Set<WebSocket>
 * }>
 */
const rooms = new Map();

function sanitizeRoomId(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
}

function sanitizeText(raw, maxLen = 64) {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, maxLen);
}

function isValidCoord(lat, lng) {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function getOrCreateRoom(roomId) {
  const id = sanitizeRoomId(roomId);
  if (!id) return null;
  let room = rooms.get(id);
  if (!room) {
    const now = Date.now();
    room = {
      id,
      createdAt: now,
      updatedAt: now,
      riders: new Map(),
      destination: null,
      travelMode: 'DRIVING',
      pings: [],
      clients: new Set(),
    };
    rooms.set(id, room);
  }
  return room;
}

function serializeRoom(room) {
  const now = Date.now();
  const riders = [];
  for (const r of room.riders.values()) {
    if (now - r.updatedAt <= STALE_RIDER_MS) {
      riders.push(r);
    }
  }
  return {
    roomId: room.id,
    riders,
    destination: room.destination,
    travelMode: room.travelMode,
    pings: room.pings.slice(-15),
    serverTime: now,
  };
}

function broadcast(room, payload, excludeWs = null) {
  const msg = JSON.stringify(payload);
  for (const client of room.clients) {
    if (client !== excludeWs && client.readyState === WebSocket.OPEN) {
      client.send(msg);
    }
  }
}

// REST endpoints
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    rooms: rooms.size,
    uptimeSeconds: Math.round(process.uptime()),
  });
});

app.get('/api/room/:roomId', (req, res) => {
  const id = sanitizeRoomId(req.params.roomId);
  if (!id) {
    return res.status(400).json({ error: 'Invalid room ID' });
  }
  const room = rooms.get(id);
  if (!room) {
    return res.json({
      roomId: id,
      riders: [],
      destination: null,
      travelMode: 'DRIVING',
      pings: [],
      serverTime: Date.now(),
    });
  }
  res.json(serializeRoom(room));
});

// Serve static production build when available
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  // Express 5 catch-all route syntax for SPA navigation
  app.get('/{*splat}', (req, res) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/ws')) {
      return res.status(404).end();
    }
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res.send(
      'RideSync WebSocket server is running. Start the frontend with "npm run dev" or build with "npm run build".'
    );
  });
}

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws', perMessageDeflate: false });

wss.on('connection', (ws, req) => {
  const url = new URL(req.url || '/ws', `http://${req.headers.host || 'localhost'}`);
  const roomId = sanitizeRoomId(url.searchParams.get('room') || '');
  if (!roomId) {
    ws.close(1008, 'Missing room ID');
    return;
  }

  const room = getOrCreateRoom(roomId);
  room.clients.add(ws);
  ws.roomId = roomId;
  ws.riderId = null;
  ws.isAlive = true;

  // Send immediate room snapshot to newly connected client
  ws.send(JSON.stringify({ type: 'room:state', ...serializeRoom(room) }));

  ws.on('pong', () => {
    ws.isAlive = true;
  });

  ws.on('message', (rawData) => {
    let msg;
    try {
      msg = JSON.parse(rawData.toString());
    } catch {
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;

    const now = Date.now();
    room.updatedAt = now;

    if (msg.type === 'rider:join' || msg.type === 'rider:update') {
      const rider = msg.rider;
      if (!rider || typeof rider.id !== 'string') return;
      const id = sanitizeText(rider.id, 48);
      if (!id) return;

      ws.riderId = id;
      const existing = room.riders.get(id) || {};
      const hasCoords = isValidCoord(rider.lat, rider.lng);

      const nextRider = {
        id,
        name: sanitizeText(rider.name || existing.name || 'Rider', 32),
        icon: sanitizeText(rider.icon || existing.icon || '🏍️', 8),
        color: sanitizeText(rider.color || existing.color || '#38bdf8', 16),
        lat: hasCoords ? rider.lat : existing.lat ?? null,
        lng: hasCoords ? rider.lng : existing.lng ?? null,
        heading:
          typeof rider.heading === 'number' && Number.isFinite(rider.heading)
            ? rider.heading
            : existing.heading ?? null,
        speed:
          typeof rider.speed === 'number' && Number.isFinite(rider.speed)
            ? Math.max(0, rider.speed)
            : existing.speed ?? null,
        accuracy:
          typeof rider.accuracy === 'number' && Number.isFinite(rider.accuracy)
            ? Math.max(0, rider.accuracy)
            : existing.accuracy ?? null,
        isNavigating:
          typeof rider.isNavigating === 'boolean'
            ? rider.isNavigating
            : Boolean(existing.isNavigating),
        sharingLocation:
          typeof rider.sharingLocation === 'boolean'
            ? rider.sharingLocation
            : existing.sharingLocation ?? true,
        status: sanitizeText(rider.status || existing.status || '', 48),
        distanceToDestMeters:
          typeof rider.distanceToDestMeters === 'number' &&
          Number.isFinite(rider.distanceToDestMeters)
            ? rider.distanceToDestMeters
            : existing.distanceToDestMeters ?? null,
        etaSeconds:
          typeof rider.etaSeconds === 'number' && Number.isFinite(rider.etaSeconds)
            ? rider.etaSeconds
            : existing.etaSeconds ?? null,
        online: true,
        updatedAt: now,
      };

      room.riders.set(id, nextRider);
      broadcast(room, { type: 'rider:upsert', rider: nextRider });
      return;
    }

    if (msg.type === 'rider:leave') {
      const id = sanitizeText(msg.riderId || ws.riderId || '', 48);
      if (id && room.riders.has(id)) {
        room.riders.delete(id);
        broadcast(room, { type: 'rider:remove', riderId: id });
      }
      return;
    }

    if (msg.type === 'destination:set') {
      const dest = msg.destination;
      if (dest === null) {
        room.destination = null;
        broadcast(room, {
          type: 'destination:updated',
          destination: null,
          travelMode: room.travelMode,
          updatedBy: sanitizeText(msg.updatedBy || 'Rider', 32),
          updatedAt: now,
        });
        return;
      }
      if (!dest || !isValidCoord(dest.lat, dest.lng)) return;

      const allowedModes = new Set(['DRIVING', 'TWO_WHEELER', 'BICYCLING', 'WALKING']);
      const mode = allowedModes.has(msg.travelMode) ? msg.travelMode : room.travelMode;
      room.travelMode = mode;

      room.destination = {
        name: sanitizeText(dest.name || 'Pinned Destination', 100),
        address: sanitizeText(dest.address || '', 180),
        lat: dest.lat,
        lng: dest.lng,
        placeId: sanitizeText(dest.placeId || '', 160) || undefined,
        sharedByName: sanitizeText(dest.sharedByName || msg.updatedBy || 'Rider', 32),
        sharedByIcon: sanitizeText(dest.sharedByIcon || '📍', 8),
        sharedById: sanitizeText(dest.sharedById || ws.riderId || '', 48),
        sharedAt: now,
      };

      broadcast(room, {
        type: 'destination:updated',
        destination: room.destination,
        travelMode: room.travelMode,
        updatedBy: room.destination.sharedByName,
        updatedAt: now,
      });
      return;
    }

    if (msg.type === 'travelMode:set') {
      const allowedModes = new Set(['DRIVING', 'TWO_WHEELER', 'BICYCLING', 'WALKING']);
      if (!allowedModes.has(msg.travelMode)) return;
      room.travelMode = msg.travelMode;
      broadcast(room, {
        type: 'travelMode:updated',
        travelMode: room.travelMode,
        updatedBy: sanitizeText(msg.updatedBy || 'Rider', 32),
      });
      return;
    }

    if (msg.type === 'ride:ping') {
      const ping = {
        id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
        riderId: sanitizeText(msg.riderId || ws.riderId || '', 48),
        riderName: sanitizeText(msg.riderName || 'Rider', 32),
        riderIcon: sanitizeText(msg.riderIcon || '📣', 8),
        riderColor: sanitizeText(msg.riderColor || '#38bdf8', 16),
        kind: sanitizeText(msg.kind || 'status', 24),
        message: sanitizeText(msg.message || 'Check in!', 140),
        lat: isValidCoord(msg.lat, msg.lng) ? msg.lat : null,
        lng: isValidCoord(msg.lat, msg.lng) ? msg.lng : null,
        createdAt: now,
      };
      room.pings.push(ping);
      if (room.pings.length > 30) {
        room.pings = room.pings.slice(-30);
      }
      broadcast(room, { type: 'ride:ping', ping });
      return;
    }

    if (msg.type === 'ping') {
      ws.send(JSON.stringify({ type: 'pong', t: now, clientTs: msg.clientTs ?? null }));
    }
  });

  ws.on('close', () => {
    room.clients.delete(ws);
    if (ws.riderId && room.riders.has(ws.riderId)) {
      const existing = room.riders.get(ws.riderId);
      const updated = { ...existing, online: false, updatedAt: Date.now() };
      room.riders.set(ws.riderId, updated);
      broadcast(room, { type: 'rider:upsert', rider: updated });
    }
    room.updatedAt = Date.now();
  });
});

// Keep-alive heartbeat & stale room cleanup
const heartbeatInterval = setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }

  const now = Date.now();
  for (const [id, room] of rooms.entries()) {
    if (room.clients.size === 0 && now - room.updatedAt > ROOM_TTL_MS) {
      rooms.delete(id);
      continue;
    }
    for (const [riderId, rider] of room.riders.entries()) {
      if (!rider.online && now - rider.updatedAt > STALE_RIDER_MS) {
        room.riders.delete(riderId);
        broadcast(room, { type: 'rider:remove', riderId });
      }
    }
  }
}, 30000);

wss.on('close', () => {
  clearInterval(heartbeatInterval);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`RideSync server listening on http://0.0.0.0:${PORT}`);
  console.log(`WebSocket endpoint ready at ws://localhost:${PORT}/ws?room=DEMO`);
});
