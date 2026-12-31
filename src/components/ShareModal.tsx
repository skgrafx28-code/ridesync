import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  ExternalLink,
  Mail,
  MessageCircle,
  MessageSquare,
  Send,
  Share2,
  X,
} from 'lucide-react';
import type { SharePayload } from '../types';
import { buildShareContent, getShareLinks } from '../utils/share';

interface ShareModalProps {
  open: boolean;
  payload: SharePayload;
  onClose: () => void;
  onSwitchMode: (mode: 'location' | 'directions') => void;
  onNotify: (msg: string) => void;
}

export function ShareModal({
  open,
  payload,
  onClose,
  onSwitchMode,
  onNotify,
}: ShareModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<'url' | 'msg' | null>(null);

  const content = buildShareContent(payload);
  const links = getShareLinks(content);
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    if (!open) return;
    let active = true;
    QRCode.toDataURL(content.url, {
      width: 220,
      margin: 2,
      color: { dark: '#0f172a', light: '#f8fafc' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [open, content.url]);

  if (!open) return null;

  const copyText = async (value: string, key: 'url' | 'msg', label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      onNotify(`${label} copied! Paste it in any group chat.`);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      onNotify('Copy failed — please select and copy the link manually.');
    }
  };

  const handleNativeShare = async () => {
    if (!canNativeShare) return;
    try {
      await navigator.share({
        title: content.title,
        text: `${content.text}\n`,
        url: content.url,
      });
      onNotify('Shared!');
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        onNotify('Could not open system share sheet — use the buttons below.');
      }
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card share-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>
              {payload.mode === 'directions'
                ? 'Share Live Directions & Ride'
                : 'Share Live Location'}
            </h3>
            <p className="modal-subtitle">
              Room <strong>{payload.roomId}</strong> • Friends see your{' '}
              {payload.sender.icon} icon & stay visible during navigation
            </p>
          </div>
          <button
            type="button"
            className="icon-circle-btn"
            onClick={onClose}
            aria-label="Close share dialog"
          >
            <X size={18} />
          </button>
        </div>

        <div className="share-mode-tabs">
          <button
            type="button"
            className={payload.mode === 'location' ? 'active' : ''}
            onClick={() => onSwitchMode('location')}
          >
            Share My Location
          </button>
          <button
            type="button"
            className={payload.mode === 'directions' ? 'active' : ''}
            disabled={!payload.destination}
            onClick={() => onSwitchMode('directions')}
          >
            Share Directions {payload.destination ? `to ${payload.destination.name}` : '(Pick Dest)'}
          </button>
        </div>

        <div className="share-preview-box">
          <pre>{content.fullMessage}</pre>
        </div>

        {canNativeShare && (
          <button
            type="button"
            className="btn-primary full-width"
            onClick={() => void handleNativeShare()}
          >
            <Share2 size={18} />
            Share via Device Apps (All Apps)
          </button>
        )}

        <div className="share-grid">
          <a
            href={links.whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            className="share-app-btn whatsapp"
          >
            <MessageCircle size={20} />
            <span>WhatsApp</span>
          </a>
          <a
            href={links.telegram}
            target="_blank"
            rel="noopener noreferrer"
            className="share-app-btn telegram"
          >
            <Send size={20} />
            <span>Telegram</span>
          </a>
          <a
            href={links.facebook}
            target="_blank"
            rel="noopener noreferrer"
            className="share-app-btn facebook"
          >
            <ExternalLink size={20} />
            <span>Facebook</span>
          </a>
          <a
            href={links.gmail}
            target="_blank"
            rel="noopener noreferrer"
            className="share-app-btn gmail"
          >
            <Mail size={20} />
            <span>Gmail</span>
          </a>
          <a href={links.sms} className="share-app-btn sms">
            <MessageSquare size={20} />
            <span>SMS / Chat</span>
          </a>
          <a href={links.email} className="share-app-btn mail">
            <Mail size={20} />
            <span>Email App</span>
          </a>
        </div>

        <div className="copy-row">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => void copyText(content.url, 'url', 'Invite link')}
          >
            {copiedKey === 'url' ? <Check size={16} /> : <Copy size={16} />}
            {copiedKey === 'url' ? 'Link Copied' : 'Copy Link'}
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => void copyText(content.fullMessage, 'msg', 'Full message')}
          >
            {copiedKey === 'msg' ? <Check size={16} /> : <Copy size={16} />}
            {copiedKey === 'msg' ? 'Message Copied' : 'Copy Full Message'}
          </button>
        </div>

        <div className="qr-section">
          {qrDataUrl && (
            <img src={qrDataUrl} alt="QR Code to join live ride room" className="qr-image" />
          )}
          <div className="qr-meta">
            <strong>Scan to Join Instant Group Map</strong>
            <p>
              Friends standing next to you can scan this with any Android or iPhone camera
              to appear on your map immediately.
            </p>
            {content.googleMapsUrl && (
              <a
                href={content.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="gmaps-fallback-link"
              >
                <ExternalLink size={14} /> Open backup link in Google Maps app
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
