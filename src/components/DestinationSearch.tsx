import { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  Bike,
  Car,
  Crosshair,
  Footprints,
  Fuel,
  KeyRound,
  Loader2,
  MapPin,
  Search,
  Share2,
  Utensils,
  Wrench,
  X,
  Hospital,
  Coffee,
} from 'lucide-react';
import type {
  LatLngPoint,
  RouteOptionSummary,
  SharedDestination,
  TravelModeKey,
} from '../types';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import { formatDistance, formatDuration } from '../utils/geo';

interface DestinationSearchProps {
  destination: SharedDestination | null;
  travelMode: TravelModeKey;
  selfPosition: LatLngPoint | null;
  pinModeActive: boolean;
  offlineOrDemo?: boolean;
  hasApiKey?: boolean;
  alternatives?: RouteOptionSummary[];
  selectedRouteIndex?: number;
  onSelectRouteIndex?: (index: number) => void;
  onOpenApiKey?: () => void;
  onTogglePinMode: () => void;
  onSelectDestination: (dest: SharedDestination) => void;
  onClearDestination: () => void;
  onChangeTravelMode: (mode: TravelModeKey) => void;
  onShareDirections: () => void;
  onShareLocation: () => void;
  disabled?: boolean;
}

const TRAVEL_MODES: Array<{
  key: TravelModeKey;
  label: string;
  icon: typeof Car;
}> = [
  { key: 'DRIVING', label: 'Car', icon: Car },
  { key: 'TWO_WHEELER', label: 'Bike', icon: Bike },
  { key: 'BICYCLING', label: 'Cycle', icon: Bike },
  { key: 'WALKING', label: 'Walk', icon: Footprints },
];

const NEARBY_CHIPS = [
  { key: 'fuel', label: 'Fuel', query: 'petrol pump fuel station', icon: Fuel },
  { key: 'food', label: 'Food', query: 'restaurant dhaba', icon: Utensils },
  { key: 'cafe', label: 'Tea/Cafe', query: 'tea stall coffee cafe', icon: Coffee },
  { key: 'garage', label: 'Garage', query: 'bike car puncture repair garage', icon: Wrench },
  { key: 'hospital', label: 'Hospital', query: 'hospital emergency clinic', icon: Hospital },
];

function PlacesSearchInner({
  destination,
  selfPosition,
  disabled,
  onSelectDestination,
  nearbyRequest,
  onNearbyDone,
}: {
  destination: SharedDestination | null;
  selfPosition: LatLngPoint | null;
  disabled?: boolean;
  onSelectDestination: (dest: SharedDestination) => void;
  nearbyRequest: { query: string; nonce: number } | null;
  onNearbyDone: () => void;
}) {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [fetchingPlace, setFetchingPlace] = useState(false);
  const [nearbyResults, setNearbyResults] = useState<google.maps.places.Place[]>([]);
  const [nearbyError, setNearbyError] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  const { suggestions, isLoading, error, retry, resetSession } =
    useAutocompleteSuggestions(query, selfPosition);

  useEffect(() => {
    const onOutsideClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutsideClick);
    return () => document.removeEventListener('mousedown', onOutsideClick);
  }, []);

  // Run one-shot Place.searchByText when rider taps a Fuel/Food/Garage chip
  useEffect(() => {
    if (!nearbyRequest || !placesLib) return;
    let cancelled = false;
    setFetchingPlace(true);
    setNearbyError(null);
    setDropdownOpen(true);

    placesLib.Place.searchByText({
      textQuery: nearbyRequest.query,
      fields: ['displayName', 'formattedAddress', 'location', 'id'],
      maxResultCount: 5,
      ...(selfPosition
        ? {
            locationBias: {
              center: selfPosition,
              radius: 15000,
            },
          }
        : {}),
    })
      .then((res) => {
        if (cancelled) return;
        setNearbyResults(res.places ?? []);
        setFetchingPlace(false);
        onNearbyDone();
      })
      .catch((err) => {
        if (cancelled) return;
        setNearbyError(err instanceof Error ? err.message : 'Nearby search failed.');
        setNearbyResults([]);
        setFetchingPlace(false);
        onNearbyDone();
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nearbyRequest?.nonce, placesLib]);

  const handleSuggestionSelect = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      const place = suggestion.placePrediction.toPlace();
      setFetchingPlace(true);
      try {
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location', 'id'],
        });
        const loc = place.location;
        if (!loc) throw new Error('Selected place has no coordinates.');
        onSelectDestination({
          name: place.displayName || suggestion.placePrediction.text.text,
          address: place.formattedAddress || '',
          lat: loc.lat(),
          lng: loc.lng(),
          placeId: place.id || suggestion.placePrediction.placeId || undefined,
        });
        setQuery('');
        setNearbyResults([]);
        setDropdownOpen(false);
        resetSession();
      } catch (err) {
        console.error('Failed to fetch place details:', err);
      } finally {
        setFetchingPlace(false);
      }
    },
    [placesLib, onSelectDestination, resetSession]
  );

  const handleNearbyPick = (place: google.maps.places.Place) => {
    const loc = place.location;
    if (!loc) return;
    onSelectDestination({
      name: place.displayName || 'Nearby Spot',
      address: place.formattedAddress || '',
      lat: loc.lat(),
      lng: loc.lng(),
      placeId: place.id || undefined,
    });
    setNearbyResults([]);
    setDropdownOpen(false);
  };

  return (
    <div ref={boxRef} style={{ flex: 1, minWidth: 0, position: 'relative' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <input
          type="text"
          className="search-input"
          value={query}
          disabled={disabled}
          onFocus={() => setDropdownOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setNearbyResults([]);
            setNearbyError(null);
            setDropdownOpen(true);
          }}
          placeholder={
            destination
              ? `Search or replace: ${destination.name}`
              : 'Search destination (Google Places)...'
          }
          aria-label="Search ride destination"
        />
        {(isLoading || fetchingPlace) && <Loader2 size={16} className="spin muted-icon" />}
        {query && (
          <button
            type="button"
            className="icon-inline-btn"
            onClick={() => {
              setQuery('');
              setNearbyResults([]);
              resetSession();
            }}
            aria-label="Clear search text"
          >
            <X size={16} />
          </button>
        )}
      </div>

      {dropdownOpen && (query.trim().length >= 2 || nearbyResults.length > 0 || nearbyError) && (
        <div className="suggestions-dropdown floating-dropdown" role="listbox">
          {nearbyError && (
            <div className="suggestion-error">
              <span>{nearbyError}</span>
            </div>
          )}
          {nearbyResults.map((place) => (
            <button
              key={place.id || place.displayName}
              type="button"
              className="suggestion-item"
              role="option"
              onClick={() => handleNearbyPick(place)}
            >
              <MapPin size={16} className="suggestion-pin" />
              <div className="suggestion-text">
                <strong>{place.displayName}</strong>
                {place.formattedAddress && <span>{place.formattedAddress}</span>}
              </div>
            </button>
          ))}
          {query.trim().length >= 2 && error && (
            <div className="suggestion-error">
              <span>Search error. Check that Places API (New) is enabled on your key.</span>
              <button type="button" onClick={retry}>
                Retry
              </button>
            </div>
          )}
          {query.trim().length >= 2 && !error && !isLoading && suggestions.length === 0 && (
            <div className="suggestion-empty">No matching places found.</div>
          )}
          {suggestions.map((s) => {
            const pred = s.placePrediction;
            if (!pred) return null;
            return (
              <button
                key={pred.placeId || pred.text.text}
                type="button"
                className="suggestion-item"
                role="option"
                onClick={() => void handleSuggestionSelect(s)}
              >
                <MapPin size={16} className="suggestion-pin" />
                <div className="suggestion-text">
                  <strong>{pred.mainText?.text || pred.text.text}</strong>
                  {pred.secondaryText?.text && <span>{pred.secondaryText.text}</span>}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function DestinationSearch({
  destination,
  travelMode,
  selfPosition,
  pinModeActive,
  offlineOrDemo = false,
  hasApiKey = false,
  alternatives = [],
  selectedRouteIndex = 0,
  onSelectRouteIndex,
  onOpenApiKey,
  onTogglePinMode,
  onSelectDestination,
  onClearDestination,
  onChangeTravelMode,
  onShareDirections,
  onShareLocation,
  disabled = false,
}: DestinationSearchProps) {
  const [fallbackQuery, setFallbackQuery] = useState('');
  const [fallbackOpen, setFallbackOpen] = useState(false);
  const [nearbyRequest, setNearbyRequest] = useState<{ query: string; nonce: number } | null>(
    null
  );

  return (
    <div className="search-panel glass-panel">
      <div className="search-input-row">
        <Search size={18} className="search-icon" />
        {offlineOrDemo ? (
          <div style={{ flex: 1, minWidth: 0, position: 'relative' }}>
            <input
              type="text"
              className="search-input"
              value={fallbackQuery}
              onFocus={() => setFallbackOpen(true)}
              onChange={(e) => {
                setFallbackQuery(e.target.value);
                setFallbackOpen(true);
              }}
              placeholder={
                hasApiKey
                  ? 'Offline — connect internet to search Google Places'
                  : 'Type destination (Connect Google Maps key to search)...'
              }
              aria-label="Search destination"
            />
            {fallbackOpen && (
              <div className="suggestions-dropdown floating-dropdown">
                <div className="key-needed-card">
                  <div>
                    <strong>
                      {hasApiKey
                        ? 'You are in Offline Radar / Demo View'
                        : 'Google Maps API Key Required for Live Search'}
                    </strong>
                    <span>
                      {hasApiKey
                        ? 'Switch back to Google Maps view to search real streets & traffic.'
                        : 'Connect your free Maps Demo Key (30 sec, no billing card) to unlock real Google Maps background, live search, traffic & routes.'}
                    </span>
                  </div>
                  <div className="key-needed-actions">
                    {!hasApiKey && onOpenApiKey && (
                      <button
                        type="button"
                        className="btn-primary sm"
                        onClick={() => {
                          setFallbackOpen(false);
                          onOpenApiKey();
                        }}
                      >
                        <KeyRound size={14} /> Connect Key
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-secondary sm"
                      onClick={() => {
                        setFallbackOpen(false);
                        onTogglePinMode();
                      }}
                    >
                      <Crosshair size={14} /> Pin on Radar
                    </button>
                    <button
                      type="button"
                      className="icon-inline-btn"
                      onClick={() => setFallbackOpen(false)}
                      aria-label="Close prompt"
                    >
                      <X size={15} />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <PlacesSearchInner
            destination={destination}
            selfPosition={selfPosition}
            disabled={disabled}
            onSelectDestination={onSelectDestination}
            nearbyRequest={nearbyRequest}
            onNearbyDone={() => setNearbyRequest(null)}
          />
        )}
        <button
          type="button"
          className={`pin-mode-btn ${pinModeActive ? 'active' : ''}`}
          onClick={onTogglePinMode}
          title={
            pinModeActive
              ? 'Tap anywhere on the map to drop destination pin'
              : 'Tap map to pin a custom meetup spot'
          }
          aria-label="Pin destination on map"
        >
          <Crosshair size={17} />
        </button>
      </div>

      {!offlineOrDemo && (
        <div className="nearby-chips-row" aria-label="Quick nearby search">
          {NEARBY_CHIPS.map(({ key, label, query, icon: Icon }) => (
            <button
              key={key}
              type="button"
              className="nearby-chip"
              onClick={() => setNearbyRequest({ query, nonce: Date.now() })}
            >
              <Icon size={12} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      )}

      {pinModeActive && (
        <div className="pin-mode-hint">
          <MapPin size={14} /> Tap anywhere on the map to set the group destination!
        </div>
      )}

      <div className="search-actions-row">
        <div className="mode-pills" role="group" aria-label="Travel mode">
          {TRAVEL_MODES.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              className={`mode-pill ${travelMode === key ? 'active' : ''}`}
              onClick={() => onChangeTravelMode(key)}
            >
              <Icon size={13} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="quick-share-pills">
          <button
            type="button"
            className="mini-share-btn"
            onClick={onShareLocation}
            title="Share your live location & room link"
          >
            <MapPin size={13} />
            <span>Location</span>
          </button>
          <button
            type="button"
            className={`mini-share-btn primary ${destination ? 'glow' : ''}`}
            onClick={onShareDirections}
            disabled={!destination}
            title="Share live directions & destination to group chat"
          >
            <Share2 size={13} />
            <span>Directions</span>
          </button>
        </div>
      </div>

      {alternatives.length > 1 && onSelectRouteIndex && (
        <div className="alt-routes-row" role="group" aria-label="Route alternatives">
          {alternatives.map((opt) => (
            <button
              key={opt.index}
              type="button"
              className={`alt-route-pill ${selectedRouteIndex === opt.index ? 'active' : ''}`}
              onClick={() => onSelectRouteIndex(opt.index)}
            >
              <strong>{opt.label}</strong>
              <span>
                {formatDuration(opt.durationMillis)} · {formatDistance(opt.distanceMeters)}
              </span>
            </button>
          ))}
        </div>
      )}

      {destination && (
        <div className="active-dest-bar">
          <div className="active-dest-info">
            <span className="dest-badge">DEST</span>
            <div>
              <strong>{destination.name}</strong>
              {destination.sharedByName && (
                <span className="dest-shared-by">
                  Shared by {destination.sharedByIcon || '📍'} {destination.sharedByName}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            className="icon-inline-btn"
            onClick={onClearDestination}
            title="Clear destination"
            aria-label="Clear destination"
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
