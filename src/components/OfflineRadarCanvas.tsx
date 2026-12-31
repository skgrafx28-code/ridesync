import { useMemo } from 'react';
import { KeyRound, Navigation, WifiOff } from 'lucide-react';
import type { ComputedRouteSummary, LatLngPoint, RiderState, SharedDestination } from '../types';
import { bearingDegrees, formatDistance, haversineMeters } from '../utils/geo';

interface OfflineRadarCanvasProps {
  riders: RiderState[];
  selfId: string;
  selfPosition: LatLngPoint | null;
  destination: SharedDestination | null;
  routeSummary: ComputedRouteSummary | null;
  isDemoPreview: boolean;
  pinModeActive: boolean;
  onOpenApiKey?: () => void;
  onFocusRider: (rider: RiderState) => void;
  onMapClickPickDestination: (pt: LatLngPoint) => void;
}

const VIEW_W = 800;
const VIEW_H = 560;
const PAD_X = 128;
const PAD_Y = 82;

/**
 * Interactive vector GPS radar & offline route canvas (Black, Ash & Red theme).
 * Works with zero internet signal (hill stations!) and powers the instant
 * no-key Live Demo preview so riders can test navigation & friend visibility anywhere.
 */
export function OfflineRadarCanvas({
  riders,
  selfId,
  selfPosition,
  destination,
  routeSummary,
  isDemoPreview,
  pinModeActive,
  onOpenApiKey,
  onFocusRider,
  onMapClickPickDestination,
}: OfflineRadarCanvasProps) {
  const layout = useMemo(() => {
    const pts: LatLngPoint[] = [];
    if (selfPosition) pts.push(selfPosition);
    if (destination) pts.push({ lat: destination.lat, lng: destination.lng });
    if (routeSummary?.path) pts.push(...routeSummary.path);
    for (const r of riders) {
      if (r.lat !== null && r.lng !== null) pts.push({ lat: r.lat, lng: r.lng });
    }

    if (pts.length === 0) pts.push({ lat: 0, lng: 0 });

    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLng = Infinity;
    let maxLng = -Infinity;
    for (const p of pts) {
      if (p.lat < minLat) minLat = p.lat;
      if (p.lat > maxLat) maxLat = p.lat;
      if (p.lng < minLng) minLng = p.lng;
      if (p.lng > maxLng) maxLng = p.lng;
    }

    const midLat = (minLat + maxLat) / 2;
    const midLng = (minLng + maxLng) / 2;
    const spanLat = Math.max(maxLat - minLat, 0.008);
    const spanLng = Math.max(maxLng - minLng, 0.008);
    const cosLat = Math.max(0.2, Math.cos((midLat * Math.PI) / 180));
    const scaleX = (VIEW_W - PAD_X * 2) / (spanLng * cosLat);
    const scaleY = (VIEW_H - PAD_Y * 2) / spanLat;
    const scale = Math.min(scaleX, scaleY);

    const project = (pt: LatLngPoint) => ({
      x: VIEW_W / 2 + (pt.lng - midLng) * cosLat * scale,
      y: VIEW_H / 2 - (pt.lat - midLat) * scale,
    });

    const unproject = (x: number, y: number): LatLngPoint => ({
      lng: midLng + (x - VIEW_W / 2) / (cosLat * scale),
      lat: midLat - (y - VIEW_H / 2) / scale,
    });

    return { project, unproject };
  }, [selfPosition, destination, routeSummary, riders]);

  const routeSvgPoints = useMemo(() => {
    if (!routeSummary?.path || routeSummary.path.length < 2) return '';
    return routeSummary.path
      .map((pt) => {
        const p = layout.project(pt);
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(' ');
  }, [routeSummary, layout]);

  const selfProj = selfPosition ? layout.project(selfPosition) : null;
  const destProj = destination
    ? layout.project({ lat: destination.lat, lng: destination.lng })
    : null;

  const destBearing =
    selfPosition && destination
      ? bearingDegrees(selfPosition, { lat: destination.lat, lng: destination.lng })
      : null;
  const destDist =
    selfPosition && destination
      ? haversineMeters(selfPosition, { lat: destination.lat, lng: destination.lng })
      : null;

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!pinModeActive) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * VIEW_W;
    const sy = ((e.clientY - rect.top) / rect.height) * VIEW_H;
    onMapClickPickDestination(layout.unproject(sx, sy));
  };

  const destLabelText = destination?.name || 'Destination';
  const destLabelWidth = Math.max(136, Math.min(260, destLabelText.length * 7.2 + 24));

  return (
    <div className={`radar-canvas-wrap ${pinModeActive ? 'pin-cursor' : ''}`}>
      <div className="radar-mode-badge">
        {isDemoPreview ? (
          <>
            <Navigation size={12} /> Demo Radar —{' '}
            {onOpenApiKey && (
              <button
                type="button"
                className="radar-key-link"
                onClick={onOpenApiKey}
              >
                <KeyRound size={11} /> Switch to Live Google Maps
              </button>
            )}
          </>
        ) : (
          <>
            <WifiOff size={12} /> Offline GPS Radar Canvas
          </>
        )}
      </div>

      {destBearing !== null && destDist !== null && (
        <div className="radar-bearing-pill">
          <span
            className="radar-bearing-arrow"
            style={{ transform: `rotate(${destBearing}deg)` }}
          >
            ↑
          </span>
          <span>
            Dest: <strong>{formatDistance(destDist)}</strong> ({Math.round(destBearing)}°)
          </span>
        </div>
      )}

      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        className="radar-svg"
        preserveAspectRatio="xMidYMid meet"
        onClick={handleSvgClick}
      >
        <rect width={VIEW_W} height={VIEW_H} fill="transparent" />

        {/* Subtle ash radar rings & crosshairs */}
        <g stroke="rgba(161,161,170,0.14)" fill="none" strokeWidth="1.4">
          <circle cx="400" cy="280" r="85" strokeDasharray="5 7" />
          <circle cx="400" cy="280" r="170" strokeDasharray="5 7" />
          <circle cx="400" cy="280" r="255" strokeDasharray="5 7" />
          <line x1="400" y1="24" x2="400" y2="536" />
          <line x1="40" y1="280" x2="760" y2="280" />
        </g>

        <g fill="rgba(161,161,170,0.6)" fontSize="13" fontWeight="700" textAnchor="middle">
          <text x="400" y="18">N</text>
          <text x="400" y="552">S</text>
          <text x="776" y="285">E</text>
          <text x="24" y="285">W</text>
        </g>

        {/* Live distance tethers with staggered badge positions (zero overlap) */}
        {selfProj &&
          riders
            .filter((r) => r.id !== selfId && r.lat !== null && r.lng !== null)
            .map((r, idx) => {
              const rp = layout.project({ lat: r.lat as number, lng: r.lng as number });
              const dist = haversineMeters(selfPosition!, {
                lat: r.lat as number,
                lng: r.lng as number,
              });
              const t = 0.42 + (idx % 3) * 0.14;
              const side = idx % 2 === 0 ? -1 : 1;
              const lx = selfProj.x + (rp.x - selfProj.x) * t + side * 38;
              const ly = selfProj.y + (rp.y - selfProj.y) * t + side * 10;
              return (
                <g key={`link-${r.id}`}>
                  <line
                    x1={selfProj.x}
                    y1={selfProj.y}
                    x2={rp.x}
                    y2={rp.y}
                    stroke={r.color}
                    strokeOpacity="0.35"
                    strokeWidth="1.8"
                    strokeDasharray="6 6"
                  />
                  <rect
                    x={lx - 30}
                    y={ly - 10}
                    width="60"
                    height="20"
                    rx="10"
                    fill="rgba(9,9,11,0.9)"
                    stroke={r.color}
                    strokeOpacity="0.7"
                  />
                  <text
                    x={lx}
                    y={ly + 4}
                    fill="#fafafa"
                    fontSize="10.5"
                    fontWeight="700"
                    textAnchor="middle"
                  >
                    {formatDistance(dist)}
                  </text>
                </g>
              );
            })}

        {/* Saved or demo route polyline in Racing Red + dark ash casing */}
        {routeSvgPoints && (
          <>
            <polyline
              points={routeSvgPoints}
              fill="none"
              stroke="rgba(239,68,68,0.22)"
              strokeWidth="17"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polyline
              points={routeSvgPoints}
              fill="none"
              stroke="#ef4444"
              strokeWidth="6.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}

        {/* Destination marker with dynamic non-truncating pill */}
        {destProj && destination && (
          <g transform={`translate(${destProj.x}, ${destProj.y})`}>
            <circle r="24" fill="rgba(239,68,68,0.2)" stroke="#ef4444" strokeWidth="2" />
            <circle r="10.5" fill="#ef4444" stroke="#09090b" strokeWidth="3" />
            <rect
              x={-destLabelWidth / 2}
              y="26"
              width={destLabelWidth}
              height="24"
              rx="12"
              fill="rgba(24,24,27,0.96)"
              stroke="#ef4444"
              strokeWidth="1.5"
            />
            <text x="0" y="42" fill="#fafafa" fontSize="11" fontWeight="700" textAnchor="middle">
              {destLabelText}
            </text>
          </g>
        )}

        {/* All rider markers */}
        {riders.map((rider) => {
          if (rider.lat === null || rider.lng === null) return null;
          const p = layout.project({ lat: rider.lat, lng: rider.lng });
          const isSelf = rider.id === selfId;
          const distFromMe =
            !isSelf && selfPosition
              ? haversineMeters(selfPosition, { lat: rider.lat, lng: rider.lng })
              : null;
          const labelStr = isSelf
            ? 'You'
            : `${rider.name}${distFromMe !== null ? ` · ${formatDistance(distFromMe)}` : ''}`;
          const pillW = Math.max(66, labelStr.length * 6.8 + 20);
          return (
            <g
              key={rider.id}
              transform={`translate(${p.x}, ${p.y})`}
              style={{ cursor: 'pointer' }}
              onClick={() => onFocusRider(rider)}
            >
              {rider.heading !== null && (
                <polygon
                  points="0,-32 -8,-18 8,-18"
                  fill={rider.color}
                  transform={`rotate(${rider.heading})`}
                />
              )}
              <circle
                r={isSelf ? 24 : 21}
                fill="#18181b"
                stroke={rider.color}
                strokeWidth="3.5"
                opacity={rider.online || rider.isSimulated ? 1 : 0.65}
              />
              <text x="0" y="7" fontSize={isSelf ? 21 : 18} textAnchor="middle">
                {rider.icon}
              </text>
              <rect
                x={-pillW / 2}
                y={isSelf ? 26 : 24}
                width={pillW}
                height="21"
                rx="10.5"
                fill={rider.color}
              />
              <text
                x="0"
                y={isSelf ? 40 : 38}
                fill="#09090b"
                fontSize="10.5"
                fontWeight="800"
                textAnchor="middle"
              >
                {labelStr}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
