import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  Download,
  HelpCircle,
  KeyRound,
  MapPin,
  Navigation,
  Play,
  Share2,
  User,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  ComputedRouteSummary,
  LatLngPoint,
  RidePing,
  RiderProfile,
  RiderState,
  SavedOfflineRoute,
  SharedDestination,
  TravelModeKey,
} from './types';
import {
  findActiveStep,
  generateRoomCode,
  haversineMeters,
  minDistanceToPolylineMeters,
  offsetPoint,
  sanitizeRoomCode,
} from './utils/geo';
import { buildGoogleMapsDirectionsUrl } from './utils/share';
import {
  deleteOfflineRoute,
  loadLastKnownRiders,
  loadSavedRoutes,
  saveLastKnownRiders,
  saveOfflineRoute,
} from './utils/offline';
import { buildSyntheticDemoRide } from './utils/demoData';
import { useGeolocation, useWakeLock } from './hooks/useGeolocation';
import { useRoomSync } from './hooks/useRoomSync';
import { LiveRideMap } from './components/LiveRideMap';
import { OfflineRadarCanvas } from './components/OfflineRadarCanvas';
import { DestinationSearch } from './components/DestinationSearch';
import { NavigationBanner } from './components/NavigationBanner';
import { RiderBar } from './components/RiderBar';
import { ShareModal } from './components/ShareModal';
import { ProfileModal } from './components/ProfileModal';
import { ApiKeyModal } from './components/ApiKeyModal';
import { StepsDrawer } from './components/StepsDrawer';
import { GroupDistancesModal } from './components/GroupDistancesModal';
import { OfflineRoutesModal } from './components/OfflineRoutesModal';
import { TutorialModal } from './components/TutorialModal';
import { InstallModal } from './components/InstallModal';
import { SplashIntro } from './components/SplashIntro';

const PROFILE_STORAGE_KEY = 'ridesync_profile_v1';
const API_KEY_STORAGE_KEY = 'ridesync_gmaps_key_v1';
const TUTORIAL_SEEN_KEY = 'ridesync_tutorial_seen_v1';

const ENV_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';
const MAP_ID = (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID as string | undefined)?.trim() || 'DEMO_MAP_ID';

function loadSavedProfile(): RiderProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<RiderProfile>;
      if (parsed.id && parsed.name) {
        return {
          id: parsed.id,
          name: parsed.name,
          icon: parsed.icon || '🏍️',
          color: parsed.color || '#38bdf8',
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  const newProfile: RiderProfile = {
    id: `r-${Math.random().toString(36).slice(2, 10)}`,
    name: 'Rider',
    icon: '🏍️',
    color: '#ef4444',
  };
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(newProfile));
  } catch {
    // ignore
  }
  return newProfile;
}

function getInitialUrlState() {
  const params = new URLSearchParams(window.location.search);
  const rawRoom = params.get('room');
  const roomId = rawRoom ? sanitizeRoomCode(rawRoom) || generateRoomCode() : generateRoomCode();
  const isDemoQuery = params.get('demo') === '1' || params.get('demo') === 'true';

  const dlat = Number(params.get('dlat'));
  const dlng = Number(params.get('dlng'));
  let initialDest: SharedDestination | null = null;
  if (
    params.has('dlat') &&
    params.has('dlng') &&
    Number.isFinite(dlat) &&
    Number.isFinite(dlng)
  ) {
    initialDest = {
      name: params.get('dname') || 'Shared Destination',
      address: '',
      lat: dlat,
      lng: dlng,
      placeId: params.get('dpid') || undefined,
      sharedByName: 'Invite Link',
      sharedByIcon: '📍',
    };
  }

  const modeParam = (params.get('mode') || '').toUpperCase();
  const initialMode: TravelModeKey =
    modeParam === 'TWO_WHEELER' || modeParam === 'BICYCLING' || modeParam === 'WALKING'
      ? modeParam
      : 'DRIVING';

  return { roomId, initialDest, initialMode, focusId: params.get('focus') || null, isDemoQuery };
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface ToastItem {
  id: number;
  message: string;
  tone?: 'info' | 'ping' | 'warn';
}

export default function App() {
  const initial = useMemo(() => getInitialUrlState(), []);

  const [savedKey, setSavedKey] = useState<string>(() => {
    try {
      return localStorage.getItem(API_KEY_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const activeApiKey = ENV_API_KEY || savedKey;

  const [isBrowserOnline, setIsBrowserOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineRadarMode, setOfflineRadarMode] = useState<boolean>(initial.isDemoQuery);
  const [demoPreviewActive, setDemoPreviewActive] = useState<boolean>(initial.isDemoQuery);

  const [profile, setProfile] = useState<RiderProfile>(() => loadSavedProfile());
  const [roomId, setRoomId] = useState<string>(initial.roomId);
  const [destination, setDestination] = useState<SharedDestination | null>(initial.initialDest);
  const [travelMode, setTravelMode] = useState<TravelModeKey>(initial.initialMode);
  const [isNavigating, setIsNavigating] = useState(false);
  const [followMode, setFollowMode] = useState(false);
  const [pinModeActive, setPinModeActive] = useState(false);
  const [mapType, setMapType] = useState<'roadmap' | 'satellite' | 'terrain'>('roadmap');
  const [showTraffic, setShowTraffic] = useState(true);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState(0);
  const [recalcToken, setRecalcToken] = useState(0);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [stepsOpen, setStepsOpen] = useState(false);
  const [demoActive, setDemoActive] = useState(initial.isDemoQuery);
  const [simRiders, setSimRiders] = useState<RiderState[]>([]);
  const [savedRoutes, setSavedRoutes] = useState<SavedOfflineRoute[]>(() => loadSavedRoutes());
  const [cachedRiders, setCachedRiders] = useState<RiderState[]>(() => loadLastKnownRiders());

  const [routeSummary, setRouteSummary] = useState<ComputedRouteSummary | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [distToTurnMeters, setDistToTurnMeters] = useState(0);
  const [remainingMeters, setRemainingMeters] = useState(0);
  const [offRoute, setOffRoute] = useState(false);

  const [shareOpen, setShareOpen] = useState(false);
  const [shareMode, setShareMode] = useState<'location' | 'directions'>('location');
  const [profileOpen, setProfileOpen] = useState(false);
  const [apiKeyOpen, setApiKeyOpen] = useState(false);
  const [distancesOpen, setDistancesOpen] = useState(false);
  const [offlineOpen, setOfflineOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [tutorialOpen, setTutorialOpen] = useState<boolean>(() => {
    try {
      return !initial.isDemoQuery && localStorage.getItem(TUTORIAL_SEEN_KEY) !== '1';
    } catch {
      return false;
    }
  });

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const [mapCommand, setMapCommand] = useState<{
    type: 'pan' | 'fitBounds' | 'follow';
    target?: LatLngPoint;
    points?: LatLngPoint[];
    zoom?: number;
    nonce: number;
  } | null>(null);

  const lastSpokenStepRef = useRef<number>(-1);
  const lastAnnouncedDestRef = useRef<string>('');
  const centeredOnceRef = useRef(false);
  const focusedInviteRef = useRef(false);
  const demoInitializedRef = useRef(false);
  const demoPreviewRef = useRef(initial.isDemoQuery);
  const [demoSelfPos, setDemoSelfPos] = useState<LatLngPoint | null>(null);

  useEffect(() => {
    demoPreviewRef.current = demoPreviewActive;
  }, [demoPreviewActive]);

  const pushToast = useCallback((message: string, tone: ToastItem['tone'] = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  // Online / Offline network awareness (switches seamlessly for hill stations)
  useEffect(() => {
    const onOnline = () => {
      setIsBrowserOnline(true);
      pushToast('Back online! Re-syncing live group positions...');
    };
    const onOffline = () => {
      setIsBrowserOnline(false);
      setOfflineRadarMode(true);
      pushToast('No internet signal — switched to Offline GPS Radar Mode!', 'warn');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [pushToast]);

  // Keep room ID reflected in URL
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('room') !== roomId) {
      url.searchParams.set('room', roomId);
      window.history.replaceState({}, '', url.toString());
    }
  }, [roomId]);

  // Listen for PWA install prompt
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === 'accepted') {
      pushToast('RideSync installed to your device!');
    }
    setInstallPrompt(null);
  };

  // GPS tracking & screen wake lock
  const { position: gpsFix, permissionState, error: geoError, setManualFix } = useGeolocation(true);
  useWakeLock(isNavigating);

  const selfPosition: LatLngPoint | null = useMemo(
    () => (demoPreviewActive && demoSelfPos ? demoSelfPos : gpsFix ? { lat: gpsFix.lat, lng: gpsFix.lng } : null),
    [demoPreviewActive, demoSelfPos, gpsFix]
  );

  // Real-time WebSocket group sync
  const {
    ridersMap,
    syncStatus,
    latencyMs,
    publishRider,
    publishDestination,
    publishTravelMode,
    publishPing,
  } = useRoomSync({
    roomId,
    onDestinationRemote: useCallback(
      (dest: SharedDestination | null, mode: TravelModeKey, updatedBy: string) => {
        // Never let an empty room's initial snapshot wipe the active synthetic Demo Ride
        if (!dest && demoPreviewRef.current) return;
        setTravelMode(mode);
        setDestination(dest);
        if (dest) {
          const sig = `${dest.lat.toFixed(5)},${dest.lng.toFixed(5)}:${dest.name}`;
          if (sig !== lastAnnouncedDestRef.current) {
            lastAnnouncedDestRef.current = sig;
            pushToast(`${dest.sharedByIcon || '📍'} ${updatedBy} shared destination: ${dest.name}`);
          }
        }
      },
      [pushToast]
    ),
    onTravelModeRemote: useCallback(
      (mode: TravelModeKey, updatedBy: string) => {
        setTravelMode(mode);
        pushToast(`${updatedBy} switched travel mode to ${mode.replace('_', ' ')}`);
      },
      [pushToast]
    ),
    onPingRemote: useCallback(
      (ping: RidePing) => {
        pushToast(`${ping.riderIcon} ${ping.riderName}: ${ping.message}`, 'ping');
      },
      [pushToast]
    ),
  });

  // Launch interactive synthetic Demo Ride when ?demo=1 or user clicks "Launch Live Demo"
  const launchFullDemo = useCallback(() => {
    const base = { lat: 12.9716, lng: 77.5946 };
    const demo = buildSyntheticDemoRide(base);
    demoPreviewRef.current = true;
    setDemoSelfPos(demo.origin);
    setDestination(demo.destination);
    setRouteSummary(demo.route);
    setTravelMode('TWO_WHEELER');
    setDemoActive(true);
    setDemoPreviewActive(true);
    setOfflineRadarMode(true);
    setIsNavigating(true);
    setRemainingMeters(demo.route.distanceMeters);
    setDistToTurnMeters(demo.route.steps[0].distanceMeters);
    pushToast('Live Demo active! 3 moving riders, turn-by-turn nav & distances are live.');
  }, [pushToast]);

  useEffect(() => {
    if (initial.isDemoQuery && !demoInitializedRef.current) {
      demoInitializedRef.current = true;
      launchFullDemo();
    }
  }, [initial.isDemoQuery, launchFullDemo]);

  // Center map on user's GPS the first time we get a fix
  useEffect(() => {
    if (selfPosition && !centeredOnceRef.current) {
      centeredOnceRef.current = true;
      setMapCommand({ type: 'pan', target: selfPosition, zoom: 14, nonce: Date.now() });
    }
  }, [selfPosition]);

  // Focus friend from invite link ?focus=<riderId>
  useEffect(() => {
    if (!initial.focusId || focusedInviteRef.current) return;
    const targetRider = ridersMap[initial.focusId];
    if (targetRider && targetRider.lat !== null && targetRider.lng !== null) {
      focusedInviteRef.current = true;
      setMapCommand({
        type: 'pan',
        target: { lat: targetRider.lat, lng: targetRider.lng },
        zoom: 15,
        nonce: Date.now(),
      });
    }
  }, [initial.focusId, ridersMap]);

  // Publish live state to room
  const lastPublishRef = useRef(0);
  useEffect(() => {
    const now = Date.now();
    if (now - lastPublishRef.current < 900) return;
    lastPublishRef.current = now;

    publishRider({
      ...profile,
      lat: gpsFix?.lat ?? null,
      lng: gpsFix?.lng ?? null,
      heading: gpsFix?.heading ?? null,
      speed: gpsFix?.speed ?? null,
      accuracy: gpsFix?.accuracy ?? null,
      isNavigating,
      sharingLocation: Boolean(gpsFix),
      status: isNavigating ? 'Navigating' : 'Ready',
      distanceToDestMeters:
        destination && gpsFix
          ? haversineMeters({ lat: gpsFix.lat, lng: gpsFix.lng }, destination)
          : null,
      etaSeconds:
        routeSummary && remainingMeters > 0 && routeSummary.distanceMeters > 0
          ? Math.round(
              ((remainingMeters / routeSummary.distanceMeters) * routeSummary.durationMillis) /
                1000
            )
          : null,
      online: true,
      updatedAt: now,
    });
  }, [profile, gpsFix, isNavigating, destination, routeSummary, remainingMeters, publishRider]);

  // Heartbeat publish every 4s
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!gpsFix) return;
      publishRider({
        ...profile,
        lat: gpsFix.lat,
        lng: gpsFix.lng,
        heading: gpsFix.heading,
        speed: gpsFix.speed,
        accuracy: gpsFix.accuracy,
        isNavigating,
        sharingLocation: true,
        status: isNavigating ? 'Navigating' : 'Ready',
        distanceToDestMeters: destination
          ? haversineMeters({ lat: gpsFix.lat, lng: gpsFix.lng }, destination)
          : null,
        etaSeconds: null,
        online: true,
        updatedAt: Date.now(),
      });
    }, 4000);
    return () => window.clearInterval(id);
  }, [gpsFix, profile, isNavigating, destination, publishRider]);

  // Active turn-by-turn progression, voice prompt, and off-route detection
  useEffect(() => {
    if (!isNavigating || !routeSummary || routeSummary.steps.length === 0 || !selfPosition) {
      setOffRoute(false);
      return;
    }

    const progress = findActiveStep(selfPosition, routeSummary.steps, activeStepIndex);
    setActiveStepIndex(progress.stepIndex);
    setDistToTurnMeters(progress.distanceToStepEndMeters);
    setRemainingMeters(progress.remainingMeters);

    if (routeSummary.path.length > 1) {
      const distFromPath = minDistanceToPolylineMeters(selfPosition, routeSummary.path);
      setOffRoute(!demoPreviewActive && distFromPath > 75);
    }

    if (
      voiceEnabled &&
      !demoPreviewActive &&
      progress.stepIndex !== lastSpokenStepRef.current &&
      'speechSynthesis' in window
    ) {
      lastSpokenStepRef.current = progress.stepIndex;
      const step = routeSummary.steps[progress.stepIndex];
      if (step?.instructions) {
        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(step.instructions);
          utter.rate = 1.02;
          window.speechSynthesis.speak(utter);
        } catch {
          // Speech synthesis may be unavailable
        }
      }
    }
  }, [isNavigating, routeSummary, selfPosition, voiceEnabled, activeStepIndex, demoPreviewActive]);

  useEffect(() => {
    setActiveStepIndex(0);
    lastSpokenStepRef.current = -1;
    if (routeSummary) {
      setRemainingMeters(routeSummary.distanceMeters);
      setDistToTurnMeters(routeSummary.steps[0]?.distanceMeters ?? 0);
    } else {
      setRemainingMeters(0);
      setDistToTurnMeters(0);
    }
  }, [routeSummary]);

  // Demo simulation riders moving live along route or around user
  useEffect(() => {
    if (!demoActive) {
      setSimRiders([]);
      return;
    }

    const base = selfPosition ?? { lat: 12.9716, lng: 77.5946 };
    const startTime = Date.now();
    const demoSeeds = [
      { id: 'sim-alex', name: 'Alex', icon: '🏍️', color: '#fafafa', angle: 25, dist: 380, speed: 12.5 },
      { id: 'sim-maya', name: 'Maya', icon: '🚗', color: '#a1a1aa', angle: 205, dist: 650, speed: 14.8 },
      { id: 'sim-kiran', name: 'Kiran', icon: '🛵', color: '#f97316', angle: 110, dist: 920, speed: 10.6 },
    ];

    const tick = () => {
      const elapsedSec = (Date.now() - startTime) / 1000;
      const routePath = routeSummary?.path ?? [];
      const next: RiderState[] = demoSeeds.map((seed, idx) => {
        let pt: LatLngPoint;
        let heading: number;
        if (routePath.length >= 4) {
          const baseOffset = 0.22 + idx * 0.25;
          const frac = ((elapsedSec * (0.012 + idx * 0.003) + baseOffset) % 0.72) + 0.18;
          const posIdx = Math.min(routePath.length - 2, Math.floor(frac * (routePath.length - 1)));
          const segT = frac * (routePath.length - 1) - posIdx;
          const p1 = routePath[posIdx];
          const p2 = routePath[posIdx + 1];
          pt = {
            lat: p1.lat + (p2.lat - p1.lat) * segT,
            lng: p1.lng + (p2.lng - p1.lng) * segT,
          };
          heading = (Math.atan2(p2.lng - p1.lng, p2.lat - p1.lat) * (180 / Math.PI) + 360) % 360;
        } else {
          const orbitAngle = (seed.angle + elapsedSec * (4 + idx * 1.6)) % 360;
          pt = offsetPoint(base, seed.dist + Math.sin(elapsedSec * 0.4 + idx) * 140, orbitAngle);
          heading = (orbitAngle + 90) % 360;
        }

        return {
          id: seed.id,
          name: seed.name,
          icon: seed.icon,
          color: seed.color,
          lat: pt.lat,
          lng: pt.lng,
          heading,
          speed: seed.speed,
          accuracy: 6,
          isNavigating: true,
          sharingLocation: true,
          status: 'Demo Ride',
          distanceToDestMeters: destination ? haversineMeters(pt, destination) : null,
          etaSeconds: null,
          online: true,
          updatedAt: Date.now(),
          isSimulated: true,
        };
      });
      setSimRiders(next);
    };

    tick();
    const timer = window.setInterval(tick, 1100);
    return () => window.clearInterval(timer);
  }, [demoActive, selfPosition, routeSummary, destination]);

  // Combine self + synced friends (or last-known cached pins when offline) + demo riders
  const allRiders: RiderState[] = useMemo(() => {
    const merged: Record<string, RiderState> = {};
    if (!isBrowserOnline && Object.keys(ridersMap).length === 0) {
      for (const c of cachedRiders) merged[c.id] = c;
    }
    for (const [id, r] of Object.entries(ridersMap)) merged[id] = r;

    merged[profile.id] = {
      ...profile,
      lat: selfPosition?.lat ?? null,
      lng: selfPosition?.lng ?? null,
      heading: demoPreviewActive ? 35 : gpsFix?.heading ?? null,
      speed: demoPreviewActive ? 11.1 : gpsFix?.speed ?? null,
      accuracy: demoPreviewActive ? 5 : gpsFix?.accuracy ?? null,
      isNavigating,
      sharingLocation: Boolean(selfPosition),
      status: isNavigating ? 'Navigating' : 'Ready',
      distanceToDestMeters:
        destination && selfPosition ? haversineMeters(selfPosition, destination) : null,
      etaSeconds: null,
      online: true,
      updatedAt: Date.now(),
    };
    for (const s of simRiders) merged[s.id] = s;
    return Object.values(merged).sort((a, b) => {
      if (a.id === profile.id) return -1;
      if (b.id === profile.id) return 1;
      return a.name.localeCompare(b.name);
    });
  }, [ridersMap, cachedRiders, isBrowserOnline, profile, gpsFix, selfPosition, demoPreviewActive, destination, isNavigating, simRiders]);

  // Save real riders snapshot for offline hill-station fallback
  useEffect(() => {
    const real = Object.values(ridersMap);
    if (real.length > 0) {
      saveLastKnownRiders(real);
      setCachedRiders(real);
    }
  }, [ridersMap]);

  const remainingDurationMs = useMemo(() => {
    if (!routeSummary || routeSummary.distanceMeters <= 0) return 0;
    const ratio = remainingMeters > 0 ? remainingMeters / routeSummary.distanceMeters : 1;
    return Math.max(60000, routeSummary.durationMillis * ratio);
  }, [routeSummary, remainingMeters]);

  const handleSelectDestination = useCallback(
    (dest: SharedDestination) => {
      const enriched: SharedDestination = {
        ...dest,
        sharedByName: profile.name,
        sharedByIcon: profile.icon,
        sharedById: profile.id,
        sharedAt: Date.now(),
      };
      lastAnnouncedDestRef.current = `${enriched.lat.toFixed(5)},${enriched.lng.toFixed(5)}:${enriched.name}`;
      setDestination(enriched);
      setSelectedRouteIndex(0);
      setPinModeActive(false);
      publishDestination(enriched, travelMode, profile.name);
      pushToast(`Destination set & shared: ${enriched.name}`);
    },
    [profile, travelMode, publishDestination, pushToast]
  );

  const handleClearDestination = useCallback(() => {
    setDestination(null);
    setIsNavigating(false);
    setFollowMode(false);
    setRouteSummary(null);
    setStepsOpen(false);
    publishDestination(null, travelMode, profile.name);
  }, [travelMode, profile.name, publishDestination]);

  const handleChangeTravelMode = useCallback(
    (mode: TravelModeKey) => {
      setTravelMode(mode);
      publishTravelMode(mode, profile.name);
    },
    [profile.name, publishTravelMode]
  );

  const handleMapClickPickDest = useCallback(
    (pt: LatLngPoint) => {
      handleSelectDestination({
        name: `Pinned Spot (${pt.lat.toFixed(4)}, ${pt.lng.toFixed(4)})`,
        address: 'Custom map pin',
        lat: pt.lat,
        lng: pt.lng,
      });
    },
    [handleSelectDestination]
  );

  const handleFocusRider = useCallback(
    (rider: RiderState) => {
      if (rider.lat === null || rider.lng === null) {
        pushToast(`${rider.name} hasn't shared GPS coordinates yet.`, 'warn');
        return;
      }
      setFollowMode(false);
      setMapCommand({
        type: 'pan',
        target: { lat: rider.lat, lng: rider.lng },
        zoom: 16,
        nonce: Date.now(),
      });
      if (offlineRadarMode) {
        pushToast(`${rider.icon} ${rider.name} — highlighted on radar`);
      }
    },
    [pushToast, offlineRadarMode]
  );

  const handleFitGroup = useCallback(() => {
    const pts: LatLngPoint[] = [];
    for (const r of allRiders) {
      if (r.lat !== null && r.lng !== null) pts.push({ lat: r.lat, lng: r.lng });
    }
    if (destination) pts.push({ lat: destination.lat, lng: destination.lng });
    if (pts.length === 0) {
      pushToast('Waiting for GPS location to center map.', 'warn');
      return;
    }
    setFollowMode(false);
    setMapCommand({ type: 'fitBounds', points: pts, nonce: Date.now() });
  }, [allRiders, destination, pushToast]);

  const handleRecenter = useCallback(() => {
    if (!selfPosition) {
      pushToast('Waiting for your GPS signal...', 'warn');
      return;
    }
    setFollowMode(true);
    setMapCommand({
      type: 'pan',
      target: selfPosition,
      zoom: isNavigating ? 17 : 15,
      nonce: Date.now(),
    });
  }, [selfPosition, isNavigating, pushToast]);

  const handleStartNavigation = useCallback(() => {
    if (!destination) {
      pushToast('Please select a destination first.', 'warn');
      return;
    }
    if (!selfPosition) {
      setManualFix(destination.lat - 0.015, destination.lng - 0.015, 45);
      pushToast('Using temporary start pin until GPS locks — enable Location for live accuracy!', 'warn');
    }
    setIsNavigating(true);
    setFollowMode(true);
    setStepsOpen(false);
    if (selfPosition) {
      setMapCommand({ type: 'pan', target: selfPosition, zoom: 17, nonce: Date.now() });
    }
    pushToast('Live turn-by-turn started! All friends stay visible on your map.');
  }, [destination, selfPosition, setManualFix, pushToast]);

  const handleStopNavigation = useCallback(() => {
    setIsNavigating(false);
    setFollowMode(false);
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    handleFitGroup();
  }, [handleFitGroup]);

  const handleSaveCurrentOffline = useCallback(() => {
    if (!destination) {
      pushToast('Pick a destination first to save it offline.', 'warn');
      return;
    }
    const saved = saveOfflineRoute({
      roomId,
      destination,
      origin: selfPosition,
      travelMode,
      routeSummary,
    });
    if (saved) {
      setSavedRoutes(loadSavedRoutes());
      pushToast(`Saved "${saved.title}" offline! Ready for hill stations & no-network zones.`);
    } else {
      pushToast('Storage full — delete an old saved route first.', 'warn');
    }
  }, [destination, roomId, selfPosition, travelMode, routeSummary, pushToast]);

  const handleLoadOfflineRoute = useCallback(
    (route: SavedOfflineRoute) => {
      setDestination(route.destination);
      setTravelMode(route.travelMode);
      setRouteSummary({
        distanceMeters: route.distanceMeters,
        durationMillis: route.durationMillis,
        path: route.path,
        steps: route.steps,
        travelModeUsed: route.travelMode,
      });
      if (!isBrowserOnline || !activeApiKey) {
        setOfflineRadarMode(true);
      }
      pushToast(`Loaded offline route: ${route.title}`);
    },
    [isBrowserOnline, activeApiKey, pushToast]
  );

  const handleSaveProfile = (nextProfile: RiderProfile, newRoomId: string) => {
    setProfile(nextProfile);
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(nextProfile));
    } catch {
      // ignore
    }
    if (newRoomId !== roomId) {
      setRoomId(newRoomId);
      setDestination(null);
      setIsNavigating(false);
      pushToast(`Joined group room ${newRoomId}`);
    } else {
      pushToast('Rider profile updated!');
    }
  };

  const handleSaveApiKey = (key: string) => {
    setSavedKey(key);
    if (key) {
      setDemoPreviewActive(false);
      setOfflineRadarMode(false);
    }
    try {
      if (key) localStorage.setItem(API_KEY_STORAGE_KEY, key);
      else localStorage.removeItem(API_KEY_STORAGE_KEY);
    } catch {
      // ignore
    }
    pushToast(key ? 'Google Maps API key saved!' : 'Saved API key cleared.');
  };

  const handleCloseTutorial = (dontShowAgain: boolean) => {
    setTutorialOpen(false);
    if (dontShowAgain) {
      try {
        localStorage.setItem(TUTORIAL_SEEN_KEY, '1');
      } catch {
        // ignore
      }
    }
  };

  const handleQuickPing = (kind: string, message: string) => {
    publishPing({
      riderId: profile.id,
      riderName: profile.name,
      riderIcon: profile.icon,
      riderColor: profile.color,
      kind,
      message,
      lat: selfPosition?.lat ?? null,
      lng: selfPosition?.lng ?? null,
    });
  };

  const googleMapsDirUrl = destination
    ? buildGoogleMapsDirectionsUrl(destination, travelMode, selfPosition)
    : null;

  const currentStep = routeSummary?.steps[activeStepIndex] ?? null;
  const nextStep = routeSummary?.steps[activeStepIndex + 1] ?? null;

  const showWorkspace = Boolean(activeApiKey || offlineRadarMode || demoPreviewActive);
  const usingGoogleMap = Boolean(activeApiKey && isBrowserOnline && !offlineRadarMode);

  return (
    <div className="app-shell">
      {/* Top Status Bar */}
      <header className="top-status-bar">
        <div className="brand-pill glass-panel">
          <Navigation size={15} className="brand-icon" />
          <strong>RideSync</strong>
          <span className="room-tag">{roomId}</span>
        </div>

        <div className="top-right-pills">
          <div
            className={`sync-pill ${!isBrowserOnline ? 'offline' : syncStatus}`}
            title={
              !isBrowserOnline
                ? 'Offline — GPS works via satellites; friends show last known pin'
                : syncStatus === 'live'
                  ? 'Connected to live WebSocket sync server'
                  : syncStatus === 'local'
                    ? 'Local multi-tab mode'
                    : 'Connecting...'
            }
          >
            {!isBrowserOnline || syncStatus !== 'live' ? (
              <WifiOff size={13} />
            ) : (
              <Wifi size={13} />
            )}
            <span>
              {!isBrowserOnline
                ? 'Offline'
                : syncStatus === 'live'
                  ? latencyMs !== null
                    ? `Live · ${latencyMs}ms`
                    : 'Live'
                  : syncStatus === 'local'
                    ? 'Local'
                    : 'Syncing'}
            </span>
          </div>

          <button
            type="button"
            className="top-icon-btn"
            onClick={() => setTutorialOpen(true)}
            title="Open step-by-step app tutorial"
          >
            <HelpCircle size={15} />
            <span className="hide-xs">Guide</span>
          </button>

          <button
            type="button"
            className="top-icon-btn accent"
            onClick={() => setInstallOpen(true)}
            title="Install RideSync on Android, iPhone, Windows, or Mac"
          >
            <Download size={15} />
            <span className="hide-xs">Install</span>
          </button>

          <button
            type="button"
            className="top-icon-btn"
            onClick={() => setApiKeyOpen(true)}
            title="Google Maps API Key Setup"
          >
            <KeyRound size={15} />
          </button>

          <button
            type="button"
            className="top-icon-btn profile-btn"
            onClick={() => setProfileOpen(true)}
            style={{ borderColor: profile.color }}
            title="Edit rider name, icon, color & room code"
          >
            <span>{profile.icon}</span>
            <span className="profile-btn-name">{profile.name}</span>
            <User size={13} />
          </button>
        </div>
      </header>

      {/* Main Map / Offline Radar / Welcome Screen */}
      {showWorkspace ? (
        <>
          {usingGoogleMap ? (
            <APIProvider apiKey={activeApiKey} libraries={['places', 'routes', 'marker']}>
              <LiveRideMap
                mapId={MAP_ID}
                mapType={mapType}
                showTraffic={showTraffic}
                riders={allRiders}
                selfId={profile.id}
                selfPosition={selfPosition}
                selfHeading={gpsFix?.heading ?? null}
                destination={destination}
                travelMode={travelMode}
                selectedRouteIndex={selectedRouteIndex}
                recalcToken={recalcToken}
                isNavigating={isNavigating}
                followMode={followMode}
                pinModeActive={pinModeActive}
                mapCommand={mapCommand}
                onUserDragMap={() => setFollowMode(false)}
                onMapClickPickDestination={handleMapClickPickDest}
                onRouteComputed={setRouteSummary}
                onRouteLoading={setRouteLoading}
                onRouteError={setRouteError}
                onFocusRider={handleFocusRider}
              />
              <div className="top-overlay-stack">
                {isNavigating ? (
                  <NavigationBanner
                    currentStep={currentStep}
                    nextStep={nextStep}
                    distanceToTurnMeters={distToTurnMeters}
                    remainingMeters={remainingMeters || routeSummary?.distanceMeters || 0}
                    remainingDurationMs={remainingDurationMs}
                    offRoute={offRoute}
                    voiceEnabled={voiceEnabled}
                    onToggleVoice={() => setVoiceEnabled((v) => !v)}
                    onRecalculate={() => setRecalcToken((t) => t + 1)}
                    onToggleSteps={() => setStepsOpen((v) => !v)}
                    onStop={handleStopNavigation}
                  />
                ) : (
                  <DestinationSearch
                    destination={destination}
                    travelMode={travelMode}
                    selfPosition={selfPosition}
                    pinModeActive={pinModeActive}
                    hasApiKey={Boolean(activeApiKey)}
                    alternatives={routeSummary?.alternatives}
                    selectedRouteIndex={selectedRouteIndex}
                    onSelectRouteIndex={setSelectedRouteIndex}
                    onOpenApiKey={() => setApiKeyOpen(true)}
                    onTogglePinMode={() => setPinModeActive((v) => !v)}
                    onSelectDestination={handleSelectDestination}
                    onClearDestination={handleClearDestination}
                    onChangeTravelMode={handleChangeTravelMode}
                    onShareDirections={() => {
                      setShareMode('directions');
                      setShareOpen(true);
                    }}
                    onShareLocation={() => {
                      setShareMode('location');
                      setShareOpen(true);
                    }}
                  />
                )}
                {geoError && (
                  <div className="geo-warning glass-panel">
                    <AlertTriangle size={15} />
                    <span>{geoError}</span>
                    {permissionState === 'denied' && (
                      <button type="button" onClick={() => setManualFix(12.9716, 77.5946, 0)}>
                        Use Demo Start
                      </button>
                    )}
                  </div>
                )}
              </div>
            </APIProvider>
          ) : (
            <>
              <OfflineRadarCanvas
                riders={allRiders}
                selfId={profile.id}
                selfPosition={selfPosition}
                destination={destination}
                routeSummary={routeSummary}
                isDemoPreview={demoPreviewActive && !activeApiKey}
                pinModeActive={pinModeActive}
                onOpenApiKey={() => setApiKeyOpen(true)}
                onFocusRider={handleFocusRider}
                onMapClickPickDestination={handleMapClickPickDest}
              />
              <div className="top-overlay-stack">
                {isNavigating ? (
                  <NavigationBanner
                    currentStep={currentStep}
                    nextStep={nextStep}
                    distanceToTurnMeters={distToTurnMeters}
                    remainingMeters={remainingMeters || routeSummary?.distanceMeters || 0}
                    remainingDurationMs={remainingDurationMs}
                    offRoute={offRoute}
                    voiceEnabled={voiceEnabled}
                    onToggleVoice={() => setVoiceEnabled((v) => !v)}
                    onRecalculate={() => setRecalcToken((t) => t + 1)}
                    onToggleSteps={() => setStepsOpen((v) => !v)}
                    onStop={handleStopNavigation}
                  />
                ) : (
                  <DestinationSearch
                    destination={destination}
                    travelMode={travelMode}
                    selfPosition={selfPosition}
                    pinModeActive={pinModeActive}
                    offlineOrDemo
                    hasApiKey={Boolean(activeApiKey)}
                    onOpenApiKey={() => setApiKeyOpen(true)}
                    onTogglePinMode={() => setPinModeActive((v) => !v)}
                    onSelectDestination={handleSelectDestination}
                    onClearDestination={handleClearDestination}
                    onChangeTravelMode={handleChangeTravelMode}
                    onShareDirections={() => {
                      setShareMode('directions');
                      setShareOpen(true);
                    }}
                    onShareLocation={() => {
                      setShareMode('location');
                      setShareOpen(true);
                    }}
                  />
                )}
              </div>
            </>
          )}

          <StepsDrawer
            open={stepsOpen}
            steps={routeSummary?.steps ?? []}
            activeStepIndex={activeStepIndex}
            destinationName={destination?.name || 'Destination'}
            googleMapsDirUrl={googleMapsDirUrl}
            onClose={() => setStepsOpen(false)}
          />

          <RiderBar
            riders={allRiders}
            selfId={profile.id}
            selfPosition={selfPosition}
            destination={destination}
            routeSummary={routeSummary}
            routeLoading={routeLoading}
            routeError={routeError}
            isNavigating={isNavigating}
            demoActive={demoActive}
            showMapLayerControls={usingGoogleMap}
            mapType={mapType}
            showTraffic={showTraffic}
            onCycleMapType={() =>
              setMapType((prev) =>
                prev === 'roadmap' ? 'satellite' : prev === 'satellite' ? 'terrain' : 'roadmap'
              )
            }
            onToggleTraffic={() => setShowTraffic((v) => !v)}
            googleMapsDirUrl={googleMapsDirUrl}
            onStartNavigation={handleStartNavigation}
            onStopNavigation={handleStopNavigation}
            onShareDirections={() => {
              setShareMode('directions');
              setShareOpen(true);
            }}
            onShareLocation={() => {
              setShareMode('location');
              setShareOpen(true);
            }}
            onFocusRider={handleFocusRider}
            onFitGroup={handleFitGroup}
            onRecenter={handleRecenter}
            onToggleDemo={() => {
              setDemoActive((v) => {
                const next = !v;
                pushToast(
                  next
                    ? 'Added 3 simulated demo riders! Tap Distances or Start to test.'
                    : 'Demo riders removed.'
                );
                return next;
              });
            }}
            onQuickPing={handleQuickPing}
            onOpenDistances={() => setDistancesOpen(true)}
            onOpenOffline={() => setOfflineOpen(true)}
          />
        </>
      ) : (
        <div className="setup-screen">
          <div className="setup-card glass-panel">
            <div className="setup-badge">Ready to Ride — Android, iOS, Windows & Mac</div>
            <h1>RideSync — Live Group Navigation</h1>
            <p className="setup-lead">
              Every friend’s icon and accurate distance stays visible on the map{' '}
              <strong>even after you press Start</strong> for turn-by-turn navigation — with
              offline hill-station route downloads, compass edge arrows, guided tutorial, and
              one-tap WhatsApp/Telegram/Facebook/Gmail/QR sharing.
            </p>

            <div className="setup-highlight-grid">
              <div>
                <MapPin size={18} />
                <strong>Share Location & Route</strong>
                <span>Send one link to WhatsApp, Telegram, Facebook, Gmail, or QR.</span>
              </div>
              <div>
                <Navigation size={18} />
                <strong>Never Lose Friends</strong>
                <span>Live distances between everyone + compass arrows stay pinned.</span>
              </div>
              <div>
                <WifiOff size={18} />
                <strong>Hill-Station Offline Mode</strong>
                <span>Download routes & .GPX files locally for zero-signal rides.</span>
              </div>
            </div>

            <div className="setup-cta-row">
              <button
                type="button"
                className="btn-primary"
                onClick={launchFullDemo}
              >
                <Play size={16} /> Launch Live Demo (No Key Needed)
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setApiKeyOpen(true)}
              >
                <KeyRound size={16} /> Connect Google Maps Key
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setShareMode('location');
                  setShareOpen(true);
                }}
              >
                <Share2 size={16} /> Share Sheet
              </button>
            </div>
            <p className="setup-note">
              Click <strong>Launch Live Demo</strong> to test-run turning navigation, 3 moving
              friends, live pairwise distances, quick pings, offline route download, and
              WhatsApp/QR sharing immediately — or add your free{' '}
              <strong>Maps Demo Key</strong> to load live Google Maps tiles & Places!
            </p>
          </div>
        </div>
      )}

      {/* Toast Stack */}
      <div className="toast-stack" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast-item ${t.tone || 'info'}`}>
            {t.message}
          </div>
        ))}
      </div>

      {/* Modals */}
      <ShareModal
        open={shareOpen}
        payload={{
          mode: shareMode === 'directions' && destination ? 'directions' : 'location',
          roomId,
          sender: profile,
          senderPosition: selfPosition,
          destination,
          travelMode,
        }}
        onClose={() => setShareOpen(false)}
        onSwitchMode={(m) => setShareMode(m)}
        onNotify={(msg) => pushToast(msg)}
      />

      <ProfileModal
        open={profileOpen}
        profile={profile}
        roomId={roomId}
        onSave={handleSaveProfile}
        onOpenApiKey={() => setApiKeyOpen(true)}
        onClose={() => setProfileOpen(false)}
      />

      <ApiKeyModal
        open={apiKeyOpen}
        currentKey={savedKey}
        hasEnvKey={Boolean(ENV_API_KEY)}
        onSaveKey={handleSaveApiKey}
        onClose={() => setApiKeyOpen(false)}
      />

      <GroupDistancesModal
        open={distancesOpen}
        riders={allRiders}
        selfId={profile.id}
        destination={destination}
        onFocusRider={handleFocusRider}
        onClose={() => setDistancesOpen(false)}
      />

      <OfflineRoutesModal
        open={offlineOpen}
        savedRoutes={savedRoutes}
        currentDestination={destination}
        currentRoute={routeSummary}
        currentOrigin={selfPosition}
        travelMode={travelMode}
        roomId={roomId}
        offlineModeActive={offlineRadarMode}
        onSaveCurrent={handleSaveCurrentOffline}
        onLoadRoute={handleLoadOfflineRoute}
        onDeleteRoute={(id) => {
          setSavedRoutes(deleteOfflineRoute(id));
          pushToast('Deleted saved offline route.');
        }}
        onImported={(route) => {
          setSavedRoutes(loadSavedRoutes());
          handleLoadOfflineRoute(route);
        }}
        onToggleOfflineMode={() => setOfflineRadarMode((v) => !v)}
        onNotify={(msg, tone) => pushToast(msg, tone || 'info')}
        onClose={() => setOfflineOpen(false)}
      />

      <TutorialModal
        open={tutorialOpen}
        onClose={handleCloseTutorial}
        onOpenApiKey={() => setApiKeyOpen(true)}
        onReplayIntro={() => setShowSplash(true)}
        onLaunchDemo={!activeApiKey ? launchFullDemo : undefined}
      />

      <InstallModal
        open={installOpen}
        canPromptInstall={Boolean(installPrompt)}
        onTriggerInstall={() => void handleInstallPwa()}
        onClose={() => setInstallOpen(false)}
      />

      {showSplash && <SplashIntro onComplete={() => setShowSplash(false)} />}
    </div>
  );
}
