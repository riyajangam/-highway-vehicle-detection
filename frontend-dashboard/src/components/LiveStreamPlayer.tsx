import { useEffect, useRef, useState } from 'react';
import { Video, VideoOff, Play, Square, Crosshair, Loader2, Radio } from 'lucide-react';

const DEFAULT_STREAM = 'http://localhost:8888/traffic/index.m3u8';

export function LiveStreamPlayer() {
  const [url, setUrl] = useState(DEFAULT_STREAM);
  const [inputUrl, setInputUrl] = useState(DEFAULT_STREAM);
  const [status, setStatus] = useState<'idle' | 'loading' | 'playing' | 'offline'>('idle');
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<{ destroy: () => void } | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function startStream() {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      const video = videoRef.current;
      if (!video) return;

      setStatus('loading');
      setError(null);

      // Native HLS (Safari / iOS)
      if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = url;
        video.play().catch(() => {});
        setStatus('playing');
        return;
      }

      // hls.js via dynamic import
      try {
        const Hls = (await import('hls.js')).default;
        if (cancelled) return;
        if (Hls.isSupported()) {
          const hls = new Hls({ enableWorker: true, lowLatencyMode: true });
          hlsRef.current = hls;
          hls.loadSource(url);
          hls.attachMedia(video);
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            if (cancelled) return;
            setStatus('playing');
            video.play().catch(() => {});
          });
          hls.on(Hls.Events.ERROR, (_e, data) => {
            if (data.fatal) {
              setStatus('offline');
              setError('Stream offline or unreachable');
            }
          });
        } else {
          setStatus('offline');
          setError('HLS not supported in this browser');
        }
      } catch {
        if (!cancelled) {
          setStatus('offline');
          setError('Unable to load HLS player');
        }
      }
    }

    startStream();
    return () => {
      cancelled = true;
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [url]);

  const overlayActive = status === 'playing';

  return (
    <div className="glass-panel flex h-full flex-col overflow-hidden rounded-2xl">
      <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
        <div className="flex items-center gap-2">
          <Video className="h-4 w-4 text-sand" />
          <span className="text-sm font-semibold text-ivory">Live Stream</span>
          {overlayActive && (
            <span className="flex items-center gap-1 rounded-full border border-red-300/20 bg-red-400/10 px-2 py-0.5 text-[10px] font-bold text-red-200">
              <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" /> LIVE
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 text-xs">
          {status === 'loading' && <Loader2 className="h-3.5 w-3.5 animate-spin text-sand" />}
          {status === 'playing' && <Radio className="h-3.5 w-3.5 text-emerald-200" />}
          {status === 'offline' && <VideoOff className="h-3.5 w-3.5 text-amber" />}
          <span className={status === 'playing' ? 'text-emerald-100/80' : status === 'offline' ? 'text-amber' : 'text-taupe'}>
            {status === 'playing' ? 'Streaming' : status === 'loading' ? 'Connecting' : status === 'offline' ? 'Offline' : 'Idle'}
          </span>
        </div>
      </div>

      <div className="relative flex aspect-video items-center justify-center bg-[#080706]">
        <video
          ref={videoRef}
          className={`w-full h-full object-contain ${status === 'playing' ? 'opacity-100' : 'opacity-0'}`}
          muted
          playsInline
          controls={false}
        />

        {/* Bounding-box telemetry overlay */}
        {overlayActive && (
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute left-[12%] top-[20%] h-[40%] w-[28%] rounded border-2 border-sand/80">
              <span className="absolute -top-5 left-0 rounded bg-sand/90 px-1 text-[10px] font-mono text-[#141210]">VID 1042 · White</span>
            </div>
            <div className="absolute right-[15%] top-[30%] h-[36%] w-[24%] rounded border-2 border-amber/80">
              <span className="absolute -top-5 left-0 rounded bg-amber/90 px-1 text-[10px] font-mono text-[#141210]">VID 1043 · Red</span>
            </div>
            <div className="absolute bottom-[12%] left-[40%] h-[30%] w-[22%] rounded border-2 border-sand/70">
              <span className="absolute -top-5 left-0 rounded bg-sand/90 px-1 text-[10px] font-mono text-[#141210]">VID 1044 · Black</span>
            </div>
            {/* HUD corners */}
            <div className="absolute left-3 top-3 h-5 w-5 border-l-2 border-t-2 border-sand/60" />
            <div className="absolute right-3 top-3 h-5 w-5 border-r-2 border-t-2 border-sand/60" />
            <div className="absolute bottom-3 left-3 h-5 w-5 border-b-2 border-l-2 border-sand/60" />
            <div className="absolute bottom-3 right-3 h-5 w-5 border-b-2 border-r-2 border-sand/60" />
            <div className="absolute bottom-3 left-12 flex items-center gap-1.5 text-[10px] font-mono text-sand/90">
              <Crosshair className="h-3 w-3" /> DeepStream · 3 objects tracked
            </div>
          </div>
        )}

        {/* Fallback preview when offline */}
        {status !== 'playing' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center px-6">
            <div className="flex h-14 w-14 items-center justify-center rounded-full border border-white/10 bg-white/[0.04]">
              {status === 'loading' ? (
                <Loader2 className="h-6 w-6 animate-spin text-sand" />
              ) : (
                <VideoOff className="h-6 w-6 text-taupe" />
              )}
            </div>
            <div>
              <p className="text-sm font-semibold text-ivory/80">
                {status === 'loading' ? 'Connecting to stream…' : 'Stream offline'}
              </p>
              <p className="mt-1 max-w-sm text-xs text-taupe">
                {error ?? 'Local DeepStream feed is not available. Enter a stream URL below or start the pipeline.'}
              </p>
            </div>
            {status === 'offline' && (
              <div className="mt-1 flex items-center gap-2 text-[11px] font-mono text-taupe">
                <Square className="h-3 w-3" /> {url}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 border-t border-white/[0.08] p-3">
        <div className="flex flex-1 items-center gap-2 rounded-full border border-white/[0.1] bg-black/20 px-3 py-2 transition-colors focus-within:border-sand/40">
          <Play className="h-3.5 w-3.5 shrink-0 text-taupe" />
          <input
            value={inputUrl}
            onChange={(e) => setInputUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && inputUrl.trim()) setUrl(inputUrl.trim());
            }}
            placeholder="http://host/live/stream.m3u8"
            className="min-w-0 flex-1 bg-transparent font-mono text-xs text-ivory outline-none placeholder:text-taupe/70"
          />
        </div>
        <button
          onClick={() => inputUrl.trim() && setUrl(inputUrl.trim())}
          className="shrink-0 rounded-full border border-white/10 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-sand transition-colors hover:bg-white/[0.1]"
        >
          Connect
        </button>
      </div>
    </div>
  );
}
