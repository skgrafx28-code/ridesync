import {
  ChevronUp,
  ChevronDown,
  LocateFixed,
  Navigation,
  Share2,
  MapPin,
  Users,
  Bot,
  Megaphone,
  ExternalLink,
  Square,
  ArrowLeftRight,
  Download,
  Layers,
  Activity,
} from 'lucide-react';
import { useState } from 'react';
import type { ComputedRouteSummary, LatLngPoint, RiderState, SharedDestination } from '../types';
import {
  formatDistance,
  formatDuration,
  formatRelativeTime,
  formatSpeedKmh,
  haversineMeters,
} from '../utils/geo';

interface RiderBarProps {
  riders: RiderState[];
  selfId: string;
  selfPosition: LatLngPoint | null;
  destination: SharedDestination | null;
  routeSummary: ComputedRouteSummary | null;
  routeLoading: boolean;
  routeError: string | null;
  isNavigating: boolean;
  demoActive: boolean;
  showMapLayerControls?: boolean;
  mapType?: 'roadmap' | 'satellite' | 'terrain';
  showTraffic?: boolean;
  onCycleMapType?: () => void;
  onToggleTraffic?: () => void;
  googleMapsDirUrl: string | null;
  onStartNavigation: () => void;
  onStopNavigation: () => void;
  onShareDirections: () => void;
  onShareLocation: () => void;
  onFocusRider: (rider: RiderState) => void;
  onFitGroup: () => void;
  onRecenter: () => void;
  onToggleDemo: () => void;
  onQuickPing: (kind: string, message: string) => void;
  onOpenDistances: () => void;
  onOpenOffline: () => void;
}

const QUICK_PINGS = [
  { kind: 'wait', label: 'Wait up!', message: 'Wait up a moment — catching up!' },
  { kind: 'fuel', label: 'Fuel stop', message: 'Stopping for fuel nearby.' },
  { kind: 'regroup', label: 'Regroup', message: 'Let us regroup at the next junction!' },
  { kind: 'omw', label: 'On my way', message: 'Rolling now — on my way!' },
  { kind: 'arrived', label: 'Arrived', message: 'Reached the destination!' },
];

export function RiderBar({
  riders,
  selfId,
  selfPosition,
  destination,
  routeSummary,
  routeLoading,
  routeError,
  isNavigating,
  demoActive,
  showMapLayerControls = false,
  mapType = 'roadmap',
  showTraffic = false,
  onCycleMapType,
  onToggleTraffic,
  googleMapsDirUrl,
  onStartNavigation,
  onStopNavigation,
  onShareDirections,
  onShareLocation,
  onFocusRider,
  onFitGroup,
  onRecenter,
  onToggleDemo,
  onQuickPing,
  onOpenDistances,
  onOpenOffline,
}: RiderBarProps) {
  const [expanded, setExpanded] = useState(true);
  const [pingOpen, setPingOpen] = useState(false);

  const otherRidersCount = riders.filter((r) => r.id !== selfId).length;

  return (
    <div className="bottom-dock">
      <div className="floating-map-controls">
        {showMapLayerControls && onToggleTraffic && (
          <button
            type="button"
            className={`fab-btn ${showTraffic ? 'active-red' : ''}`}
            onClick={onToggleTraffic}
            title="Toggle real-time Google Maps Traffic layer"
          >
            <Activity size={16} />
            <span>Traffic</span>
          </button>
        )}
        {showMapLayerControls && onCycleMapType && (
          <button
            type="button"
            className="fab-btn"
            onClick={onCycleMapType}
            title="Switch Map / Satellite / Terrain view"
          >
            <Layers size={16} />
            <span style={{ textTransform: 'capitalize' }}>{mapType === 'roadmap' ? 'Map' : mapType}</span>
          </button>
        )}
        <button
          type="button"
          className="fab-btn"
          onClick={onOpenOffline}
          title="Save routes offline or open Hill-Station GPS Radar"
        >
          <Download size={17} />
          <span>Offline</span>
        </button>
        <button
          type="button"
          className="fab-btn"
          onClick={onOpenDistances}
          title="View exact distances between every pair of friends"
        >
          <ArrowLeftRight size={17} />
          <span>Distances</span>
        </button>
        <button
          type="button"
          className={`fab-btn ${demoActive ? 'active' : ''}`}
          onClick={onToggleDemo}
          title={demoActive ? 'Remove simulated demo riders' : 'Simulate 3 moving friends on the map'}
        >
          <Bot size={17} />
          <span>{demoActive ? 'Stop' : 'Demo'}</span>
        </button>
        <button
          type="button"
          className="fab-btn"
          onClick={() => setPingOpen((v) => !v)}
          title="Send instant alert to group"
        >
          <Megaphone size={17} />
          <span>Ping</span>
        </button>
        <button
          type="button"
          className="fab-btn"
          onClick={onFitGroup}
          title="Zoom to fit all friends & destination"
        >
          <Users size={17} />
          <span>Fit</span>
        </button>
        <button
          type="button"
          className="fab-btn primary"
          onClick={onRecenter}
          title="Center on my live GPS location"
        >
          <LocateFixed size={19} />
        </button>
      </div>

      {pingOpen && (
        <div className="ping-palette glass-panel">
          {QUICK_PINGS.map((p) => (
            <button
              key={p.kind}
              type="button"
              className="ping-chip"
              onClick={() => {
                onQuickPing(p.kind, p.message);
                setPingOpen(false);
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      )}

      <div className="rider-sheet glass-panel">
        <div className="sheet-header" onClick={() => setExpanded((v) => !v)}>
          <div className="sheet-title-group">
            <span className="live-dot-sm" />
            <strong>
              {riders.length} {riders.length === 1 ? 'Rider' : 'Riders'} in Group
            </strong>
            {otherRidersCount === 0 && (
              <span className="sheet-hint">• Share link or tap Demo</span>
            )}
          </div>
          <button type="button" className="icon-inline-btn" aria-label="Toggle rider panel">
            {expanded ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
          </button>
        </div>

        {routeError && (
          <div className="sheet-alert error">{routeError}</div>
        )}
        {routeSummary?.fallbackNotice && (
          <div className="sheet-alert info">{routeSummary.fallbackNotice}</div>
        )}

        {expanded && (
          <div className="rider-chips-scroll">
            {riders.map((rider) => {
              const isSelf = rider.id === selfId;
              const distFromMe =
                !isSelf && selfPosition && rider.lat !== null && rider.lng !== null
                  ? haversineMeters(selfPosition, { lat: rider.lat, lng: rider.lng })
                  : null;
              return (
                <button
                  key={rider.id}
                  type="button"
                  className={`rider-chip ${isSelf ? 'self' : ''} ${!rider.online && !rider.isSimulated ? 'offline' : ''}`}
                  style={{ borderColor: `${rider.color}88` }}
                  onClick={() => onFocusRider(rider)}
                >
                  <span
                    className="rider-chip-avatar"
                    style={{ backgroundColor: `${rider.color}26`, borderColor: rider.color }}
                  >
                    {rider.icon}
                  </span>
                  <div className="rider-chip-info">
                    <strong>
                      {rider.name} {isSelf ? '(You)' : ''}
                    </strong>
                    <span>
                      {isSelf
                        ? rider.speed != null
                          ? formatSpeedKmh(rider.speed)
                          : 'Sharing live'
                        : distFromMe != null
                          ? `${formatDistance(distFromMe)} away`
                          : 'No GPS yet'}
                      {' • '}
                      {rider.isNavigating
                        ? 'Navigating'
                        : rider.isSimulated
                          ? 'Demo'
                          : rider.online
                            ? 'Live'
                            : formatRelativeTime(rider.updatedAt)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <div className="primary-cta-bar">
          {!isNavigating ? (
            <>
              <button
                type="button"
                className="cta-btn secondary"
                onClick={onShareLocation}
                title="Share your live location"
              >
                <MapPin size={17} />
                <span>Share Location</span>
              </button>

              {destination ? (
                <>
                  <button
                    type="button"
                    className="cta-btn secondary"
                    onClick={onShareDirections}
                    title="Share directions & destination link"
                  >
                    <Share2 size={17} />
                    <span>Share Route</span>
                  </button>
                  <button
                    type="button"
                    className="cta-btn start"
                    onClick={onStartNavigation}
                    disabled={routeLoading}
                  >
                    <Navigation size={18} />
                    <span>
                      {routeLoading
                        ? 'Routing...'
                        : routeSummary
                          ? `Start (${formatDuration(routeSummary.durationMillis)})`
                          : 'Start Ride'}
                    </span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="cta-btn start muted"
                  onClick={onShareDirections}
                  disabled
                  title="Pick a destination first to share or start directions"
                >
                  <Navigation size={17} />
                  <span>Pick Destination</span>
                </button>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                className="cta-btn secondary"
                onClick={onShareDirections}
              >
                <Share2 size={17} />
                <span>Share Live</span>
              </button>
              {googleMapsDirUrl && (
                <a
                  href={googleMapsDirUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="cta-btn secondary"
                  title="Open route in native Google Maps app"
                >
                  <ExternalLink size={16} />
                  <span>Google Maps</span>
                </a>
              )}
              <button
                type="button"
                className="cta-btn stop"
                onClick={onStopNavigation}
              >
                <Square size={15} fill="currentColor" />
                <span>End Ride</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
