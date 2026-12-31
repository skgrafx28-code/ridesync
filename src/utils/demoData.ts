import type { ComputedRouteSummary, LatLngPoint, SharedDestination } from '../types';

/**
 * Generates a purely synthetic demo ride loop around a reference center
 * so users can test-run navigation, offline radar, moving friends, pairwise
 * distances, sharing, and offline route downloads before adding a Maps API key.
 */
export function buildSyntheticDemoRide(base: LatLngPoint = { lat: 0.0, lng: 0.0 }): {
  origin: LatLngPoint;
  destination: SharedDestination;
  route: ComputedRouteSummary;
} {
  // Neutral scenic synthetic offset grid (~3.8 km curved ridge route)
  const origin: LatLngPoint = { lat: base.lat, lng: base.lng };
  const path: LatLngPoint[] = [
    { lat: origin.lat + 0.0, lng: origin.lng + 0.0 },
    { lat: origin.lat + 0.004, lng: origin.lng + 0.0015 },
    { lat: origin.lat + 0.008, lng: origin.lng + 0.003 },
    { lat: origin.lat + 0.011, lng: origin.lng + 0.0075 },
    { lat: origin.lat + 0.014, lng: origin.lng + 0.011 },
    { lat: origin.lat + 0.018, lng: origin.lng + 0.0125 },
    { lat: origin.lat + 0.022, lng: origin.lng + 0.016 },
    { lat: origin.lat + 0.026, lng: origin.lng + 0.021 },
    { lat: origin.lat + 0.0295, lng: origin.lng + 0.026 },
    { lat: origin.lat + 0.032, lng: origin.lng + 0.031 },
  ];

  const destination: SharedDestination = {
    name: 'Hilltop Viewpoint (Demo Route)',
    address: 'Simulated ridge route for live app preview',
    lat: path[path.length - 1].lat,
    lng: path[path.length - 1].lng,
    sharedByName: 'Demo Host',
    sharedByIcon: '🏁',
    sharedById: 'demo-host',
    sharedAt: Date.now(),
  };

  const steps = [
    {
      index: 0,
      instructions: 'Head northeast from the meetup point along Main Ridge Rd (Demo)',
      maneuver: 'STRAIGHT',
      distanceMeters: 960,
      durationMillis: 120000,
      startLocation: path[0],
      endLocation: path[2],
      path: path.slice(0, 3),
    },
    {
      index: 1,
      instructions: 'Turn right onto Valley Overlook Loop (Demo)',
      maneuver: 'TURN_RIGHT',
      distanceMeters: 1120,
      durationMillis: 150000,
      startLocation: path[2],
      endLocation: path[5],
      path: path.slice(2, 6),
    },
    {
      index: 2,
      instructions: 'Bear slight right toward Summit Hairpin (Demo)',
      maneuver: 'SLIGHT_RIGHT',
      distanceMeters: 1380,
      durationMillis: 185000,
      startLocation: path[5],
      endLocation: path[8],
      path: path.slice(5, 9),
    },
    {
      index: 3,
      instructions: 'Arrive at Hilltop Viewpoint on your left (Demo)',
      maneuver: 'ARRIVE',
      distanceMeters: 620,
      durationMillis: 85000,
      startLocation: path[8],
      endLocation: path[9],
      path: path.slice(8, 10),
    },
  ];

  return {
    origin,
    destination,
    route: {
      distanceMeters: 4080,
      durationMillis: 540000,
      path,
      steps,
      travelModeUsed: 'TWO_WHEELER',
    },
  };
}
