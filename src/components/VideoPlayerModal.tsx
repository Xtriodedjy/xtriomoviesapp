import Hls from 'hls.js';
import {
  AlertCircle,
  ArrowLeft,
  Captions,
  ExternalLink,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../contexts/AppContext';
import { authorizeStreamPlayback } from '../lib/api';
import type { StreamingSourceDoc } from '../types/streaming';

interface VideoPlayerModalProps {
  contentId: string;
  contentType: 'movie' | 'episode';
  title: string;
  posterUrl: string;
  onClose: () => void;
  phoneView?: boolean;
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function VideoPlayerModal({
  contentId,
  contentType,
  title,
  posterUrl,
  onClose,
  phoneView = false,
}: VideoPlayerModalProps) {
  const { watchHistory, saveWatchProgress } = useApp();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  const [loadingAuth, setLoadingAuth] = useState(true);
  const [authError, setAuthError] = useState('');
  const [sources, setSources] = useState<StreamingSourceDoc[]>([]);
  const [selectedSourceIdx, setSelectedSourceIdx] = useState(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [playbackError, setPlaybackError] = useState('');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [subtitlesOn, setSubtitlesOn] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const historyItem = watchHistory.find((w) => w.contentId === contentId);
  const resumeSeconds =
    historyItem && !historyItem.completed && historyItem.progressSeconds > 5
      ? historyItem.progressSeconds
      : 0;

  const activeSource = sources[selectedSourceIdx] || null;

  const loadAuthorizedSources = async () => {
    setLoadingAuth(true);
    setAuthError('');
    try {
      const resp = await authorizeStreamPlayback(contentId, contentType);
      setSources(resp.sources);
      setSelectedSourceIdx(0);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to authorize playback.');
    } finally {
      setLoadingAuth(false);
    }
  };

  useEffect(() => {
    void loadAuthorizedSources();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contentId, contentType]);

  // Attach HLS.js or native HTML5 video when source changes
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !activeSource) return;
    if (activeSource.playbackType !== 'hls' && activeSource.playbackType !== 'mp4') {
      return;
    }

    if (!isSafeHttpUrl(activeSource.sourceUrl)) {
      setPlaybackError('Invalid streaming source URL.');
      return;
    }

    setPlaybackError('');
    setIsBuffering(true);

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const applyResume = () => {
      if (resumeSeconds > 0 && video.duration > resumeSeconds + 3) {
        video.currentTime = resumeSeconds;
      }
    };

    if (activeSource.playbackType === 'hls') {
      if (Hls.isSupported()) {
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false,
        });
        hlsRef.current = hls;
        hls.loadSource(activeSource.sourceUrl);
        hls.attachMedia(video);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          setIsBuffering(false);
          applyResume();
        });
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (data.fatal) {
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
              hls.startLoad();
            } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
              hls.recoverMediaError();
            } else {
              setPlaybackError('Stream playback error occurred. Try switching sources or retrying.');
              setIsBuffering(false);
            }
          }
        });
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = activeSource.sourceUrl;
        video.addEventListener('loadedmetadata', applyResume, { once: true });
      } else {
        setPlaybackError('HLS playback is not supported in this browser.');
      }
    } else {
      video.src = activeSource.sourceUrl;
      video.addEventListener('loadedmetadata', applyResume, { once: true });
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [activeSource, resumeSeconds]);

  // Periodically save watch history every 10s
  useEffect(() => {
    if (!isPlaying || duration <= 0) return;
    const id = window.setInterval(() => {
      if (videoRef.current) {
        void saveWatchProgress({
          contentId,
          contentType,
          title,
          posterUrl,
          progressSeconds: videoRef.current.currentTime,
          durationSeconds: videoRef.current.duration || duration,
        });
      }
    }, 10_000);
    return () => window.clearInterval(id);
  }, [isPlaying, duration, contentId, contentType, title, posterUrl, saveWatchProgress]);

  const handleClose = () => {
    if (videoRef.current && videoRef.current.duration > 0) {
      void saveWatchProgress({
        contentId,
        contentType,
        title,
        posterUrl,
        progressSeconds: videoRef.current.currentTime,
        durationSeconds: videoRef.current.duration,
      });
    }
    onClose();
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      void v.play();
    } else {
      v.pause();
    }
  };

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen();
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  const toggleSubtitles = () => {
    const v = videoRef.current;
    if (!v || v.textTracks.length === 0) return;
    const next = !subtitlesOn;
    v.textTracks[0].mode = next ? 'showing' : 'hidden';
    setSubtitlesOn(next);
  };

  return (
    <div
      ref={containerRef}
      className={`fixed inset-0 z-50 bg-black flex flex-col justify-between select-none ${
        phoneView ? 'max-w-[430px] mx-auto border-x border-white/15' : ''
      }`}
    >
      {/* Top Player Bar */}
      <div className="relative z-20 flex items-center justify-between px-4 sm:px-8 py-4 bg-gradient-to-b from-black/90 to-transparent">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={handleClose}
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            aria-label="Back to catalog"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-white truncate">{title}</h2>
            {activeSource && (
              <p className="text-xs text-zinc-400 truncate">
                {activeSource.provider} · {activeSource.playbackType.toUpperCase()}
                {activeSource.quality ? ` · ${activeSource.quality}` : ''}
              </p>
            )}
          </div>
        </div>

        {sources.length > 1 && (
          <div className="flex items-center gap-1 p-1 bg-white/10 rounded-lg">
            {sources.map((s, idx) => (
              <button
                key={s.sourceId}
                onClick={() => setSelectedSourceIdx(idx)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  idx === selectedSourceIdx ? 'bg-[#E50914] text-white' : 'text-zinc-300 hover:text-white'
                }`}
              >
                {s.quality || s.provider}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main Viewport */}
      <div className="relative flex-1 flex items-center justify-center overflow-hidden">
        {loadingAuth ? (
          <div className="text-center space-y-3">
            <Loader2 className="w-9 h-9 text-[#E50914] animate-spin mx-auto" />
            <p className="text-sm text-zinc-300">Verifying membership and authorized sources...</p>
          </div>
        ) : authError ? (
          <div className="max-w-md mx-4 bg-[#111115] border border-white/10 rounded-xl p-6 text-center space-y-4">
            <AlertCircle className="w-10 h-10 text-[#E50914] mx-auto" />
            <h3 className="text-lg font-bold text-white">Playback Restricted</h3>
            <p className="text-sm text-zinc-400">{authError}</p>
            <button
              onClick={handleClose}
              className="px-4 py-2 bg-[#E50914] hover:bg-[#F40612] text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              Return to Catalog
            </button>
          </div>
        ) : !activeSource ? (
          <div className="max-w-md mx-4 bg-[#111115] border border-white/10 rounded-xl p-6 text-center space-y-4">
            <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
            <h3 className="text-lg font-bold text-white">No Authorized Stream Attached</h3>
            <p className="text-sm text-zinc-400 leading-relaxed">
              This title currently has metadata only. No authorized HLS, MP4, or embed streaming source is attached in Firestore. Administrators can attach an authorized source in Admin Control Panel → Streaming Sources.
            </p>
            <button
              onClick={handleClose}
              className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white text-sm font-medium rounded-lg cursor-pointer"
            >
              Close Player
            </button>
          </div>
        ) : activeSource.playbackType === 'embed' && isSafeHttpUrl(activeSource.sourceUrl) ? (
          <iframe
            src={activeSource.sourceUrl}
            title={title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            sandbox="allow-scripts allow-same-origin allow-presentation"
            className="w-full h-full border-0"
          />
        ) : activeSource.playbackType === 'external' || activeSource.playbackType === 'metadata_only' ? (
          <div className="max-w-md mx-4 bg-[#111115] border border-white/10 rounded-xl p-6 text-center space-y-4">
            <ExternalLink className="w-9 h-9 text-[#E50914] mx-auto" />
            <h3 className="text-lg font-bold text-white">External Provider Link</h3>
            <p className="text-sm text-zinc-400">
              {activeSource.provider} provides playback via an authorized external service rather than a direct HLS/MP4 stream.
            </p>
            {isSafeHttpUrl(activeSource.sourceUrl) && (
              <a
                href={activeSource.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#E50914] hover:bg-[#F40612] text-white text-sm font-semibold rounded-lg"
              >
                Open Authorized Provider
                <ExternalLink className="w-4 h-4" />
              </a>
            )}
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              playsInline
              onClick={togglePlay}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onWaiting={() => setIsBuffering(true)}
              onCanPlay={() => setIsBuffering(false)}
              onTimeUpdate={() => {
                if (videoRef.current) setCurrentTime(videoRef.current.currentTime);
              }}
              onLoadedMetadata={() => {
                if (videoRef.current) setDuration(videoRef.current.duration);
              }}
              onError={() => {
                setIsBuffering(false);
                setPlaybackError('Video stream could not be loaded. Check source URL or CORS headers.');
              }}
              className="w-full h-full max-h-[82vh] object-contain cursor-pointer"
              crossOrigin="anonymous"
            >
              {activeSource.subtitleUrl && isSafeHttpUrl(activeSource.subtitleUrl) && (
                <track
                  kind="subtitles"
                  src={activeSource.subtitleUrl}
                  srcLang="en"
                  label="English"
                />
              )}
            </video>

            {isBuffering && !playbackError && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <Loader2 className="w-10 h-10 text-[#E50914] animate-spin" />
              </div>
            )}

            {playbackError && (
              <div className="absolute inset-0 bg-black/80 flex items-center justify-center p-4">
                <div className="max-w-sm bg-[#111115] border border-white/10 rounded-xl p-5 text-center space-y-3">
                  <AlertCircle className="w-8 h-8 text-[#E50914] mx-auto" />
                  <p className="text-sm text-zinc-300">{playbackError}</p>
                  <button
                    onClick={() => void loadAuthorizedSources()}
                    className="px-4 py-2 bg-[#E50914] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Retry Stream
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Custom HTML5/HLS Controls Bar */}
      {activeSource &&
        (activeSource.playbackType === 'hls' || activeSource.playbackType === 'mp4') &&
        !authError && (
          <div className="relative z-20 px-4 sm:px-8 py-4 bg-gradient-to-t from-black/95 via-black/75 to-transparent space-y-3">
            {/* Seek Bar */}
            <div className="flex items-center gap-3">
              <span className="text-xs text-zinc-300 font-mono-tabular w-14 text-right">
                {formatTime(currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={duration || 100}
                step={0.5}
                value={currentTime}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (videoRef.current) {
                    videoRef.current.currentTime = val;
                  }
                  setCurrentTime(val);
                }}
                aria-label="Seek timeline"
                className="flex-1 accent-[#E50914] h-1.5 bg-white/20 rounded-lg cursor-pointer"
              />
              <span className="text-xs text-zinc-400 font-mono-tabular w-14">
                {formatTime(duration)}
              </span>
            </div>

            {/* Buttons Row */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <button
                  onClick={togglePlay}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="p-2 rounded-lg bg-[#E50914] hover:bg-[#F40612] text-white transition-colors cursor-pointer"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-white" />}
                </button>

                <button
                  onClick={() => {
                    const v = videoRef.current;
                    if (!v) return;
                    v.muted = !muted;
                    setMuted(!muted);
                  }}
                  aria-label={muted ? 'Unmute' : 'Mute'}
                  className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  {muted || volume === 0 ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>

                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={muted ? 0 : volume}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setVolume(v);
                    setMuted(v === 0);
                    if (videoRef.current) {
                      videoRef.current.volume = v;
                      videoRef.current.muted = v === 0;
                    }
                  }}
                  aria-label="Volume"
                  className="w-20 sm:w-24 accent-[#E50914] h-1 bg-white/20 rounded cursor-pointer"
                />
              </div>

              <div className="flex items-center gap-2 sm:gap-3">
                <select
                  value={playbackRate}
                  onChange={(e) => {
                    const r = Number(e.target.value);
                    setPlaybackRate(r);
                    if (videoRef.current) videoRef.current.playbackRate = r;
                  }}
                  aria-label="Playback speed"
                  className="px-2 py-1.5 bg-white/10 border border-white/10 rounded-md text-xs text-white focus:outline-none cursor-pointer"
                >
                  <option value={0.75} className="bg-[#111115]">0.75x</option>
                  <option value={1} className="bg-[#111115]">1x</option>
                  <option value={1.25} className="bg-[#111115]">1.25x</option>
                  <option value={1.5} className="bg-[#111115]">1.5x</option>
                </select>

                {activeSource.subtitleUrl && (
                  <button
                    onClick={toggleSubtitles}
                    aria-label="Toggle subtitles"
                    className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                      subtitlesOn
                        ? 'bg-[#E50914] border-[#E50914] text-white'
                        : 'bg-white/10 border-white/10 text-zinc-300 hover:text-white'
                    }`}
                  >
                    <Captions className="w-4 h-4" />
                  </button>
                )}

                <button
                  onClick={() => void toggleFullscreen()}
                  aria-label="Toggle fullscreen"
                  className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  {isFullscreen ? (
                    <Minimize className="w-4 h-4" />
                  ) : (
                    <Maximize className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
    </div>
  );
}
