import { useEffect, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
} from '@vis.gl/react-google-maps';
import type {
  ComputedRouteSummary,
  LatLngPoint,
  RiderState,
  SharedDestination,
  TravelModeKey,
} from '../types';
import { formatDistance, formatRelativeTime, formatSpeedKmh, haversineMeters } from '../utils/geo';
import { RouteRenderer } from './RouteRenderer';
import { FriendCompassOverlay } from './FriendCompassOverlay';

interface MapCommand {
  type: 'pan' | 'fitBounds' | 'follow';
  target?: LatLngPoint;
  points?: LatLngPoint[];
  zoom?: number;
  nonce: number;
}

interface LiveRideMapProps {
  mapId: string;
  mapType: 'roadmap' | 'satellite' | 'terrain';
  showTraffic: boolean;
  riders: RiderState[];
  selfId: string;
  selfPosition: LatLngPoint | null;
  selfHeading: number | null;
  destination: SharedDestination | null;
  travelMode: TravelModeKey;
  selectedRouteIndex: number;
  recalcToken: number;
  isNavigating: boolean;
  followMode: boolean;
  pinModeActive: boolean;
  mapCommand: MapCommand | null;
  onUserDragMap: () => void;
  onMapClickPickDestination: (pt: LatLngPoint) => void;
  onRouteComputed: (summary: ComputedRouteSummary | null) => void;
  onRouteLoading: (loading: boolean) => void;
  onRouteError: (error: string | null) => void;
  onFocusRider: (rider: RiderState) => void;
}

function RiderMarkerItem({
  rider,
  isSelf,
  selfPosition,
}: {
  rider: RiderState;
  isSelf: boolean;
  selfPosition: LatLngPoint | null;
}) {
  const [open, setOpen] = useState(false);
  const [markerRef, marker] = useAdvancedMarkerRef();

  if (rider.lat === null || rider.lng === null) return null;

  const distFromMe =
    !isSelf && selfPosition
      ? haversineMeters(selfPosition, { lat: rider.lat, lng: rider.lng })
      : null;

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: rider.lat, lng: rider.lng }}
        zIndex={isSelf ? 900 : 800}
        onClick={() => setOpen(true)}
        title={`${rider.name}${isSelf ? ' (You)' : ''}`}
      >
        <div
          className={`rider-pin ${isSelf ? 'self' : ''} ${!rider.online && !rider.isSimulated ? 'offline' : ''}`}
        >
          {rider.heading !== null && (
            <div
              className="rider-heading-cone"
              style={{
                transform: `rotate(${rider.heading}deg)`,
                borderBottomColor: rider.color,
              }}
            />
          )}
          <div
            className="rider-pin-bubble"
            style={{
              borderColor: rider.color,
              boxShadow: `0 0 0 3px ${rider.color}40, 0 6px 16px rgba(0,0,0,0.45)`,
            }}
          >
            <span>{rider.icon}</span>
          </div>
          <div className="rider-pin-label" style={{ backgroundColor: rider.color }}>
            <strong>{isSelf ? 'You' : rider.name}</strong>
            {distFromMe !== null && (
              <span className="rider-pin-dist">{formatDistance(distFromMe)}</span>
            )}
          </div>
        </div>
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} onCloseClick={() => setOpen(false)}>
          <div className="info-window-card">
            <div className="iw-title">
              <span>{rider.icon}</span>
              <strong>
                {rider.name} {isSelf ? '(You)' : ''}
              </strong>
            </div>
            <div className="iw-meta">
              <div>Speed: {formatSpeedKmh(rider.speed)}</div>
              {distFromMe !== null && (
                <div>Distance from you: {formatDistance(distFromMe)}</div>
              )}
              <div>
                Status:{' '}
                {rider.isNavigating
                  ? 'Turn-by-turn nav active'
                  : rider.isSimulated
                    ? 'Demo rider'
                    : rider.online
                      ? 'Live'
                      : `Last seen ${formatRelativeTime(rider.updatedAt)}`}
              </div>
              {rider.accuracy !== null && (
                <div>GPS accuracy: ±{Math.round(rider.accuracy)} m</div>
              )}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function MapCameraController({
  mapCommand,
  followMode,
  isNavigating,
  selfPosition,
  selfHeading,
}: {
  mapCommand: MapCommand | null;
  followMode: boolean;
  isNavigating: boolean;
  selfPosition: LatLngPoint | null;
  selfHeading: number | null;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map || !mapCommand) return;
    if (mapCommand.type === 'pan' && mapCommand.target) {
      map.panTo(mapCommand.target);
      if (mapCommand.zoom) {
        map.setZoom(mapCommand.zoom);
      }
    } else if (mapCommand.type === 'fitBounds' && mapCommand.points && mapCommand.points.length > 0) {
      if (mapCommand.points.length === 1) {
        map.panTo(mapCommand.points[0]);
        map.setZoom(15);
      } else {
        const bounds = new google.maps.LatLngBounds();
        for (const p of mapCommand.points) bounds.extend(p);
        map.fitBounds(bounds, { top: 110, right: 56, bottom: 250, left: 56 });
      }
    }
  }, [map, mapCommand]);

  const selfLat = selfPosition?.lat ?? null;
  const selfLng = selfPosition?.lng ?? null;

  useEffect(() => {
    if (!map || !followMode || selfLat === null || selfLng === null) return;
    map.panTo({ lat: selfLat, lng: selfLng });
    if (isNavigating) {
      const currentZoom = map.getZoom() ?? 14;
      if (currentZoom < 16) map.setZoom(16);
      if (typeof selfHeading === 'number' && Number.isFinite(selfHeading)) {
        try {
          map.setHeading(selfHeading);
        } catch {
          // heading rotation is supported on vector maps
        }
      }
    }
  }, [map, followMode, isNavigating, selfLat, selfLng, selfHeading]);

  return null;
}

function MapLayerController({
  mapType,
  showTraffic,
}: {
  mapType: 'roadmap' | 'satellite' | 'terrain';
  showTraffic: boolean;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    map.setMapTypeId(mapType);
  }, [map, mapType]);

  useEffect(() => {
    if (!map) return;
    if (!showTraffic) return;
    const layer = new google.maps.TrafficLayer();
    layer.setMap(map);
    return () => {
      layer.setMap(null);
    };
  }, [map, showTraffic]);

  return null;
}

export function LiveRideMap({
  mapId,
  mapType,
  showTraffic,
  riders,
  selfId,
  selfPosition,
  selfHeading,
  destination,
  travelMode,
  selectedRouteIndex,
  recalcToken,
  isNavigating,
  followMode,
  pinModeActive,
  mapCommand,
  onUserDragMap,
  onMapClickPickDestination,
  onRouteComputed,
  onRouteLoading,
  onRouteError,
  onFocusRider,
}: LiveRideMapProps) {
  const defaultCenter = selfPosition ?? { lat: 12.9716, lng: 77.5946 };
  const friendRiders = riders.filter((r) => r.id !== selfId);

  return (
    <div className={`map-container ${pinModeActive ? 'pin-cursor' : ''}`}>
      <GoogleMap
        mapId={mapId || 'DEMO_MAP_ID'}
        defaultCenter={defaultCenter}
        defaultZoom={13}
        gestureHandling="greedy"
        disableDefaultUI
        zoomControl={false}
        mapTypeControl={false}
        streetViewControl={false}
        fullscreenControl={false}
        internalUsageAttributionIds={['gmp_git_agentskills_v1']}
        onDragstart={onUserDragMap}
        onClick={(ev) => {
          if (pinModeActive && ev.detail.latLng) {
            onMapClickPickDestination({
              lat: ev.detail.latLng.lat,
              lng: ev.detail.latLng.lng,
            });
          }
        }}
      >
        <MapLayerController mapType={mapType} showTraffic={showTraffic} />

        <MapCameraController
          mapCommand={mapCommand}
          followMode={followMode}
          isNavigating={isNavigating}
          selfPosition={selfPosition}
          selfHeading={selfHeading}
        />

        <RouteRenderer
          origin={selfPosition}
          destination={destination ? { lat: destination.lat, lng: destination.lng } : null}
          travelMode={travelMode}
          selectedRouteIndex={selectedRouteIndex}
          recalcToken={recalcToken}
          isNavigating={isNavigating}
          onRouteComputed={onRouteComputed}
          onRouteLoading={onRouteLoading}
          onRouteError={onRouteError}
        />

        {destination && (
          <AdvancedMarker
            position={{ lat: destination.lat, lng: destination.lng }}
            zIndex={700}
            title={destination.name}
          >
            <Pin
              background="#ef4444"
              borderColor="#450a0a"
              glyphColor="#fafafa"
              scale={1.3}
            />
          </AdvancedMarker>
        )}

        {/* CRITICAL: All riders stay rendered at ALL times, even during active navigation */}
        {riders.map((rider) => (
          <RiderMarkerItem
            key={rider.id}
            rider={rider}
            isSelf={rider.id === selfId}
            selfPosition={selfPosition}
          />
        ))}

        {/* Off-screen compass indicators so friends who ride off-screen never "disappear" */}
        <FriendCompassOverlay
          riders={friendRiders}
          selfPosition={selfPosition}
          onFocusRider={onFocusRider}
        />
      </GoogleMap>
    </div>
  );
}
