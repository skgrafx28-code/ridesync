import { useCallback, useEffect, useRef, useState } from 'react';
import type { LatLngPoint } from '../types';
import { bearingDegrees } from '../utils/geo';

export interface GeoFix {
  lat: number;
  lng: number;
  heading: number | null;
  speed: number | null;
  accuracy: number | null;
  timestamp: number;
}

export type GeoPermissionState = 'prompt' | 'granted' | 'denied' | 'unsupported';

export function useGeolocation(active: boolean) {
  const [position, setPosition] = useState<GeoFix | null>(null);
  const [permissionState, setPermissionState] = useState<GeoPermissionState>(
    typeof navigator !== 'undefined' && 'geolocation' in navigator
      ? 'prompt'
      : 'unsupported'
  );
  const [error, setError] = useState<string | null>(null);

  const prevPosRef = useRef<LatLngPoint | null>(null);
  const watchIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (!active) {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      return;
    }

    if (!('geolocation' in navigator)) {
      setPermissionState('unsupported');
      setError('This browser does not support GPS geolocation.');
      return;
    }

    const id = navigator.geolocation.watchPosition(
      (pos) => {
        setPermissionState('granted');
        setError(null);
        const { latitude, longitude, heading, speed, accuracy } = pos.coords;
        let computedHeading: number | null =
          typeof heading === 'number' && Number.isFinite(heading) ? heading : null;

        if (computedHeading === null && prevPosRef.current) {
          const dLat = Math.abs(latitude - prevPosRef.current.lat);
          const dLng = Math.abs(longitude - prevPosRef.current.lng);
          if (dLat > 0.00004 || dLng > 0.00004) {
            computedHeading = bearingDegrees(prevPosRef.current, {
              lat: latitude,
              lng: longitude,
            });
          }
        }
        prevPosRef.current = { lat: latitude, lng: longitude };

        setPosition({
          lat: latitude,
          lng: longitude,
          heading: computedHeading,
          speed: typeof speed === 'number' && Number.isFinite(speed) ? speed : null,
          accuracy:
            typeof accuracy === 'number' && Number.isFinite(accuracy) ? accuracy : null,
          timestamp: pos.timestamp || Date.now(),
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setPermissionState('denied');
          setError(
            'Location permission denied. Enable Location for this site in your browser settings to share live GPS.'
          );
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setError('GPS signal unavailable. Make sure Location / GPS is turned on.');
        } else if (err.code === err.TIMEOUT) {
          setError('Waiting for GPS lock...');
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 2500,
        timeout: 15000,
      }
    );

    watchIdRef.current = id;

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [active]);

  const setManualFix = useCallback((lat: number, lng: number, heading: number | null = null) => {
    setError(null);
    setPosition({
      lat,
      lng,
      heading,
      speed: null,
      accuracy: null,
      timestamp: Date.now(),
    });
  }, []);

  return { position, permissionState, error, setManualFix };
}

/**
 * Keeps the phone screen awake during turn-by-turn navigation where supported.
 */
export function useWakeLock(enabled: boolean) {
  const sentinelRef = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    if (!enabled) {
      if (sentinelRef.current) {
        void sentinelRef.current.release().catch(() => {});
        sentinelRef.current = null;
      }
      return;
    }

    let cancelled = false;

    async function requestLock() {
      try {
        if ('wakeLock' in navigator && navigator.wakeLock) {
          const sentinel = await navigator.wakeLock.request('screen');
          if (cancelled) {
            void sentinel.release().catch(() => {});
          } else {
            sentinelRef.current = sentinel;
          }
        }
      } catch {
        // Wake Lock may be blocked by battery saver or browser policy
      }
    }

    void requestLock();

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && enabled && !sentinelRef.current) {
        void requestLock();
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (sentinelRef.current) {
        void sentinelRef.current.release().catch(() => {});
        sentinelRef.current = null;
      }
    };
  }, [enabled]);
}
