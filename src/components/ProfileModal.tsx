import { useState } from 'react';
import { KeyRound, RefreshCw, X } from 'lucide-react';
import type { RiderProfile } from '../types';
import { generateRoomCode, sanitizeRoomCode } from '../utils/geo';

const ICON_OPTIONS = ['🏍️', '🚗', '🚙', '🛵', '🚲', '🧭', '🏁', '⭐', '🔥', '🦊', '😎', '👑'];
const COLOR_OPTIONS = [
  '#ef4444',
  '#fafafa',
  '#a1a1aa',
  '#f97316',
  '#dc2626',
  '#71717a',
  '#f43f5e',
  '#e4e4e7',
];

interface ProfileModalProps {
  open: boolean;
  profile: RiderProfile;
  roomId: string;
  onSave: (profile: RiderProfile, newRoomId: string) => void;
  onOpenApiKey: () => void;
  onClose: () => void;
}

export function ProfileModal({
  open,
  profile,
  roomId,
  onSave,
  onOpenApiKey,
  onClose,
}: ProfileModalProps) {
  const [name, setName] = useState(profile.name);
  const [icon, setIcon] = useState(profile.icon);
  const [color, setColor] = useState(profile.color);
  const [roomInput, setRoomInput] = useState(roomId);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = name.trim().slice(0, 24) || 'Rider';
    const cleanedRoom = sanitizeRoomCode(roomInput) || generateRoomCode();
    onSave({ ...profile, name: cleanedName, icon, color }, cleanedRoom);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>Rider Profile & Group Room</h3>
            <p className="modal-subtitle">
              Customize how friends see you on the live map — no account login needed!
            </p>
          </div>
          <button
            type="button"
            className="icon-circle-btn"
            onClick={onClose}
            aria-label="Close profile dialog"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="profile-form">
          <div className="profile-preview">
            <div
              className="rider-marker-preview"
              style={{ borderColor: color, boxShadow: `0 0 0 4px ${color}33` }}
            >
              <span>{icon}</span>
            </div>
            <div className="rider-preview-name" style={{ backgroundColor: color }}>
              {name.trim() || 'Rider'}
            </div>
          </div>

          <label className="form-field">
            <span>Your Display Name</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={24}
              placeholder="e.g., Sam, Alex, Captain"
            />
          </label>

          <div className="form-field">
            <span>Rider Icon</span>
            <div className="icon-picker">
              {ICON_OPTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className={icon === emoji ? 'selected' : ''}
                  onClick={() => setIcon(emoji)}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          <div className="form-field">
            <span>Marker Color</span>
            <div className="color-picker">
              {COLOR_OPTIONS.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  className={color === swatch ? 'selected' : ''}
                  style={{ backgroundColor: swatch }}
                  onClick={() => setColor(swatch)}
                  aria-label={`Select color ${swatch}`}
                />
              ))}
            </div>
          </div>

          <div className="form-field">
            <span>Group Ride Room Code</span>
            <div className="room-input-row">
              <input
                type="text"
                value={roomInput}
                onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
                maxLength={24}
                placeholder="RIDE-XXXX"
              />
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setRoomInput(generateRoomCode())}
                title="Generate a fresh ride room code"
              >
                <RefreshCw size={15} /> New
              </button>
            </div>
          </div>

          <div className="profile-footer-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                onClose();
                onOpenApiKey();
              }}
            >
              <KeyRound size={15} /> Maps API Key
            </button>
            <button type="submit" className="btn-primary">
              Save & Join Ride
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
