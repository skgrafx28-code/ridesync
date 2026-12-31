import { Download, Monitor, Share2, Smartphone, WifiOff, X } from 'lucide-react';

interface InstallModalProps {
  open: boolean;
  canPromptInstall: boolean;
  onTriggerInstall: () => void;
  onClose: () => void;
}

export function InstallModal({
  open,
  canPromptInstall,
  onTriggerInstall,
  onClose,
}: InstallModalProps) {
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card install-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>Install RideSync on Your Device</h3>
            <p className="modal-subtitle">
              Works on Android, iPhone, iPad, Windows & Mac — cached locally for offline opening
            </p>
          </div>
          <button
            type="button"
            className="icon-circle-btn"
            onClick={onClose}
            aria-label="Close install instructions"
          >
            <X size={18} />
          </button>
        </div>

        {canPromptInstall && (
          <button
            type="button"
            className="btn-primary full-width"
            onClick={() => {
              onTriggerInstall();
              onClose();
            }}
          >
            <Download size={17} /> Install RideSync Now (1-Tap)
          </button>
        )}

        <div className="install-grid">
          <div className="install-card">
            <div className="install-card-title">
              <Smartphone size={16} /> <strong>Android (Chrome / Edge)</strong>
            </div>
            <ol>
              <li>Open RideSync in Chrome or Edge.</li>
              <li>Tap the <strong>⋮ Menu</strong> (top right) or the <strong>Install</strong> button above.</li>
              <li>Tap <strong>Install app / Add to Home screen</strong>.</li>
            </ol>
          </div>

          <div className="install-card">
            <div className="install-card-title">
              <Share2 size={16} /> <strong>iPhone & iPad (Safari)</strong>
            </div>
            <ol>
              <li>Open RideSync in Safari (required on iOS).</li>
              <li>Tap the <strong>Share</strong> icon (square with arrow ↑).</li>
              <li>Scroll and tap <strong>Add to Home Screen</strong> → <strong>Add</strong>.</li>
            </ol>
          </div>

          <div className="install-card">
            <div className="install-card-title">
              <Monitor size={16} /> <strong>Windows / Mac (Chrome / Edge)</strong>
            </div>
            <ol>
              <li>Click the <strong>Install icon</strong> in the right side of the address bar.</li>
              <li>Or open browser menu → <strong>Save and share → Install RideSync</strong>.</li>
            </ol>
          </div>
        </div>

        <div className="info-banner info">
          <WifiOff size={16} />
          <span>
            <strong>Sharing the app in your group:</strong> Share your RideSync HTTPS link in
            WhatsApp/Telegram so every rider opens and installs it in 10 seconds with automatic
            updates. Saved routes can also be shared offline as <code>.ridesync.json</code> files!
          </span>
        </div>
      </div>
    </div>
  );
}
