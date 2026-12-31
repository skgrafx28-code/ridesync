import { useState } from 'react';
import { ExternalLink, KeyRound, ShieldCheck, X } from 'lucide-react';

interface ApiKeyModalProps {
  open: boolean;
  currentKey: string;
  hasEnvKey: boolean;
  onSaveKey: (key: string) => void;
  onClose: () => void;
}

export function ApiKeyModal({
  open,
  currentKey,
  hasEnvKey,
  onSaveKey,
  onClose,
}: ApiKeyModalProps) {
  const [inputKey, setInputKey] = useState(currentKey);

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveKey(inputKey.trim());
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>Google Maps API Key Setup</h3>
            <p className="modal-subtitle">
              Powers live Google Maps, Places search, and turn-by-turn Routes
            </p>
          </div>
          <button
            type="button"
            className="icon-circle-btn"
            onClick={onClose}
            aria-label="Close API key setup"
          >
            <X size={18} />
          </button>
        </div>

        <div className="setup-steps">
          <h4>Option 1: Free Prototyping Demo Key (No billing card)</h4>
          <ol>
            <li>
              Open{' '}
              <a
                href="https://mapsplatform.google.com/maps-demo-key?utm_campaign=gmp_git_agentskills_v1"
                target="_blank"
                rel="noopener noreferrer"
              >
                mapsplatform.google.com/maps-demo-key <ExternalLink size={12} />
              </a>
            </li>
            <li>Sign in with any Google account & accept the Demo Project Terms.</li>
            <li>Click generate to reveal your key and paste it below (or into <code>.env</code> as <code>VITE_GOOGLE_MAPS_API_KEY</code>).</li>
          </ol>

          <h4>Option 2: Production Key (for sharing publicly with friends)</h4>
          <ol>
            <li>
              Create a key in{' '}
              <a
                href="https://console.cloud.google.com/google/maps-apis/credentials?utm_campaign=gmp_git_agentskills_v1"
                target="_blank"
                rel="noopener noreferrer"
              >
                Google Cloud Console <ExternalLink size={12} />
              </a>
            </li>
            <li>
              Enable <strong>Maps JavaScript API</strong>, <strong>Places API (New)</strong>, and <strong>Routes API</strong>.
            </li>
            <li>Restrict the key by HTTP referrer (your site URL) and APIs.</li>
          </ol>
        </div>

        {hasEnvKey && (
          <div className="info-banner success">
            <ShieldCheck size={16} />
            <span>
              Loaded from environment variable <code>VITE_GOOGLE_MAPS_API_KEY</code>.
            </span>
          </div>
        )}

        <form onSubmit={handleSave} className="profile-form">
          <label className="form-field">
            <span>API Key (saved locally in this browser only)</span>
            <input
              type="text"
              value={inputKey}
              onChange={(e) => setInputKey(e.target.value)}
              placeholder="Paste your Google Maps API key..."
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <div className="profile-footer-actions">
            {currentKey && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setInputKey('');
                  onSaveKey('');
                  onClose();
                }}
              >
                Clear Saved Key
              </button>
            )}
            <button type="submit" className="btn-primary">
              <KeyRound size={16} /> Save & Reload Map
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
