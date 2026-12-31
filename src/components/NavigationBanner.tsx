import {
  ArrowUp,
  ArrowUpLeft,
  ArrowUpRight,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Square,
  Volume2,
  VolumeX,
  List,
} from 'lucide-react';
import type { RouteStepInfo } from '../types';
import { formatDistance, formatDuration } from '../utils/geo';

interface NavigationBannerProps {
  currentStep: RouteStepInfo | null;
  nextStep: RouteStepInfo | null;
  distanceToTurnMeters: number;
  remainingMeters: number;
  remainingDurationMs: number;
  offRoute: boolean;
  voiceEnabled: boolean;
  onToggleVoice: () => void;
  onRecalculate: () => void;
  onToggleSteps: () => void;
  onStop: () => void;
}

function ManeuverIcon({ maneuver }: { maneuver: string }) {
  const m = maneuver.toUpperCase();
  const size = 34;
  if (m.includes('UTURN_LEFT') || m.includes('U_TURN_LEFT')) return <RotateCcw size={size} />;
  if (m.includes('UTURN_RIGHT') || m.includes('U_TURN_RIGHT')) return <RotateCw size={size} />;
  if (m.includes('ROUNDABOUT')) return <RotateCw size={size} />;
  if (m.includes('SHARP_LEFT') || m === 'TURN_LEFT') return <CornerUpLeft size={size} />;
  if (m.includes('SHARP_RIGHT') || m === 'TURN_RIGHT') return <CornerUpRight size={size} />;
  if (m.includes('SLIGHT_LEFT') || m.includes('KEEP_LEFT') || m.includes('RAMP_LEFT')) {
    return <ArrowUpLeft size={size} />;
  }
  if (m.includes('SLIGHT_RIGHT') || m.includes('KEEP_RIGHT') || m.includes('RAMP_RIGHT')) {
    return <ArrowUpRight size={size} />;
  }
  if (m.includes('ARRIVE') || m.includes('DESTINATION')) return <Flag size={size} />;
  return <ArrowUp size={size} />;
}

export function NavigationBanner({
  currentStep,
  nextStep,
  distanceToTurnMeters,
  remainingMeters,
  remainingDurationMs,
  offRoute,
  voiceEnabled,
  onToggleVoice,
  onRecalculate,
  onToggleSteps,
  onStop,
}: NavigationBannerProps) {
  return (
    <div className="nav-banner-wrap">
      <div className={`nav-banner ${offRoute ? 'off-route' : ''}`}>
        <div className="nav-maneuver-box">
          <ManeuverIcon maneuver={currentStep?.maneuver || 'STRAIGHT'} />
          <span className="nav-step-dist">
            {currentStep ? formatDistance(distanceToTurnMeters) : '--'}
          </span>
        </div>

        <div className="nav-instruction-col">
          <div className="nav-primary-text">
            {currentStep?.instructions || 'Follow highlighted route to destination'}
          </div>
          {nextStep && (
            <div className="nav-then-text">
              Then: <span>{nextStep.instructions}</span>
            </div>
          )}
          <div className="nav-eta-row">
            <strong>{formatDuration(remainingDurationMs)}</strong>
            <span>•</span>
            <span>{formatDistance(remainingMeters)} left</span>
            <span className="friends-stay-pill">Friends Stay Visible</span>
          </div>
        </div>

        <div className="nav-controls-col">
          <button
            type="button"
            className="nav-circle-btn"
            onClick={onToggleVoice}
            title={voiceEnabled ? 'Mute voice guidance' : 'Enable voice guidance'}
            aria-label="Toggle voice guidance"
          >
            {voiceEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
          <button
            type="button"
            className="nav-circle-btn"
            onClick={onToggleSteps}
            title="Show all turn-by-turn steps"
            aria-label="Show all steps"
          >
            <List size={18} />
          </button>
          <button
            type="button"
            className="nav-circle-btn danger"
            onClick={onStop}
            title="Stop turn-by-turn navigation"
            aria-label="Stop navigation"
          >
            <Square size={15} fill="currentColor" />
          </button>
        </div>
      </div>

      {offRoute && (
        <div className="off-route-strip">
          <span>You appear to be off route.</span>
          <button type="button" onClick={onRecalculate}>
            <RefreshCw size={14} /> Recalculate Route
          </button>
        </div>
      )}
    </div>
  );
}
