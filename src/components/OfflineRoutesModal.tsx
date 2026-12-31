import { useRef } from 'react';
import {
  Download,
  FileJson,
  MapPin,
  Trash2,
  Upload,
  WifiOff,
  X,
  Compass,
} from 'lucide-react';
import type {
  ComputedRouteSummary,
  LatLngPoint,
  SavedOfflineRoute,
  SharedDestination,
  TravelModeKey,
} from '../types';
import {
  downloadRouteAsGpx,
  downloadRouteAsJson,
  importOfflineRouteJson,
} from '../utils/offline';
import { formatDistance, formatDuration } from '../utils/geo';

interface OfflineRoutesModalProps {
  open: boolean;
  savedRoutes: SavedOfflineRoute[];
  currentDestination: SharedDestination | null;
  currentRoute: ComputedRouteSummary | null;
  currentOrigin: LatLngPoint | null;
  travelMode: TravelModeKey;
  roomId: string;
  offlineModeActive: boolean;
  onSaveCurrent: () => void;
  onLoadRoute: (route: SavedOfflineRoute) => void;
  onDeleteRoute: (id: string) => void;
  onImported: (route: SavedOfflineRoute) => void;
  onToggleOfflineMode: () => void;
  onNotify: (msg: string, tone?: 'info' | 'warn') => void;
  onClose: () => void;
}

export function OfflineRoutesModal({
  open,
  savedRoutes,
  currentDestination,
  currentRoute,
  offlineModeActive,
  onSaveCurrent,
  onLoadRoute,
  onDeleteRoute,
  onImported,
  onToggleOfflineMode,
  onNotify,
  onClose,
}: OfflineRoutesModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = importOfflineRouteJson(text);
      if (!imported) {
        onNotify('Invalid RideSync route file (.ridesync.json).', 'warn');
        return;
      }
      onImported(imported);
      onNotify(`Imported offline route: ${imported.title}`);
    } catch {
      onNotify('Could not read the selected file.', 'warn');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card offline-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>Offline Routes & Hill-Station Mode</h3>
            <p className="modal-subtitle">
              Download routes locally so turn-by-turn steps & GPS compass work with zero signal
            </p>
          </div>
          <button
            type="button"
            className="icon-circle-btn"
            onClick={onClose}
            aria-label="Close offline routes dialog"
          >
            <X size={18} />
          </button>
        </div>

        <div className="info-banner info">
          <WifiOff size={16} />
          <span>
            <strong>How no-network mode works:</strong> Your own GPS works off satellites
            with zero signal. Saved routes stay stored up to 30 days. Friends’ live updates
            show their <em>last known pin</em>{' '}while offline and auto-sync the moment signal returns.
          </span>
        </div>

        <div className="offline-actions-grid">
          <button
            type="button"
            className="btn-primary"
            disabled={!currentDestination}
            onClick={onSaveCurrent}
          >
            <Download size={16} />
            Save Current Route Offline
          </button>

          <button
            type="button"
            className="btn-secondary"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={16} />
            Import Route File
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.ridesync.json"
            style={{ display: 'none' }}
            onChange={(e) => void handleImportFile(e)}
          />
        </div>

        <button
          type="button"
          className={`btn-secondary full-width ${offlineModeActive ? 'active-outline' : ''}`}
          onClick={() => {
            onToggleOfflineMode();
            onClose();
          }}
        >
          <Compass size={16} />
          {offlineModeActive
            ? 'Switch Back to Google Maps View'
            : 'Open Offline GPS Radar Canvas'}
        </button>

        {currentDestination && currentRoute && (
          <div className="saved-route-note">
            Active: <strong>{currentDestination.name}</strong> •{' '}
            {formatDistance(currentRoute.distanceMeters)} •{' '}
            {formatDuration(currentRoute.durationMillis)} ({currentRoute.steps.length} steps)
          </div>
        )}

        <div className="dist-section">
          <h4>Saved Offline Routes ({savedRoutes.length})</h4>
          {savedRoutes.length === 0 ? (
            <div className="empty-inline">
              <MapPin size={16} /> No saved routes yet. Select a destination and tap{' '}
              <strong>Save Current Route Offline</strong> before entering low-network areas.
            </div>
          ) : (
            <div className="saved-routes-list">
              {savedRoutes.map((route) => {
                const daysLeft = Math.max(
                  1,
                  Math.ceil((route.expiresAt - Date.now()) / (1000 * 60 * 60 * 24))
                );
                return (
                  <div key={route.id} className="saved-route-card">
                    <div className="saved-route-top">
                      <div>
                        <strong>{route.title}</strong>
                        <span>
                          {formatDistance(route.distanceMeters)} •{' '}
                          {formatDuration(route.durationMillis)} • {route.steps.length} steps •{' '}
                          expires in {daysLeft}d
                        </span>
                      </div>
                      <button
                        type="button"
                        className="icon-inline-btn"
                        onClick={() => onDeleteRoute(route.id)}
                        title="Delete saved route"
                        aria-label={`Delete ${route.title}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    <div className="saved-route-btns">
                      <button
                        type="button"
                        className="btn-primary sm"
                        onClick={() => {
                          onLoadRoute(route);
                          onClose();
                        }}
                      >
                        Load Route
                      </button>
                      <button
                        type="button"
                        className="btn-secondary sm"
                        onClick={() => {
                          downloadRouteAsJson(route);
                          onNotify('Downloaded .ridesync.json — share it in WhatsApp/Telegram!');
                        }}
                      >
                        <FileJson size={14} /> Share File
                      </button>
                      <button
                        type="button"
                        className="btn-secondary sm"
                        onClick={() => {
                          downloadRouteAsGpx(route);
                          onNotify('Exported standard .gpx route file!');
                        }}
                      >
                        <Download size={14} /> GPX
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
