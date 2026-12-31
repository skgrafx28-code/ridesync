import { ExternalLink, X } from 'lucide-react';
import type { RouteStepInfo } from '../types';
import { formatDistance } from '../utils/geo';

interface StepsDrawerProps {
  open: boolean;
  steps: RouteStepInfo[];
  activeStepIndex: number;
  destinationName: string;
  googleMapsDirUrl: string | null;
  onClose: () => void;
}

export function StepsDrawer({
  open,
  steps,
  activeStepIndex,
  destinationName,
  googleMapsDirUrl,
  onClose,
}: StepsDrawerProps) {
  if (!open) return null;

  return (
    <div className="steps-drawer glass-panel">
      <div className="modal-header">
        <div>
          <h3>Turn-by-Turn Steps</h3>
          <p className="modal-subtitle">To {destinationName}</p>
        </div>
        <button
          type="button"
          className="icon-circle-btn"
          onClick={onClose}
          aria-label="Close steps list"
        >
          <X size={18} />
        </button>
      </div>
      <div className="steps-list">
        {steps.map((step, idx) => (
          <div
            key={step.index}
            className={`step-row ${idx === activeStepIndex ? 'active' : idx < activeStepIndex ? 'done' : ''}`}
          >
            <div className="step-num">{idx + 1}</div>
            <div className="step-body">
              <strong>{step.instructions}</strong>
              <span>{formatDistance(step.distanceMeters)}</span>
            </div>
          </div>
        ))}
      </div>
      {googleMapsDirUrl && (
        <a
          href={googleMapsDirUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-secondary full-width"
          style={{ marginTop: 10, justifyContent: 'center' }}
        >
          <ExternalLink size={15} /> Open in Google Maps App
        </a>
      )}
    </div>
  );
}
