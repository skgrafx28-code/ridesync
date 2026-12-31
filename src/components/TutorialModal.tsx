import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  Download,
  KeyRound,
  MapPin,
  Megaphone,
  Navigation,
  Play,
  Share2,
  Smartphone,
  Users,
  X,
} from 'lucide-react';

interface TutorialStep {
  title: string;
  badge: string;
  description: string;
  tips: string[];
  icon: typeof Navigation;
  color: string;
  action?: 'openKey' | 'replayIntro';
}

const STEPS: TutorialStep[] = [
  {
    title: 'Welcome — First Open After Install',
    badge: 'Step 1 of 8',
    description:
      'Awesome — RideSync is ready! Built for Android, iPhone, Windows & Mac so every friend stays visible on the map even after pressing Start.',
    tips: [
      'When your phone asks "Allow Location?", tap Allow (While using the app) so your live GPS pin updates smoothly.',
      'No RideSync account login required — you pick your own rider name, icon, and color.',
    ],
    icon: Navigation,
    color: '#ef4444',
    action: 'replayIntro',
  },
  {
    title: 'Get Your Google Maps Key & Paste Inside App',
    badge: 'Step 2 of 8',
    description:
      'Connect your free Google Maps Demo Key (30 seconds, no billing card!) or your Cloud Console key to unlock real live Google Maps streets, Places search, Traffic & Routes.',
    tips: [
      '1) Open mapsplatform.google.com/maps-demo-key and sign in with any Google account.',
      '2) Accept Demo Project Terms and click Generate to copy your API key.',
      '3) Tap the Key icon in RideSync’s top bar (or the button below), paste it, and tap Save & Reload Map!',
    ],
    icon: KeyRound,
    color: '#dc2626',
    action: 'openKey',
  },
  {
    title: 'Set Your Rider Name, Icon & Room Code',
    badge: 'Step 3 of 8',
    description:
      'Tap the Rider button in the top-right corner to choose your display name, vehicle emoji (🏍️ 🚗 🚙 🛵), and marker color.',
    tips: [
      'Your Group Room Code (e.g., RIDE-4K9M) keeps your whole gang on one shared map.',
      'Everyone who opens your shared link joins the exact same room automatically.',
    ],
    icon: Users,
    color: '#d4d4d8',
  },
  {
    title: 'Pick Destination, Fuel/Food & Route Options',
    badge: 'Step 4 of 8',
    description:
      'Search any destination using Google Places, tap the crosshair icon to pin a custom spot, or use 1-tap nearby chips (Fuel, Food, Tea/Cafe, Garage, Hospital).',
    tips: [
      'Choose Car, Bike, Cycle, or Walk mode — and pick between Fastest or Alt routes.',
      'Toggle Traffic and Map / Satellite / Terrain views using the floating buttons.',
    ],
    icon: MapPin,
    color: '#ef4444',
  },
  {
    title: 'Share Location & Directions in Group Chats',
    badge: 'Step 5 of 8',
    description:
      'Tap Share Location or Share Directions to send your live icon, route, and room link to WhatsApp, Telegram, Facebook, Gmail, SMS, or QR Code.',
    tips: [
      'On mobile, tap "Share via Device Apps" to see every installed app.',
      'Friends standing beside you can scan the QR code to join in 2 seconds.',
    ],
    icon: Share2,
    color: '#a1a1aa',
  },
  {
    title: 'Start Ride — Nobody Disappears + Distances',
    badge: 'Step 6 of 8',
    description:
      'Tap Start to launch the high-contrast turn-by-turn banner with voice guidance. Every friend stays visible right on top of the map!',
    tips: [
      'Off-screen Compass Edge Arrows point toward any friend who rides outside your zoomed view.',
      'Tap Distances to view exact live distance between EVERY pair of friends + Lead & Sweep riders.',
      'Tap Ping to blast instant alerts: "Wait up!", "Fuel stop", "Regroup", or "Arrived".',
    ],
    icon: Compass,
    color: '#ef4444',
  },
  {
    title: 'Offline Hill-Station Routes & Sharing Files',
    badge: 'Step 7 of 8',
    description:
      'Heading into mountains or zero-signal zones? Tap Offline → Save Current Route Offline before leaving network coverage.',
    tips: [
      'Your own GPS works directly from satellites with zero cell signal on the Offline GPS Radar Canvas.',
      'Export a .ridesync.json or .gpx file and drop it in WhatsApp/Telegram so friends can import it offline!',
    ],
    icon: Download,
    color: '#b91c1c',
  },
  {
    title: 'Install Locally & Share With Friends',
    badge: 'Step 8 of 8',
    description:
      'Tap Install in the top bar for Android Chrome, iPhone Safari (Share → Add to Home Screen), Windows, or Mac.',
    tips: [
      'Check the top-right sync badge for real-time WebSocket speed (e.g., Live · 12ms).',
      'Reopen this full guide anytime by tapping ? Guide in the top bar.',
    ],
    icon: Smartphone,
    color: '#ef4444',
  },
];

interface TutorialModalProps {
  open: boolean;
  onClose: (dontShowAgain: boolean) => void;
  onOpenApiKey?: () => void;
  onReplayIntro?: () => void;
  onLaunchDemo?: () => void;
}

export function TutorialModal({
  open,
  onClose,
  onOpenApiKey,
  onReplayIntro,
  onLaunchDemo,
}: TutorialModalProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [dontShow, setDontShow] = useState(true);

  if (!open) return null;

  const step = STEPS[stepIdx];
  const Icon = step.icon;
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === STEPS.length - 1;

  return (
    <div className="modal-backdrop" onClick={() => onClose(dontShow)}>
      <div className="modal-card tutorial-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span
            className="tutorial-badge"
            style={{
              backgroundColor: `${step.color}22`,
              color: step.color === '#dc2626' || step.color === '#b91c1c' ? '#fecaca' : step.color,
              borderColor: `${step.color}66`,
            }}
          >
            {step.badge}
          </span>
          <button
            type="button"
            className="icon-circle-btn"
            onClick={() => onClose(dontShow)}
            aria-label="Close tutorial"
          >
            <X size={18} />
          </button>
        </div>

        <div className="tutorial-hero">
          <div
            className="tutorial-icon-ring"
            style={{ backgroundColor: `${step.color}20`, borderColor: step.color, color: step.color }}
          >
            <Icon size={34} />
          </div>
          <h3>{step.title}</h3>
          <p>{step.description}</p>
        </div>

        <ul className="tutorial-tips">
          {step.tips.map((tip) => (
            <li key={tip}>
              <Megaphone size={13} style={{ color: '#ef4444', flexShrink: 0, marginTop: 2 }} />
              <span>{tip}</span>
            </li>
          ))}
        </ul>

        {step.action === 'openKey' && onOpenApiKey && (
          <button
            type="button"
            className="btn-primary full-width"
            onClick={() => {
              onClose(dontShow);
              onOpenApiKey();
            }}
          >
            <KeyRound size={16} /> Open Key Setup & Paste Key Now
          </button>
        )}

        {step.action === 'replayIntro' && onReplayIntro && (
          <button
            type="button"
            className="btn-secondary full-width"
            onClick={() => {
              onClose(false);
              onReplayIntro();
            }}
          >
            <Play size={15} /> Replay "Built By SHYAM" Intro Animation
          </button>
        )}

        <div className="tutorial-dots">
          {STEPS.map((s, idx) => (
            <button
              key={s.title}
              type="button"
              className={idx === stepIdx ? 'active' : ''}
              style={idx === stepIdx ? { backgroundColor: '#ef4444' } : undefined}
              onClick={() => setStepIdx(idx)}
              aria-label={`Go to tutorial step ${idx + 1}`}
            />
          ))}
        </div>

        <label className="tutorial-checkbox">
          <input
            type="checkbox"
            checked={dontShow}
            onChange={(e) => setDontShow(e.target.checked)}
          />
          <span>Don’t show automatically next time (reopen anytime via ? Guide)</span>
        </label>

        <div className="tutorial-nav-row">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => (isFirst ? onClose(dontShow) : setStepIdx((i) => i - 1))}
          >
            <ArrowLeft size={15} />
            {isFirst ? 'Skip' : 'Back'}
          </button>

          {isLast ? (
            <div style={{ display: 'flex', gap: 8 }}>
              {onLaunchDemo && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    onClose(dontShow);
                    onLaunchDemo();
                  }}
                >
                  Try Demo
                </button>
              )}
              <button
                type="button"
                className="btn-primary"
                onClick={() => onClose(dontShow)}
              >
                Start Riding
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="btn-primary"
              onClick={() => setStepIdx((i) => i + 1)}
            >
              Next <ArrowRight size={15} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
