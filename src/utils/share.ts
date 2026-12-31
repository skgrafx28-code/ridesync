import type { SharePayload } from '../types';
import { getTravelModeLabel, toGoogleMapsTravelMode } from './geo';

export function buildRoomUrl(
  roomId: string,
  options?: {
    dest?: { lat: number; lng: number; name?: string; address?: string; placeId?: string } | null;
    travelMode?: string;
    focusRiderId?: string;
  }
): string {
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set('room', roomId);
  if (options?.dest) {
    url.searchParams.set('dlat', options.dest.lat.toFixed(6));
    url.searchParams.set('dlng', options.dest.lng.toFixed(6));
    if (options.dest.name) url.searchParams.set('dname', options.dest.name);
    if (options.dest.placeId) url.searchParams.set('dpid', options.dest.placeId);
  }
  if (options?.travelMode) {
    url.searchParams.set('mode', options.travelMode);
  }
  if (options?.focusRiderId) {
    url.searchParams.set('focus', options.focusRiderId);
  }
  return url.toString();
}

export function buildGoogleMapsDirectionsUrl(
  destination: { lat: number; lng: number; placeId?: string },
  travelMode: SharePayload['travelMode'],
  origin?: { lat: number; lng: number } | null
): string {
  const params = new URLSearchParams({
    api: '1',
    destination: `${destination.lat},${destination.lng}`,
    travelmode: toGoogleMapsTravelMode(travelMode),
  });
  if (destination.placeId) {
    params.set('destination_place_id', destination.placeId);
  }
  if (origin) {
    params.set('origin', `${origin.lat},${origin.lng}`);
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function buildGoogleMapsLocationUrl(pos: { lat: number; lng: number }): string {
  return `https://www.google.com/maps/search/?api=1&query=${pos.lat.toFixed(6)},${pos.lng.toFixed(6)}`;
}

export function buildShareContent(payload: SharePayload): {
  title: string;
  url: string;
  text: string;
  fullMessage: string;
  googleMapsUrl: string | null;
} {
  const { mode, roomId, sender, senderPosition, destination, travelMode } = payload;

  if (mode === 'directions' && destination) {
    const url = buildRoomUrl(roomId, {
      dest: destination,
      travelMode,
      focusRiderId: sender.id,
    });
    const gmapsUrl = buildGoogleMapsDirectionsUrl(destination, travelMode, senderPosition);
    const title = `${sender.icon} ${sender.name}'s Live Ride to ${destination.name}`;
    const text = [
      `${sender.icon} ${sender.name} shared live directions (${getTravelModeLabel(travelMode)})!`,
      `Destination: ${destination.name}${destination.address ? ` — ${destination.address}` : ''}`,
      `Group Room: ${roomId}`,
      `Join live map (everyone stays visible even during turn-by-turn nav!):`,
    ].join('\n');
    const fullMessage = `${text}\n${url}\n\nOpen directly in Google Maps:\n${gmapsUrl}`;
    return { title, url, text, fullMessage, googleMapsUrl: gmapsUrl };
  }

  const url = buildRoomUrl(roomId, {
    dest: destination,
    travelMode,
    focusRiderId: sender.id,
  });
  const gmapsUrl = senderPosition ? buildGoogleMapsLocationUrl(senderPosition) : null;
  const title = `${sender.icon} ${sender.name}'s Live Location (Room ${roomId})`;
  const text = [
    `${sender.icon} ${sender.name} is sharing their live location on RideSync!`,
    `Group Room: ${roomId}`,
    senderPosition
      ? `Current Pin: ${senderPosition.lat.toFixed(5)}, ${senderPosition.lng.toFixed(5)}`
      : 'Waiting for GPS fix...',
    destination ? `Heading to: ${destination.name}` : '',
    `Track everyone live together:`,
  ]
    .filter(Boolean)
    .join('\n');
  const fullMessage = gmapsUrl
    ? `${text}\n${url}\n\nGoogle Maps pin:\n${gmapsUrl}`
    : `${text}\n${url}`;
  return { title, url, text, fullMessage, googleMapsUrl: gmapsUrl };
}

export function getShareLinks(content: ReturnType<typeof buildShareContent>) {
  const encFull = encodeURIComponent(content.fullMessage);
  const encUrl = encodeURIComponent(content.url);
  const encText = encodeURIComponent(content.text);
  const encTitle = encodeURIComponent(content.title);

  return {
    whatsapp: `https://wa.me/?text=${encFull}`,
    telegram: `https://t.me/share/url?url=${encUrl}&text=${encText}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encUrl}&quote=${encText}`,
    gmail: `https://mail.google.com/mail/?view=cm&fs=1&su=${encTitle}&body=${encFull}`,
    email: `mailto:?subject=${encTitle}&body=${encFull}`,
    sms: `sms:?body=${encFull}`,
  };
}
