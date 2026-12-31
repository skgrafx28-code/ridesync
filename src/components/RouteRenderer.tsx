import { useEffect, useRef } from 'react';
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import type {
  ComputedRouteSummary,
  LatLngPoint,
  RouteOptionSummary,
  RouteStepInfo,
  TravelModeKey,
} from '../types';

interface RouteRendererProps {
  origin: LatLngPoint | null;
  destination: LatLngPoint | null;
  travelMode: TravelModeKey;
  selectedRouteIndex: number;
  recalcToken: number;
  isNavigating: boolean;
  onRouteComputed: (summary: ComputedRouteSummary | null) => void;
  onRouteLoading: (loading: boolean) => void;
  onRouteError: (error: string | null) => void;
}

type ComputeRoutesPromise = ReturnType<
  typeof google.maps.routes.Route.computeRoutes
>;

function extractLatLng(
  loc:
    | google.maps.LatLng
    | google.maps.LatLngLiteral
    | google.maps.LatLngAltitude
    | null
    | undefined
): LatLngPoint | null {
  if (!loc) return null;
  const lat =
    typeof (loc as google.maps.LatLng).lat === 'function'
      ? (loc as google.maps.LatLng).lat()
      : (loc as google.maps.LatLngLiteral).lat;
  const lng =
    typeof (loc as google.maps.LatLng).lng === 'function'
      ? (loc as google.maps.LatLng).lng()
      : (loc as google.maps.LatLngLiteral).lng;
  if (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng)
  ) {
    return { lat, lng };
  }
  return null;
}

function parseStepsFromRoute(route: google.maps.routes.Route): RouteStepInfo[] {
  const steps: RouteStepInfo[] = [];
  let idx = 0;
  for (const leg of route.legs ?? []) {
    for (const step of leg.steps ?? []) {
      const pathPts: LatLngPoint[] = [];
      for (const p of step.path ?? []) {
        const pt = extractLatLng(p);
        if (pt) pathPts.push(pt);
      }
      steps.push({
        index: idx++,
        instructions: step.instructions || 'Continue straight',
        maneuver: step.maneuver || 'STRAIGHT',
        distanceMeters: step.distanceMeters ?? 0,
        durationMillis: step.staticDurationMillis ?? 0,
        startLocation: extractLatLng(step.startLocation),
        endLocation: extractLatLng(step.endLocation),
        path: pathPts,
      });
    }
  }
  return steps;
}

function parseOption(route: google.maps.routes.Route, index: number): RouteOptionSummary {
  const fullPath: LatLngPoint[] = [];
  for (const pt of route.path ?? []) {
    const parsed = extractLatLng(pt);
    if (parsed) fullPath.push(parsed);
  }
  const labels = (route as unknown as { routeLabels?: string[] }).routeLabels ?? [];
  const label = labels.includes('DEFAULT_ROUTE')
    ? 'Fastest'
    : labels.includes('FUEL_EFFICIENT')
      ? 'Eco'
      : index === 0
        ? 'Fastest'
        : `Alt ${index + 1}`;
  return {
    index,
    label,
    distanceMeters: route.distanceMeters ?? 0,
    durationMillis: route.durationMillis ?? 0,
    path: fullPath,
    steps: parseStepsFromRoute(route),
  };
}

/**
 * Computes primary + alternative routes using the modern Maps JS SDK `Route.computeRoutes()`.
 * Active route renders in Racing Red (#ef4444) with dark casing; alternatives render in Ash (#71717a).
 * Stores imperative Polyline instances in useRef and prevents infinite request loops.
 */
export function RouteRenderer({
  origin,
  destination,
  travelMode,
  selectedRouteIndex,
  recalcToken,
  isNavigating,
  onRouteComputed,
  onRouteLoading,
  onRouteError,
}: RouteRendererProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const rawRoutesRef = useRef<google.maps.routes.Route[]>([]);
  const parsedOptionsRef = useRef<RouteOptionSummary[]>([]);
  const modeUsedRef = useRef<TravelModeKey>(travelMode);
  const fallbackNoticeRef = useRef<string | undefined>(undefined);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(
    null
  );
  const isNavRef = useRef(isNavigating);
  const selectedIdxRef = useRef(selectedRouteIndex);
  const onComputedRef = useRef(onRouteComputed);
  const onLoadingRef = useRef(onRouteLoading);
  const onErrorRef = useRef(onRouteError);

  useEffect(() => {
    isNavRef.current = isNavigating;
    selectedIdxRef.current = selectedRouteIndex;
    onComputedRef.current = onRouteComputed;
    onLoadingRef.current = onRouteLoading;
    onErrorRef.current = onRouteError;
  });

  const drawRoutesOnMap = (activeIdx: number, fitViewport: boolean) => {
    if (!map) return;
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    const all = rawRoutesRef.current;
    if (all.length === 0) return;
    const safeIdx = Math.max(0, Math.min(all.length - 1, activeIdx));
    const created: google.maps.Polyline[] = [];

    // Draw inactive alternatives first (muted Ash)
    all.forEach((r, idx) => {
      if (idx === safeIdx) return;
      const lines = r.createPolylines();
      lines.forEach((p: google.maps.Polyline) => {
        p.setOptions({
          strokeColor: '#71717a',
          strokeOpacity: 0.7,
          strokeWeight: 5,
          zIndex: 4,
        });
        p.setMap(map);
        created.push(p);
      });
    });

    // Draw active route casing + Racing Red core on top
    const activeRoute = all[safeIdx];
    const casingLines = activeRoute.createPolylines();
    casingLines.forEach((p: google.maps.Polyline) => {
      p.setOptions({
        strokeColor: '#09090b',
        strokeOpacity: 0.85,
        strokeWeight: 10,
        zIndex: 8,
      });
      p.setMap(map);
      created.push(p);
    });
    const activeLines = activeRoute.createPolylines();
    activeLines.forEach((p: google.maps.Polyline) => {
      p.setOptions({
        strokeColor: '#ef4444',
        strokeOpacity: 0.96,
        strokeWeight: 6,
        zIndex: 9,
      });
      p.setMap(map);
      created.push(p);
    });

    polylinesRef.current = created;

    if (fitViewport && activeRoute.viewport && !isNavRef.current) {
      map.fitBounds(activeRoute.viewport, {
        top: 120,
        right: 48,
        bottom: 245,
        left: 48,
      });
    }

    const opt = parsedOptionsRef.current[safeIdx];
    if (opt) {
      onComputedRef.current({
        distanceMeters: opt.distanceMeters,
        durationMillis: opt.durationMillis,
        path: opt.path,
        steps: opt.steps,
        travelModeUsed: modeUsedRef.current,
        fallbackNotice: fallbackNoticeRef.current,
        alternatives: parsedOptionsRef.current,
        selectedIndex: safeIdx,
      });
    }
  };

  // Redraw when user switches alternate route chip (zero extra API cost!)
  useEffect(() => {
    if (rawRoutesRef.current.length > 0 && map) {
      drawRoutesOnMap(selectedRouteIndex, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRouteIndex]);

  const originLat = origin ? Number(origin.lat.toFixed(3)) : null;
  const originLng = origin ? Number(origin.lng.toFixed(3)) : null;
  const destLat = destination ? Number(destination.lat.toFixed(6)) : null;
  const destLng = destination ? Number(destination.lng.toFixed(6)) : null;

  useEffect(() => {
    if (originLat === null || originLng === null || destLat === null || destLng === null) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      rawRoutesRef.current = [];
      parsedOptionsRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onComputedRef.current(null);
      onErrorRef.current(null);
      onLoadingRef.current(false);
      return;
    }

    if (!routesLib || !map) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      onLoadingRef.current(false);
      return;
    }

    const requestKey = `${originLat},${originLng}->${destLat},${destLng}:${travelMode}:${recalcToken}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      onLoadingRef.current(false);
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    const runCompute = (modeToUse: TravelModeKey) => {
      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: { lat: originLat, lng: originLng },
        destination: { lat: destLat, lng: destLng },
        travelMode: modeToUse,
        computeAlternativeRoutes: true,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs', 'routeLabels'],
      };
      return routesLib.Route.computeRoutes(request);
    };

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      activePromise = runCompute(travelMode);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onErrorRef.current(null);
    onLoadingRef.current(true);

    const finalize = (
      routes: google.maps.routes.Route[],
      modeUsed: TravelModeKey,
      notice?: string
    ) => {
      rawRoutesRef.current = routes;
      parsedOptionsRef.current = routes.map((r, i) => parseOption(r, i));
      modeUsedRef.current = modeUsed;
      fallbackNoticeRef.current = notice;
      drawRoutesOnMap(Math.min(selectedIdxRef.current, routes.length - 1), true);
    };

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) inFlightRef.current = null;
        lastFetchedKeyRef.current = requestKey;
        onLoadingRef.current(false);

        if (!routes || routes.length === 0) {
          onComputedRef.current(null);
          onErrorRef.current('No route found for this destination and travel mode.');
          return;
        }
        finalize(routes, travelMode);
      })
      .catch(async (err: unknown) => {
        if (cancelled) return;
        if (travelMode === 'TWO_WHEELER') {
          try {
            const fallbackRes = await runCompute('DRIVING');
            if (cancelled) return;
            if (inFlightRef.current?.key === requestKey) inFlightRef.current = null;
            lastFetchedKeyRef.current = requestKey;
            onLoadingRef.current(false);
            if (fallbackRes.routes && fallbackRes.routes.length > 0) {
              finalize(
                fallbackRes.routes,
                'DRIVING',
                'Two-wheeler routing unavailable in this area — showing driving route.'
              );
              return;
            }
          } catch {
            // fall through
          }
        }

        if (inFlightRef.current?.key === requestKey) inFlightRef.current = null;
        lastFetchedKeyRef.current = requestKey;
        onLoadingRef.current(false);
        onComputedRef.current(null);
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to calculate route. Ensure Routes API is enabled on your key.';
        onErrorRef.current(message);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routesLib, map, originLat, originLng, destLat, destLng, travelMode, recalcToken]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}
