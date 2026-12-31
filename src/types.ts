export type TravelModeKey = 'DRIVING' | 'TWO_WHEELER' | 'BICYCLING' | 'WALKING';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface RiderProfile {
  id: string;
  name: string;
  icon: string;
  color: string;
}

export interface RiderState extends RiderProfile {
  lat: number | null;
  lng: number | null;
  heading: number | null;
  speed: number | null; // m/s
  accuracy: number | null; // meters
  isNavigating: boolean;
  sharingLocation: boolean;
  status: string;
  distanceToDestMeters: number | null;
  etaSeconds: number | null;
  online: boolean;
  updatedAt: number;
  isSimulated?: boolean;
}

export interface SharedDestination {
  name: string;
  address: string;
  lat: number;
  lng: number;
  placeId?: string;
  sharedByName?: string;
  sharedByIcon?: string;
  sharedById?: string;
  sharedAt?: number;
}

export interface RouteStepInfo {
  index: number;
  instructions: string;
  maneuver: string;
  distanceMeters: number;
  durationMillis: number;
  startLocation: LatLngPoint | null;
  endLocation: LatLngPoint | null;
  path: LatLngPoint[];
}

export interface RouteOptionSummary {
  index: number;
  label: string;
  distanceMeters: number;
  durationMillis: number;
  path: LatLngPoint[];
  steps: RouteStepInfo[];
}

export interface ComputedRouteSummary {
  distanceMeters: number;
  durationMillis: number;
  path: LatLngPoint[];
  steps: RouteStepInfo[];
  travelModeUsed: TravelModeKey;
  fallbackNotice?: string;
  alternatives?: RouteOptionSummary[];
  selectedIndex?: number;
}

export interface RidePing {
  id: string;
  riderId: string;
  riderName: string;
  riderIcon: string;
  riderColor: string;
  kind: string;
  message: string;
  lat: number | null;
  lng: number | null;
  createdAt: number;
}

export type SyncStatus = 'connecting' | 'live' | 'local' | 'reconnecting';

export interface SharePayload {
  mode: 'location' | 'directions';
  roomId: string;
  sender: RiderProfile;
  senderPosition: LatLngPoint | null;
  destination: SharedDestination | null;
  travelMode: TravelModeKey;
}

export interface SavedOfflineRoute {
  id: string;
  roomId: string;
  title: string;
  destination: SharedDestination;
  origin: LatLngPoint | null;
  travelMode: TravelModeKey;
  distanceMeters: number;
  durationMillis: number;
  path: LatLngPoint[];
  steps: RouteStepInfo[];
  savedAt: number;
  /** Enforces 30-day cache expiry aligned with Google Maps Platform caching terms */
  expiresAt: number;
}

