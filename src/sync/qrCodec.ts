import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { z } from 'zod';
import type { QrPairingPayload } from './types';

const QrPairingSchema = z.object({
  v: z.literal(1),
  matchId: z.string().min(1),
  matchTitle: z.string().min(1),
  host: z.string().min(1),
  port: z.number().int().min(1).max(65535),
  pin: z.string().min(4).max(12),
  hostDeviceId: z.string().min(1),
  hostDeviceName: z.string().min(1),
  transport: z.enum(['lan-ws', 'wifi-direct', 'broadcast']),
});

export function encodePairingPayload(payload: QrPairingPayload): string {
  return JSON.stringify(payload);
}

export function decodePairingPayload(raw: string): QrPairingPayload {
  const trimmed = raw.trim();
  const parsed = JSON.parse(trimmed);
  return QrPairingSchema.parse(parsed);
}

export async function generatePairingQrDataUrl(payload: QrPairingPayload): Promise<string> {
  const text = encodePairingPayload(payload);
  return QRCode.toDataURL(text, {
    width: 320,
    margin: 2,
    color: {
      dark: '#06472d',
      light: '#ffffff',
    },
  });
}

export function scanQrFromImageData(imageData: ImageData): string | null {
  const code = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: 'dontInvert',
  });
  return code?.data ?? null;
}

