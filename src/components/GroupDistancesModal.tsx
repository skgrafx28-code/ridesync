import { Users, X, ArrowLeftRight, Flag, MapPin } from 'lucide-react';
import type { RiderState, SharedDestination } from '../types';
import { formatDistance, formatSpeedKmh, haversineMeters } from '../utils/geo';

interface GroupDistancesModalProps {
  open: boolean;
  riders: RiderState[];
  selfId: string;
  destination: SharedDestination | null;
  onFocusRider: (rider: RiderState) => void;
  onClose: () => void;
}

interface PairDistance {
  key: string;
  a: RiderState;
  b: RiderState;
  meters: number;
}

export function GroupDistancesModal({
  open,
  riders,
  selfId,
  destination,
  onFocusRider,
  onClose,
}: GroupDistancesModalProps) {
  if (!open) return null;

  const located = riders.filter((r) => r.lat !== null && r.lng !== null);
  const pairs: PairDistance[] = [];

  for (let i = 0; i < located.length; i++) {
    for (let j = i + 1; j < located.length; j++) {
      const a = located[i];
      const b = located[j];
      const meters = haversineMeters(
        { lat: a.lat as number, lng: a.lng as number },
        { lat: b.lat as number, lng: b.lng as number }
      );
      pairs.push({ key: `${a.id}__${b.id}`, a, b, meters });
    }
  }
  pairs.sort((x, y) => y.meters - x.meters);

  const maxSpread = pairs.length > 0 ? pairs[0].meters : 0;

  const rankedToDest = destination
    ? located
        .map((r) => ({
          rider: r,
          dist: haversineMeters(
            { lat: r.lat as number, lng: r.lng as number },
            { lat: destination.lat, lng: destination.lng }
          ),
        }))
        .sort((x, y) => x.dist - y.dist)
    : [];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card distances-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>Live Group Distances</h3>
            <p className="modal-subtitle">
              Accurate live distance between every rider in the group
            </p>
          </div>
          <button
            type="button"
            className="icon-circle-btn"
            onClick={onClose}
            aria-label="Close group distances"
          >
            <X size={18} />
          </button>
        </div>

        <div className="dist-stats-row">
          <div className="dist-stat-box">
            <Users size={15} />
            <strong>{located.length} / {riders.length}</strong>
            <span>With GPS</span>
          </div>
          <div className="dist-stat-box">
            <ArrowLeftRight size={15} />
            <strong>{pairs.length > 0 ? formatDistance(maxSpread) : '--'}</strong>
            <span>Group Spread</span>
          </div>
          <div className="dist-stat-box">
            <Flag size={15} />
            <strong>
              {rankedToDest.length > 0 ? rankedToDest[0].rider.name : '--'}
            </strong>
            <span>Lead Rider</span>
          </div>
        </div>

        {destination && rankedToDest.length > 0 && (
          <div className="dist-section">
            <h4>Distance to {destination.name}</h4>
            <div className="dist-list">
              {rankedToDest.map(({ rider, dist }, idx) => (
                <button
                  key={rider.id}
                  type="button"
                  className="dist-row"
                  onClick={() => {
                    onFocusRider(rider);
                    onClose();
                  }}
                >
                  <div className="dist-rider-tag">
                    <span className="rank-pill">#{idx + 1}</span>
                    <span
                      className="rider-dot-sm"
                      style={{ backgroundColor: rider.color }}
                    />
                    <span>{rider.icon}</span>
                    <strong>
                      {rider.name} {rider.id === selfId ? '(You)' : ''}
                    </strong>
                    {idx === 0 && <span className="lead-badge">LEAD</span>}
                    {idx === rankedToDest.length - 1 && rankedToDest.length > 1 && (
                      <span className="sweep-badge">SWEEP</span>
                    )}
                  </div>
                  <div className="dist-value-col">
                    <strong>{formatDistance(dist)}</strong>
                    <span>{formatSpeedKmh(rider.speed)}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="dist-section">
          <h4>Distance Between Every Pair of Friends</h4>
          {pairs.length === 0 ? (
            <div className="empty-inline">
              <MapPin size={16} /> Need at least 2 riders with live GPS (or tap{' '}
              <strong>Demo</strong> to simulate 3 moving friends).
            </div>
          ) : (
            <div className="dist-list">
              {pairs.map((pair) => (
                <div key={pair.key} className="dist-pair-row">
                  <div className="pair-names">
                    <span style={{ color: pair.a.color }}>
                      {pair.a.icon} {pair.a.id === selfId ? 'You' : pair.a.name}
                    </span>
                    <ArrowLeftRight size={13} className="muted-icon" />
                    <span style={{ color: pair.b.color }}>
                      {pair.b.icon} {pair.b.id === selfId ? 'You' : pair.b.name}
                    </span>
                  </div>
                  <strong
                    className={`pair-dist ${
                      pair.meters > 1500 ? 'far' : pair.meters > 500 ? 'mid' : 'close'
                    }`}
                  >
                    {formatDistance(pair.meters)}
                  </strong>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
