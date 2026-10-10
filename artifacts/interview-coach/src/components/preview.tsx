import { useEffect, useRef, useState } from 'react';
import { Camera, MonitorUp, VideoOff } from 'lucide-react';

type Kind = 'camera' | 'screen';
export function SelfPreview() {
  const [kind, setKind] = useState<Kind | null>(null);
  const [err, setErr] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);

  const stop = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; if (video.current) video.current.srcObject = null; setKind(null); };
  useEffect(() => () => { stream.current?.getTracks().forEach((t) => t.stop()); }, []);

  const start = async (k: Kind) => {
    stop(); setErr('');
    try {
      if (!navigator.mediaDevices) throw new Error('unsupported');
      const s = k === 'camera' ? await navigator.mediaDevices.getUserMedia({ video: true, audio: false }) : await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      stream.current = s;
      s.getVideoTracks()[0]?.addEventListener('ended', stop);
      setKind(k);
      requestAnimationFrame(() => { if (video.current) { video.current.srcObject = s; void video.current.play().catch(() => {}); } });
    } catch (e) {
      const n = (e as { name?: string }).name;
      setErr(n === 'NotAllowedError' ? 'Permission was declined. Nothing was started. You can try again whenever you like.' : n === 'NotFoundError' ? 'No camera was found on this device.' : n === 'NotReadableError' ? 'The camera is in use by another app.' : 'Preview is not available in this browser.');
    }
  };
  return (
    <div className="card-p p-4" data-testid="panel-preview">
      <h3 className="display text-lg font-semibold">Practice mirror <span className="mono ml-1 text-[10px] uppercase tracking-wider text-muted-foreground">optional</span></h3>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">A live preview only, for you to see your setup. Nothing is recorded, uploaded or analyzed, and it stops when you leave.</p>
      {kind && <div className="mt-3 overflow-hidden rounded-lg bg-primary"><video ref={video} muted playsInline className="aspect-video w-full object-cover" data-testid="video-preview" /></div>}
      <div className="mt-3 flex flex-wrap gap-2">
        {!kind ? (<>
          <button className="btn btn-ghost !py-2 !text-xs" onClick={() => start('camera')} data-testid="button-start-camera"><Camera className="h-3.5 w-3.5" />Camera</button>
          <button className="btn btn-ghost !py-2 !text-xs" onClick={() => start('screen')} data-testid="button-start-screen"><MonitorUp className="h-3.5 w-3.5" />Screen</button>
        </>) : <button className="btn btn-ghost !py-2 !text-xs" onClick={stop} data-testid="button-stop-preview"><VideoOff className="h-3.5 w-3.5" />Stop preview</button>}
      </div>
      {err && <p role="alert" className="mt-3 text-xs text-destructive" data-testid="text-preview-error">{err}</p>}
    </div>
  );
}
