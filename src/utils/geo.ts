import type { LatLngPoint, RouteStepInfo, TravelModeKey } from '../types';

const EARTH_RADIUS_M = 6371000;

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function haversineMeters(a: LatLngPoint, b: LatLngPoint): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function bearingDegrees(from: LatLngPoint, to: LatLngPoint): number {
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function offsetPoint(
  origin: LatLngPoint,
  distanceMeters: number,
  headingDeg: number
): LatLngPoint {
  const brng = toRad(headingDeg);
  const angDist = distanceMeters / EARTH_RADIUS_M;
  const lat1 = toRad(origin.lat);
  const lng1 = toRad(origin.lng);

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angDist) +
      Math.cos(lat1) * Math.sin(angDist) * Math.cos(brng)
  );
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(angDist) * Math.cos(lat1),
      Math.cos(angDist) - Math.sin(lat1) * Math.sin(lat2)
    );

  return { lat: toDeg(lat2), lng: toDeg(lng2) };
}

export function minDistanceToPolylineMeters(
  point: LatLngPoint,
  path: LatLngPoint[]
): number {
  if (path.length === 0) return Infinity;
  if (path.length === 1) return haversineMeters(point, path[0]);

  let minDist = Infinity;
  // Project locally onto equirectangular meters around `point` for fast accuracy
  const cosLat = Math.cos(toRad(point.lat));
  const mPerDegLat = 111320;
  const mPerDegLng = 111320 * cosLat;

  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    const ax = (a.lng - point.lng) * mPerDegLng;
    const ay = (a.lat - point.lat) * mPerDegLat;
    const bx = (b.lng - point.lng) * mPerDegLng;
    const by = (b.lat - point.lat) * mPerDegLat;
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    let t = 0;
    if (lenSq > 0.0001) {
      t = Math.max(0, Math.min(1, (-ax * dx - ay * dy) / lenSq));
    }
    const cx = ax + t * dx;
    const cy = ay + t * dy;
    const dist = Math.hypot(cx, cy);
    if (dist < minDist) minDist = dist;
  }
  return minDist;
}

export function findActiveStep(
  pos: LatLngPoint,
  steps: RouteStepInfo[],
  prevIndex = 0
): { stepIndex: number; distanceToStepEndMeters: number; remainingMeters: number } {
  if (steps.length === 0) {
    return { stepIndex: 0, distanceToStepEndMeters: 0, remainingMeters: 0 };
  }

  let bestIdx = Math.min(prevIndex, steps.length - 1);
  let bestDist = Infinity;

  // Prefer searching from prevIndex onward first so steps don't jump backward unexpectedly
  const startScan = Math.max(0, prevIndex - 1);
  for (let i = startScan; i < steps.length; i++) {
    const step = steps[i];
    const d =
      step.path.length > 0
        ? minDistanceToPolylineMeters(pos, step.path)
        : step.endLocation
          ? haversineMeters(pos, step.endLocation)
          : Infinity;
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }

  // If far from forward steps, scan the full route
  if (bestDist > 120) {
    for (let i = 0; i < startScan; i++) {
      const step = steps[i];
      const d =
        step.path.length > 0
          ? minDistanceToPolylineMeters(pos, step.path)
          : step.endLocation
            ? haversineMeters(pos, step.endLocation)
            : Infinity;
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
  }

  const active = steps[bestIdx];
  const distToEnd = active.endLocation
    ? haversineMeters(pos, active.endLocation)
    : active.distanceMeters;

  // Advance to next step once within 25m of end of current step
  if (distToEnd < 25 && bestIdx < steps.length - 1) {
    bestIdx += 1;
  }

  const currentStep = steps[bestIdx];
  const currentDistToEnd = currentStep.endLocation
    ? haversineMeters(pos, currentStep.endLocation)
    : currentStep.distanceMeters;

  let remaining = currentDistToEnd;
  for (let i = bestIdx + 1; i < steps.length; i++) {
    remaining += steps[i].distanceMeters;
  }

  return {
    stepIndex: bestIdx,
    distanceToStepEndMeters: Math.max(0, currentDistToEnd),
    remainingMeters: Math.max(0, remaining),
  };
}

export function formatDistance(meters: number | null | undefined): string {
  if (meters == null || !Number.isFinite(meters)) return '--';
  if (meters < 1000) return `${Math.round(meters / 10) * 10 || Math.round(meters)} m`;
  if (meters < 10000) return `${(meters / 1000).toFixed(1)} km`;
  return `${Math.round(meters / 1000)} km`;
}

export function formatDuration(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms)) return '--';
  const totalMins = Math.max(1, Math.round(ms / 60000));
  if (totalMins < 60) return `${totalMins} min`;
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins === 0 ? `${hours} hr` : `${hours} hr ${mins} min`;
}

export function formatSpeedKmh(mps: number | null | undefined): string {
  if (mps == null || !Number.isFinite(mps) || mps < 0.5) return '0 km/h';
  return `${Math.round(mps * 3.6)} km/h`;
}

export function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (diffSec < 10) return 'Live now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  return `${Math.round(diffMin / 60)}h ago`;
}

export function getTravelModeLabel(mode: TravelModeKey): string {
  switch (mode) {
    case 'TWO_WHEELER':
      return 'Bike';
    case 'BICYCLING':
      return 'Cycle';
    case 'WALKING':
      return 'Walk';
    case 'DRIVING':
    default:
      return 'Drive';
  }
}

export function toGoogleMapsTravelMode(mode: TravelModeKey): string {
  switch (mode) {
    case 'TWO_WHEELER':
      return 'two-wheeler';
    case 'BICYCLING':
      return 'bicycling';
    case 'WALKING':
      return 'walking';
    case 'DRIVING':
    default:
      return 'driving';
  }
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'RIDE-';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function sanitizeRoomCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
}
