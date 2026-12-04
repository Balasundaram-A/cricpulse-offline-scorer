import { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, QrCode } from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Badge, Button, Card } from '../components/ui/Primitives';
import { useAppStore } from '../store/useAppStore';
import { useSyncStore } from '../store/useSyncStore';
import { decodePairingPayload, encodePairingPayload, generatePairingQrDataUrl, scanQrFromImageData } from '../sync/qrCodec';

export function QrPairingScreen({
  matchId,
  initialMode = 'host',
}: {
  matchId?: string;
  initialMode?: 'host' | 'join';
}) {
  const goBack = useAppStore((s) => s.goBack);
  const replaceRoute = useAppStore((s) => s.replaceRoute);
  const showToast = useAppStore((s) => s.showToast);

  const { session, startHosting, joinViewer } = useSyncStore();

  const [mode, setMode] = useState<'host' | 'join'>(initialMode);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [rawCodeInput, setRawCodeInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (mode === 'host' && matchId) {
      const loadQr = async () => {
        const payload =
          session.pairingPayload && session.pairingPayload.matchId === matchId
            ? session.pairingPayload
            : await startHosting(matchId);
        const url = await generatePairingQrDataUrl(payload);
        setQrDataUrl(url);
      };
      loadQr().catch((err) => {
        showToast(err instanceof Error ? err.message : 'Unable to start host');
      });
    }
  }, [mode, matchId]);

  useEffect(() => {
    if (!cameraActive) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    const startCam = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (videoRef.current && !cancelled) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const tick = () => {
          if (cancelled || !videoRef.current || !ctx) return;
          if (videoRef.current.readyState >= 2) {
            canvas.width = videoRef.current.videoWidth;
            canvas.height = videoRef.current.videoHeight;
            ctx.drawImage(videoRef.current, 0, 0);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const found = scanQrFromImageData(imgData);
            if (found) {
              setCameraActive(false);
              setRawCodeInput(found);
              handleJoinRaw(found);
              return;
            }
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      } catch {
        setCameraActive(false);
        showToast('Camera unavailable — paste pairing code or upload QR image below.');
      }
    };

    startCam();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [cameraActive]);

  const handleJoinRaw = async (raw: string) => {
    try {
      const payload = decodePairingPayload(raw);
      await joinViewer(payload);
      showToast(`Joined ${payload.matchTitle} as Live Viewer!`);
      replaceRoute({ name: 'live_scoring', matchId: payload.matchId });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid QR pairing payload');
    }
  };

  return (
    <div className="pb-16">
      <TopBar title="QR Device Pairing" subtitle="Offline Peer-to-Peer Sync" onBack={() => goBack()} />

      <div className="mx-auto max-w-lg p-4 space-y-4">
        <div className="grid grid-cols-2 gap-1.5 bg-slate-200/70 dark:bg-navyDark-900 p-1 rounded-2xl">
          <button
            type="button"
            onClick={() => setMode('host')}
            className={`py-2 rounded-xl text-xs font-bold ${
              mode === 'host' ? 'bg-white dark:bg-surface-darkCard shadow-xs' : 'text-slate-500'
            }`}
          >
            Host QR Code
          </button>
          <button
            type="button"
            onClick={() => setMode('join')}
            className={`py-2 rounded-xl text-xs font-bold ${
              mode === 'join' ? 'bg-white dark:bg-surface-darkCard shadow-xs' : 'text-slate-500'
            }`}
          >
            Scan / Join Match
          </button>
        </div>

        {mode === 'host' ? (
          <Card className="p-5 flex flex-col items-center text-center space-y-3">
            {!matchId ? (
              <p className="text-xs text-slate-500">Open a match and tap Share to generate a pairing QR code.</p>
            ) : (
              <>
                <Badge tone="emerald">
                  <QrCode className="w-3 h-3" /> {session.pairingPayload?.transport ?? 'lan-ws'}
                </Badge>
                {qrDataUrl && (
                  <img
                    src={qrDataUrl}
                    alt="Match Pairing QR Code"
                    className="w-60 h-60 rounded-2xl border border-slate-200 shadow-sm bg-white p-2"
                  />
                )}
                {session.pairingPayload && (
                  <div className="w-full rounded-xl bg-slate-50 dark:bg-navyDark-900 p-3 text-xs space-y-1">
                    <p className="font-bold">
                      Host: {session.pairingPayload.host}:{session.pairingPayload.port} • PIN:{' '}
                      <span className="font-mono text-emeraldDeep-700 dark:text-limeAccent-400">
                        {session.pairingPayload.pin}
                      </span>
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        navigator.clipboard?.writeText(encodePairingPayload(session.pairingPayload!));
                        showToast('Pairing code copied');
                      }}
                    >
                      Copy Pairing Payload
                    </Button>
                  </div>
                )}
              </>
            )}
          </Card>
        ) : (
          <Card className="p-4 space-y-3.5">
            <Button variant="primary" className="w-full" onClick={() => setCameraActive((v) => !v)}>
              <Camera className="w-4 h-4" /> {cameraActive ? 'Stop Camera Scanner' : 'Scan QR with Camera'}
            </Button>

            {cameraActive && (
              <video ref={videoRef} className="w-full rounded-2xl bg-black aspect-square object-cover" playsInline muted />
            )}

            <div className="space-y-2">
              <span className="block text-xs font-semibold">Or Paste Pairing Code JSON</span>
              <textarea
                rows={4}
                value={rawCodeInput}
                onChange={(e) => setRawCodeInput(e.target.value)}
                placeholder='{"v":1,"matchId":"...","host":"192.168.1.12","port":8765,"pin":"123456",...}'
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navyDark-900 p-3 text-xs font-mono"
              />
              <Button
                variant="accent"
                size="xl"
                className="w-full"
                disabled={!rawCodeInput.trim()}
                onClick={() => handleJoinRaw(rawCodeInput)}
              >
                <CheckCircle2 className="w-4 h-4" /> Pair & Join Live Match
              </Button>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

