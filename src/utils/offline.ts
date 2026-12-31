import type {
  ComputedRouteSummary,
  LatLngPoint,
  RiderState,
  SavedOfflineRoute,
  SharedDestination,
  TravelModeKey,
} from '../types';

const ROUTES_STORAGE_KEY = 'ridesync_offline_routes_v1';
const LAST_RIDERS_KEY = 'ridesync_last_riders_v1';
const THIRTY_DAYS_MS = 1000 * 60 * 60 * 24 * 30;

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadSavedRoutes(): SavedOfflineRoute[] {
  const now = Date.now();
  const raw = readStorage<SavedOfflineRoute[]>(ROUTES_STORAGE_KEY, []);
  const valid = Array.isArray(raw)
    ? raw.filter((r) => r && typeof r.id === 'string' && r.expiresAt > now)
    : [];
  if (valid.length !== raw.length) {
    writeStorage(ROUTES_STORAGE_KEY, valid);
  }
  return valid.sort((a, b) => b.savedAt - a.savedAt);
}

/** Downsamples very dense polylines slightly so routes fit comfortably in local storage */
function compactPath(path: LatLngPoint[], maxPoints = 400): LatLngPoint[] {
  if (path.length <= maxPoints) return path;
  const step = Math.ceil(path.length / maxPoints);
  const out: LatLngPoint[] = [];
  for (let i = 0; i < path.length; i += step) {
    out.push(path[i]);
  }
  const last = path[path.length - 1];
  if (out[out.length - 1] !== last) out.push(last);
  return out;
}

export function saveOfflineRoute(params: {
  roomId: string;
  destination: SharedDestination;
  origin: LatLngPoint | null;
  travelMode: TravelModeKey;
  routeSummary: ComputedRouteSummary | null;
}): SavedOfflineRoute | null {
  const now = Date.now();
  const route: SavedOfflineRoute = {
    id: `rt-${now}-${Math.random().toString(36).slice(2, 6)}`,
    roomId: params.roomId,
    title: params.destination.name,
    destination: params.destination,
    origin: params.origin,
    travelMode: params.travelMode,
    distanceMeters: params.routeSummary?.distanceMeters ?? 0,
    durationMillis: params.routeSummary?.durationMillis ?? 0,
    path: params.routeSummary ? compactPath(params.routeSummary.path) : [],
    steps: (params.routeSummary?.steps ?? []).map((s) => ({
      ...s,
      path: compactPath(s.path, 35),
    })),
    savedAt: now,
    expiresAt: now + THIRTY_DAYS_MS,
  };

  const existing = loadSavedRoutes();
  const next = [route, ...existing].slice(0, 15);
  return writeStorage(ROUTES_STORAGE_KEY, next) ? route : null;
}

export function deleteOfflineRoute(id: string): SavedOfflineRoute[] {
  const next = loadSavedRoutes().filter((r) => r.id !== id);
  writeStorage(ROUTES_STORAGE_KEY, next);
  return next;
}

export function importOfflineRouteJson(jsonText: string): SavedOfflineRoute | null {
  try {
    const parsed = JSON.parse(jsonText) as Partial<SavedOfflineRoute>;
    if (
      !parsed ||
      !parsed.destination ||
      typeof parsed.destination.lat !== 'number' ||
      typeof parsed.destination.lng !== 'number'
    ) {
      return null;
    }
    const now = Date.now();
    const route: SavedOfflineRoute = {
      id: `rt-${now}-${Math.random().toString(36).slice(2, 6)}`,
      roomId: typeof parsed.roomId === 'string' ? parsed.roomId : 'OFFLINE',
      title:
        typeof parsed.title === 'string'
          ? parsed.title
          : parsed.destination.name || 'Imported Route',
      destination: parsed.destination,
      origin: parsed.origin ?? null,
      travelMode:
        parsed.travelMode === 'TWO_WHEELER' ||
        parsed.travelMode === 'BICYCLING' ||
        parsed.travelMode === 'WALKING'
          ? parsed.travelMode
          : 'DRIVING',
      distanceMeters: Number(parsed.distanceMeters) || 0,
      durationMillis: Number(parsed.durationMillis) || 0,
      path: Array.isArray(parsed.path) ? compactPath(parsed.path) : [],
      steps: Array.isArray(parsed.steps) ? parsed.steps : [],
      savedAt: now,
      expiresAt: now + THIRTY_DAYS_MS,
    };
    const next = [route, ...loadSavedRoutes()].slice(0, 15);
    return writeStorage(ROUTES_STORAGE_KEY, next) ? route : null;
  } catch {
    return null;
  }
}

export function triggerFileDownload(
  filename: string,
  content: string,
  mimeType = 'application/octet-stream'
) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadRouteAsJson(route: SavedOfflineRoute) {
  const safeName = route.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'route';
  triggerFileDownload(
    `ridesync-${safeName}.ridesync.json`,
    JSON.stringify(route, null, 2),
    'application/json'
  );
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function downloadRouteAsGpx(route: SavedOfflineRoute) {
  const safeName = route.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'route';
  const pts =
    route.path.length > 0
      ? route.path
      : [
          ...(route.origin ? [route.origin] : []),
          { lat: route.destination.lat, lng: route.destination.lng },
        ];
  const trkpts = pts
    .map((p) => `      <trkpt lat="${p.lat.toFixed(6)}" lon="${p.lng.toFixed(6)}"></trkpt>`)
    .join('\n');
  const gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="RideSync" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${escapeXml(route.title)}</name>
    <time>${new Date(route.savedAt).toISOString()}</time>
  </metadata>
  <wpt lat="${route.destination.lat.toFixed(6)}" lon="${route.destination.lng.toFixed(6)}">
    <name>${escapeXml(route.destination.name)}</name>
  </wpt>
  <trk>
    <name>${escapeXml(route.title)}</name>
    <trkseg>
${trkpts}
    </trkseg>
  </trk>
</gpx>`;
  triggerFileDownload(`ridesync-${safeName}.gpx`, gpx, 'application/gpx+xml');
}

export function saveLastKnownRiders(riders: RiderState[]) {
  const filtered = riders
    .filter((r) => !r.isSimulated && r.lat !== null && r.lng !== null)
    .slice(0, 30);
  if (filtered.length > 0) {
    writeStorage(LAST_RIDERS_KEY, { savedAt: Date.now(), riders: filtered });
  }
}

export function loadLastKnownRiders(): RiderState[] {
  const data = readStorage<{ savedAt: number; riders: RiderState[] } | null>(
    LAST_RIDERS_KEY,
    null
  );
  if (!data || !Array.isArray(data.riders)) return [];
  // Keep only recent last-known positions (24h)
  if (Date.now() - data.savedAt > 1000 * 60 * 60 * 24) return [];
  return data.riders.map((r) => ({ ...r, online: false }));
}
