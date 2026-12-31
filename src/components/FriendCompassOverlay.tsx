import { useEffect, useState } from 'react';
import { useMap } from '@vis.gl/react-google-maps';
import type { LatLngPoint, RiderState } from '../types';
import { bearingDegrees, formatDistance, haversineMeters } from '../utils/geo';

interface OffScreenIndicator {
  rider: RiderState;
  leftPct: number;
  topPct: number;
  angleDeg: number;
  distanceLabel: string;
}

interface FriendCompassOverlayProps {
  riders: RiderState[];
  selfPosition: LatLngPoint | null;
  onFocusRider: (rider: RiderState) => void;
}

/**
 * Renders directional edge badges whenever any friend rides outside the
 * currently visible zoomed-in map viewport, so nobody ever "disappears".
 */
export function FriendCompassOverlay({
  riders,
  selfPosition,
  onFocusRider,
}: FriendCompassOverlayProps) {
  const map = useMap();
  const [indicators, setIndicators] = useState<OffScreenIndicator[]>([]);

  useEffect(() => {
    if (!map) return;

    const compute = () => {
      const bounds = map.getBounds();
      const center = map.getCenter();
      if (!bounds || !center) {
        setIndicators([]);
        return;
      }

      const centerPt = { lat: center.lat(), lng: center.lng() };
      const refPt = selfPosition ?? centerPt;
      const next: OffScreenIndicator[] = [];

      for (const rider of riders) {
        if (rider.lat === null || rider.lng === null) continue;
        const pos = { lat: rider.lat, lng: rider.lng };
        if (bounds.contains(pos)) continue;

        const brng = bearingDegrees(centerPt, pos);
        const rad = ((brng - 90) * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        // Project ray onto padded rectangular screen perimeter
        const maxComp = Math.max(Math.abs(cos), Math.abs(sin), 0.001);
        const rx = (cos / maxComp) * 42;
        const ry = (sin / maxComp) * 34;

        next.push({
          rider,
          leftPct: Math.max(10, Math.min(90, 50 + rx)),
          topPct: Math.max(20, Math.min(76, 50 + ry)),
          angleDeg: brng,
          distanceLabel: formatDistance(haversineMeters(refPt, pos)),
        });
      }

      setIndicators(next);
    };

    compute();
    const idleListener = map.addListener('idle', compute);
    const boundsListener = map.addListener('bounds_changed', compute);

    return () => {
      idleListener.remove();
      boundsListener.remove();
    };
  }, [map, riders, selfPosition]);

  if (indicators.length === 0) return null;

  return (
    <div className="compass-overlay" aria-label="Off-screen friends direction indicators">
      {indicators.map(({ rider, leftPct, topPct, angleDeg, distanceLabel }) => (
        <button
          key={rider.id}
          type="button"
          className="compass-badge"
          style={{
            left: `${leftPct}%`,
            top: `${topPct}%`,
            borderColor: rider.color,
          }}
          onClick={() => onFocusRider(rider)}
          title={`${rider.name} (${distanceLabel} away) — Tap to locate`}
        >
          <span
            className="compass-arrow"
            style={{
              transform: `rotate(${angleDeg}deg)`,
              borderBottomColor: rider.color,
            }}
          />
          <span className="compass-icon">{rider.icon}</span>
          <span className="compass-meta">
            <strong>{rider.name}</strong>
            <span>{distanceLabel}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
