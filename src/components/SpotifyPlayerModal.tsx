import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Volume2,
  VolumeX,
  Volume1,
  Music,
  ListMusic,
  UploadCloud,
  Plus,
  Trash2,
  X,
  Minimize2,
  Maximize2,
  Sparkles,
  Radio,
  Sliders,
  Activity,
  Mic,
  MonitorSpeaker,
  Search,
  Subtitles,
  Flame,
  RotateCcw,
  Globe,
  Square,
  ExternalLink
} from 'lucide-react';
import {
  Track,
  TrackSourceType,
  PRESET_COSMIC_TRACKS,
  SPOTIFY_COSMIC_PRESETS,
  PLATFORM_META,
  formatTime,
  parseAnyMusicUrl,
  isSameTrackUrl
} from '../utils/music';
import {
  MusicAudioDSP,
  EQ_PRESETS
} from '../audio/MusicAudioDSP';
import {
  LyricLine,
  PRESET_TRACK_LYRICS,
  parseLRC,
  buildTimedLyricsFromPlain,
  fetchSyncedLyrics,
  extractStreamMetadata,
  extractAudioFileMetadata,
  identifyTrackByLyricsSnippet,
  getActiveLyricLine,
  isPlaceholderTrackTitle,
  ExtractedTrackMeta
} from '../utils/lyrics';
import {
  LiveLyricsExtractor,
  isLiveLyricsExtractionSupported
} from '../utils/liveLyricsExtractor';
import {
  universeSyncState,
  triggerCosmicMusicExplosion
} from '../audio/UniverseSyncBridge';

interface SpotifyPlayerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTrackChange?: (track: Track | null) => void;
  lyricsVisible?: boolean;
  onToggleLyrics?: () => void;
  initialTab?: 'queue' | 'streaming' | 'lyrics' | 'sync' | 'upload';
}

const EMBED_SOURCES: TrackSourceType[] = [
  'youtube',
  'ytmusic',
  'spotify',
  'apple',
  'soundcloud',
  'deezer',
  'tidal'
];

function isEmbedSource(source?: TrackSourceType | null): boolean {
  return !!source && EMBED_SOURCES.includes(source);
}

function getPlatformGradient(source?: TrackSourceType | null): string {
  switch (source) {
    case 'spotify':
      return 'linear-gradient(135deg, #062b17 0%, #0d4a26 55%, #071911 100%)';
    case 'ytmusic':
      return 'linear-gradient(135deg, #2b0612 0%, #591125 55%, #17040a 100%)';
    case 'youtube':
      return 'linear-gradient(135deg, #2a0918 0%, #4d1330 55%, #12060d 100%)';
    case 'apple':
      return 'linear-gradient(135deg, #2c0913 0%, #5c182c 55%, #16060b 100%)';
    case 'soundcloud':
      return 'linear-gradient(135deg, #2c1404 0%, #5e2c0b 55%, #140903 100%)';
    case 'deezer':
      return 'linear-gradient(135deg, #1d0930 0%, #3f1863 55%, #0f0518 100%)';
    case 'tidal':
      return 'linear-gradient(135deg, #0c1420 0%, #1d2c40 55%, #060a10 100%)';
    case 'local':
      return 'linear-gradient(135deg, #052620 0%, #0c4d41 55%, #041312 100%)';
    default:
      return 'linear-gradient(135deg, #071a30 0%, #0e3358 55%, #050d1a 100%)';
  }
}

export function SpotifyPlayerModal({
  isOpen,
  onClose,
  onTrackChange,
  lyricsVisible = false,
  onToggleLyrics,
  initialTab = 'queue'
}: SpotifyPlayerModalProps) {
  // Playlist & track state
  const [tracks, setTracks] = useState<Track[]>(PRESET_COSMIC_TRACKS);
  const [currentTrackIndex, setCurrentTrackIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(PRESET_COSMIC_TRACKS[0]?.duration || 240);
  const [volume, setVolume] = useState<number>(0.8);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isShuffle, setIsShuffle] = useState<boolean>(false);
  const [repeatMode, setRepeatMode] = useState<'off' | 'all' | 'one'>('all');
  const [isMinimized, setIsMinimized] = useState<boolean>(false);

  // Navigation tabs
  const [activeTab, setActiveTab] = useState<'queue' | 'streaming' | 'lyrics' | 'sync' | 'upload'>('queue');

  // Equalizer & Universe Sync state
  const [bass, setBass] = useState<number>(0);
  const [mid, setMid] = useState<number>(0);
  const [treble, setTreble] = useState<number>(0);
  const [amplifier, setAmplifier] = useState<number>(1.0);
  const [activePreset, setActivePreset] = useState<string>('flat');
  const [syncEnabled, setSyncEnabled] = useState<boolean>(true);
  const [syncIntensity, setSyncIntensity] = useState<number>(1.1);
  const [embedBpm, setEmbedBpm] = useState<number>(102);
  const [captureMode, setCaptureMode] = useState<'none' | 'tab' | 'mic'>('none');
  const [captureMessage, setCaptureMessage] = useState<string | null>(null);
  const [audioSourceBadge, setAudioSourceBadge] = useState<'element' | 'tab' | 'mic' | 'pulse' | 'idle'>('idle');

  // Multi-platform streaming input
  const [streamInput, setStreamInput] = useState<string>('');
  const [streamTitleInput, setStreamTitleInput] = useState<string>('');
  const [streamArtistInput, setStreamArtistInput] = useState<string>('');
  const [streamError, setStreamError] = useState<string | null>(null);
  const [platformFilter, setPlatformFilter] = useState<'all' | 'spotify' | 'ytmusic' | 'apple'>('all');
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [streamPreview, setStreamPreview] = useState<{
    loading: boolean;
    platform?: string;
    meta?: ExtractedTrackMeta;
  } | null>(null);

  // Lyrics & auto-identification state
  const [lyricLines, setLyricLines] = useState<LyricLine[]>(() => parseLRC(PRESET_TRACK_LYRICS['preset-1'] || ''));
  const [lyricSource, setLyricSource] = useState<'preset' | 'lrclib' | 'lyricsovh' | 'manual' | 'live' | 'none'>('preset');
  const [lyricQueryTitle, setLyricQueryTitle] = useState<string>('');
  const [lyricQueryArtist, setLyricQueryArtist] = useState<string>('');
  const [snippetInput, setSnippetInput] = useState<string>('');
  const [lyricSearching, setLyricSearching] = useState<boolean>(false);
  const [lyricStatus, setLyricStatus] = useState<string | null>('Letras cósmicas prontas para sincronização.');
  const [manualLrcText, setManualLrcText] = useState<string>('');
  const [lyricOffsetSec, setLyricOffsetSec] = useState<number>(0);
  const [liveExtractActive, setLiveExtractActive] = useState<boolean>(false);
  const [liveAutoIdentify, setLiveAutoIdentify] = useState<boolean>(true);
  const [liveExtractLang, setLiveExtractLang] = useState<'pt-BR' | 'en-US' | 'es-ES'>('pt-BR');
  const [identifiedBadge, setIdentifiedBadge] = useState<{ title: string; artist: string; confidence: number } | null>(null);
  const liveExtractorRef = useRef<LiveLyricsExtractor | null>(null);
  const liveLinesRef = useRef<LyricLine[]>([]);
  const liveSnippetBufferRef = useRef<string>('');
  const liveAutoIdentifyRef = useRef<boolean>(true);
  const lastIdentifyAttemptRef = useRef<number>(0);
  const identifyInFlightRef = useRef<boolean>(false);
  const identifiedLockedRef = useRef<boolean>(false);

  // Refs
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const embedHostRef = useRef<HTMLDivElement | null>(null);
  const embedSlotRef = useRef<HTMLDivElement | null>(null);
  const activeLyricRowRef = useRef<HTMLButtonElement | null>(null);
  const dspRef = useRef<MusicAudioDSP | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const visualizerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const embedClockRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(false);
  const currentTrackRef = useRef<Track | null>(PRESET_COSMIC_TRACKS[0] || null);
  const lyricLinesRef = useRef<LyricLine[]>(lyricLines);
  const lyricOffsetRef = useRef<number>(0);
  const embedBpmRef = useRef<number>(102);
  const syncEnabledRef = useRef<boolean>(true);
  const syncIntensityRef = useRef<number>(1.1);
  const lastUiClockSyncRef = useRef<number>(0);
  const lastSourceBadgeRef = useRef<string>('idle');
  const ytLiveClockActiveRef = useRef<boolean>(false);
  const lastActiveLyricIdxRef = useRef<number>(-1);
  const trackLyricsCacheRef = useRef<
    Map<
      string,
      {
        lines: LyricLine[];
        source: 'preset' | 'lrclib' | 'lyricsovh' | 'manual' | 'live' | 'none';
        status: string;
        queryTitle?: string;
        queryArtist?: string;
      }
    >
  >(new Map());
  const [activeLyricIndex, setActiveLyricIndex] = useState<number>(-1);

  const currentTrack = tracks[currentTrackIndex] || null;

  // Keep refs in sync
  useEffect(() => { isPlayingRef.current = isPlaying; }, [isPlaying]);
  useEffect(() => { currentTrackRef.current = currentTrack; }, [currentTrack]);
  useEffect(() => { lyricLinesRef.current = lyricLines; }, [lyricLines]);
  useEffect(() => { lyricOffsetRef.current = lyricOffsetSec; }, [lyricOffsetSec]);
  useEffect(() => { embedBpmRef.current = embedBpm; }, [embedBpm]);
  useEffect(() => { syncEnabledRef.current = syncEnabled; }, [syncEnabled]);
  useEffect(() => { syncIntensityRef.current = syncIntensity; }, [syncIntensity]);
  useEffect(() => { liveAutoIdentifyRef.current = liveAutoIdentify; }, [liveAutoIdentify]);

  const sendYouTubeCommand = useCallback((func: string, args: unknown[] = []) => {
    const win = iframeRef.current?.contentWindow;
    const src = currentTrackRef.current?.sourceType;
    if (!win || (src !== 'youtube' && src !== 'ytmusic')) return;
    try {
      win.postMessage(JSON.stringify({ event: 'command', func, args }), 'https://www.youtube.com');
    } catch {
      // Ignore cross-origin command errors
    }
  }, []);

  // Keep OS / browser MediaSession metadata synchronized with the active identified track
  useEffect(() => {
    if (!currentTrack || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      const MediaMeta = (window as unknown as { MediaMetadata?: new (init: Record<string, unknown>) => MediaMetadata }).MediaMetadata;
      if (MediaMeta) {
        navigator.mediaSession.metadata = new MediaMeta({
          title: currentTrack.title,
          artist: currentTrack.artist,
          artwork: currentTrack.coverUrl ? [{ src: currentTrack.coverUrl, sizes: '300x300', type: 'image/jpeg' }] : []
        });
      }
    } catch {
      // Ignore MediaSession errors in restricted iframe contexts
    }
  }, [currentTrack?.id, currentTrack?.title, currentTrack?.artist, currentTrack?.coverUrl]);

  // Debounced automatic link identification preview as soon as a streaming URL is pasted
  useEffect(() => {
    const trimmed = streamInput.trim();
    if (!trimmed) {
      setStreamPreview(null);
      return;
    }
    const parsed = parseAnyMusicUrl(trimmed);
    if (parsed.platform === 'invalid' || !parsed.embedUrl) {
      setStreamPreview(null);
      return;
    }

    let cancelled = false;
    setStreamPreview({ loading: true, platform: parsed.label });
    const timer = window.setTimeout(() => {
      void extractStreamMetadata(trimmed, parsed.platform, parsed.id).then((meta) => {
        if (cancelled) return;
        if (meta.title || meta.artist) {
          setStreamPreview({ loading: false, platform: parsed.label, meta });
          setStreamTitleInput((prev) => prev || meta.title || '');
          setStreamArtistInput((prev) => prev || meta.artist || '');
        } else {
          setStreamPreview(null);
        }
      });
    }, 360);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [streamInput]);

  // Initialize DSP engine once
  if (!dspRef.current) {
    dspRef.current = new MusicAudioDSP();
  }
  if (!liveExtractorRef.current) {
    liveExtractorRef.current = new LiveLyricsExtractor();
  }

  // Sync requested initialTab when modal opens
  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
      setIsMinimized(false);
    }
  }, [isOpen, initialTab]);

  // Cleanup live lyrics extractor on unmount
  useEffect(() => {
    return () => {
      liveExtractorRef.current?.stop();
    };
  }, []);

  const handleNextTrack = useCallback((fromAutoEnd = false) => {
    setTracks((prevTracks) => {
      if (prevTracks.length === 0) return prevTracks;
      setCurrentTrackIndex((prevIdx) => {
        const active = prevTracks[prevIdx];
        if (repeatMode === 'one' && fromAutoEnd && active && !isEmbedSource(active.sourceType)) {
          if (audioRef.current) {
            audioRef.current.currentTime = 0;
            audioRef.current.play().catch(() => {});
          }
          return prevIdx;
        }
        if (isShuffle && prevTracks.length > 1) {
          let next = Math.floor(Math.random() * prevTracks.length);
          while (next === prevIdx) next = Math.floor(Math.random() * prevTracks.length);
          return next;
        }
        return (prevIdx + 1) % prevTracks.length;
      });
      return prevTracks;
    });
    setIsPlaying(true);
  }, [isShuffle, repeatMode]);

  // Initialize HTML5 Audio Element & DSP chain
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'auto';
    // Preload the first preset track (Miji) so playback starts instantly
    if (PRESET_COSMIC_TRACKS[0]?.url) {
      audio.src = PRESET_COSMIC_TRACKS[0].url;
      audio.load();
    }
    audio.crossOrigin = 'anonymous';
    audioRef.current = audio;

    const handleTimeUpdate = () => {
      if (!isEmbedSource(currentTrackRef.current?.sourceType)) {
        setCurrentTime(audio.currentTime);
      }
    };
    const handleLoadedMetadata = () => {
      if (!isNaN(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const handleEnded = () => {
      handleNextTrack(true);
    };
    const handleError = () => {
      if (!isEmbedSource(currentTrackRef.current?.sourceType)) {
        setIsPlaying(false);
      }
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);

    dspRef.current?.attach(audio);

    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
      dspRef.current?.stopExternalCapture();
    };
  }, [handleNextTrack]);

  // Continuous 60Hz Universe Sync & Lyrics Engine (runs even when modal is minimized/closed)
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    const freqData = new Uint8Array(64);

    const loop = (now: number) => {
      const dt = Math.min(0.08, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const track = currentTrackRef.current;
      const isEmbed = isEmbedSource(track?.sourceType);
      const playing = isPlayingRef.current;

      // Advance internal clock for cross-origin streaming embeds when live YouTube postMessage time isn't arriving
      if (playing && isEmbed) {
        if (!ytLiveClockActiveRef.current) {
          embedClockRef.current += dt;
        }
        if (now - lastUiClockSyncRef.current > 300) {
          lastUiClockSyncRef.current = now;
          setCurrentTime(embedClockRef.current);
        }
      }

      const effectiveTime = Math.max(
        0,
        (isEmbed ? embedClockRef.current : audioRef.current?.currentTime || 0) + lyricOffsetRef.current
      );

      // Compute DSP audio analysis + beat detection
      const dsp = dspRef.current;
      if (dsp) {
        const externalActive = dsp.getExternalMode() !== 'none';
        dsp.sampleFrameAnalysis(universeSyncState.audio, dt, {
          isEmbedPlaying: playing && isEmbed && !externalActive,
          bpm: track?.bpm || embedBpmRef.current,
          isElementPlaying: playing && !isEmbed && !externalActive
        });

        const src = universeSyncState.audio.source;
        if (src !== lastSourceBadgeRef.current) {
          lastSourceBadgeRef.current = src;
          setAudioSourceBadge(src);
        }

        // Sync capture mode if user stopped sharing tab in browser UI
        if (externalActive === false && captureMode !== 'none') {
          setCaptureMode('none');
        }
      }

      const activeLyric = getActiveLyricLine(lyricLinesRef.current, effectiveTime);
      if (activeLyric.index !== lastActiveLyricIdxRef.current) {
        lastActiveLyricIdxRef.current = activeLyric.index;
        setActiveLyricIndex(activeLyric.index);
      }

      // Write live state to bridge
      universeSyncState.syncEnabled = syncEnabledRef.current;
      universeSyncState.syncIntensity = syncIntensityRef.current;
      universeSyncState.isPlaying = playing || dsp?.getExternalMode() !== 'none';
      universeSyncState.sourceType = track?.sourceType || null;
      universeSyncState.trackTitle = track?.title || '';
      universeSyncState.trackArtist = track?.artist || '';
      universeSyncState.currentTime = effectiveTime;
      universeSyncState.duration = track?.duration || 0;
      universeSyncState.bpm = track?.bpm || embedBpmRef.current;
      universeSyncState.lyricLines = lyricLinesRef.current;
      universeSyncState.activeLyric = activeLyric;

      // Draw spectrum analyzer only when Sync/EQ canvas is mounted & visible
      const canvas = visualizerCanvasRef.current;
      if (canvas && dsp) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          dsp.getByteFrequencyData(freqData);
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          const bars = 40;
          const step = Math.floor(freqData.length / bars) || 1;
          const barW = (w / bars) * 0.72;
          const gap = (w / bars) * 0.28;
          const audio = universeSyncState.audio;

          for (let i = 0; i < bars; i++) {
            let pct = 0;
            if (audio.source === 'pulse') {
              const norm = i / bars;
              const wave = Math.sin(now * 0.006 + i * 0.45) * 0.2 + 0.8;
              pct =
                norm < 0.3
                  ? audio.bass * wave
                  : norm < 0.7
                  ? audio.mid * wave
                  : audio.treble * wave;
            } else {
              pct = (freqData[Math.min(freqData.length - 1, i * step)] || 0) / 255;
            }
            const barH = Math.max(3, Math.min(1, pct * 1.15) * (h - 6));
            const x = i * (barW + gap) + gap * 0.5;
            const y = h - barH;
            const grad = ctx.createLinearGradient(0, h, 0, 0);
            grad.addColorStop(0, 'rgba(148, 163, 184, 0.35)');
            grad.addColorStop(0.55, 'rgba(125, 211, 252, 0.72)');
            grad.addColorStop(1, 'rgba(241, 245, 249, 0.92)');
            ctx.fillStyle = grad;
            ctx.fillRect(x, y, barW, barH);
          }
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [captureMode]);

  // Volume change
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  // Load lyrics automatically when track switches (uses per-track cache and avoids searching placeholder titles)
  const autoLoadLyricsForTrack = useCallback(async (track: Track) => {
    setLyricOffsetSec(0);
    setIdentifiedBadge(null);

    const cached = trackLyricsCacheRef.current.get(track.id);
    if (cached) {
      setLyricLines(cached.lines);
      setLyricSource(cached.source);
      setLyricStatus(cached.status);
      if (cached.queryTitle) setLyricQueryTitle(cached.queryTitle);
      if (cached.queryArtist) setLyricQueryArtist(cached.queryArtist);
      return;
    }

    if (track.lrcLyrics) {
      const parsed = parseLRC(track.lrcLyrics);
      setLyricLines(parsed);
      setLyricSource('manual');
      setLyricStatus('Letra sincronizada carregada da faixa.');
      trackLyricsCacheRef.current.set(track.id, {
        lines: parsed,
        source: 'manual',
        status: 'Letra sincronizada carregada da faixa.',
        queryTitle: track.title,
        queryArtist: track.artist
      });
      return;
    }

    if (PRESET_TRACK_LYRICS[track.id]) {
      const parsed = parseLRC(PRESET_TRACK_LYRICS[track.id]);
      setLyricLines(parsed);
      setLyricSource('preset');
      setLyricStatus('Legendas cósmicas sincronizadas.');
      return;
    }

    if (isPlaceholderTrackTitle(track.title, track.artist)) {
      setLyricLines([]);
      setLyricSource('none');
      setLyricStatus('Identificando faixa pelo link...');
      return;
    }

    setLyricQueryTitle(track.title);
    setLyricQueryArtist(track.artist);
    setLyricLines([]);
    setLyricSource('none');
    setLyricStatus('Buscando letra sincronizada...');

    const res = await fetchSyncedLyrics(track.title, track.artist, track.duration || 210);
    if (res.synced.length > 0 && currentTrackRef.current?.id === track.id) {
      const resolvedTitle = res.trackName || track.title;
      const resolvedArtist = res.artistName || track.artist;
      const statusMsg =
        res.source === 'lrclib'
          ? `Sincronizada via LRCLIB · ${resolvedTitle}${res.artistName ? ` — ${res.artistName}` : ''}`
          : `Letra via lyrics.ovh · ${resolvedTitle}`;
      setLyricLines(res.synced);
      setLyricSource(res.source);
      setLyricStatus(statusMsg);
      trackLyricsCacheRef.current.set(track.id, {
        lines: res.synced,
        source: res.source,
        status: statusMsg,
        queryTitle: resolvedTitle,
        queryArtist: resolvedArtist
      });
      if (res.duration && res.duration > 20) {
        setDuration(res.duration);
        setTracks((prev) =>
          prev.map((t) =>
            t.id === track.id
              ? {
                  ...t,
                  duration: res.duration || t.duration
                }
              : t
          )
        );
      }
    } else if (currentTrackRef.current?.id === track.id) {
      setLyricStatus('Nenhuma letra automática encontrada. Pesquise acima, cole LRC ou ouça ao vivo.');
    }
  }, []);

  // Listen for real YouTube / YouTube Music IFrame playback progress & state events
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== 'https://www.youtube.com' && event.origin !== 'https://www.youtube-nocookie.com') return;
      if (event.source !== iframeRef.current?.contentWindow) return;
      const track = currentTrackRef.current;
      if (!track || (track.sourceType !== 'youtube' && track.sourceType !== 'ytmusic')) return;
      let payload: Record<string, unknown> | null = null;
      if (typeof event.data === 'string') {
        try {
          payload = JSON.parse(event.data);
        } catch {
          return;
        }
      } else if (event.data && typeof event.data === 'object') {
        payload = event.data as Record<string, unknown>;
      }
      if (!payload || payload.event !== 'infoDelivery') return;
      const info = payload.info as Record<string, unknown> | undefined;
      if (!info) return;

      if (typeof info.currentTime === 'number' && Number.isFinite(info.currentTime) && info.currentTime >= 0) {
        ytLiveClockActiveRef.current = true;
        embedClockRef.current = info.currentTime;
      }
      if (typeof info.duration === 'number' && Number.isFinite(info.duration) && info.duration > 10) {
        setDuration(info.duration);
        setTracks((prev) =>
          prev.map((t) => (t.id === track.id && Math.abs(t.duration - (info.duration as number)) > 2 ? { ...t, duration: info.duration as number } : t))
        );
      }
      if (typeof info.playerState === 'number') {
        if (info.playerState === 1) {
          setIsPlaying(true);
        } else if (info.playerState === 2) {
          setIsPlaying(false);
        } else if (info.playerState === 0) {
          handleNextTrack(true);
        }
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [handleNextTrack]);

  // Keep the single persistent iframe visually docked over the queue slot without remounting on tab changes
  useEffect(() => {
    const syncHostPosition = () => {
      const host = embedHostRef.current;
      if (!host) return;
      const slot = embedSlotRef.current;
      const shouldShow =
        isOpen &&
        !isMinimized &&
        activeTab === 'queue' &&
        isEmbedSource(currentTrackRef.current?.sourceType) &&
        !!slot;

      if (shouldShow && slot) {
        const rect = slot.getBoundingClientRect();
        if (rect.width > 10 && rect.height > 10) {
          host.style.position = 'fixed';
          host.style.top = `${Math.round(rect.top)}px`;
          host.style.left = `${Math.round(rect.left)}px`;
          host.style.width = `${Math.round(rect.width)}px`;
          host.style.height = `${Math.round(rect.height)}px`;
          host.style.bottom = 'auto';
          host.style.right = 'auto';
          host.style.opacity = '1';
          host.style.pointerEvents = 'auto';
          host.style.zIndex = '60';
          return;
        }
      }

      // Park invisibly while keeping audio stream alive
      host.style.position = 'fixed';
      host.style.top = 'auto';
      host.style.left = 'auto';
      host.style.bottom = '8px';
      host.style.right = '8px';
      host.style.width = '240px';
      host.style.height = '135px';
      host.style.opacity = '0.001';
      host.style.pointerEvents = 'none';
      host.style.zIndex = '-50';
    };

    syncHostPosition();
    const rafId = requestAnimationFrame(syncHostPosition);
    const intervalId = window.setInterval(syncHostPosition, 160);
    window.addEventListener('resize', syncHostPosition);
    window.addEventListener('scroll', syncHostPosition, true);
    return () => {
      cancelAnimationFrame(rafId);
      window.clearInterval(intervalId);
      window.removeEventListener('resize', syncHostPosition);
      window.removeEventListener('scroll', syncHostPosition, true);
    };
  }, [isOpen, isMinimized, activeTab, currentTrack?.id]);

  // Gently scroll active lyric row into view in the Lyrics tab
  useEffect(() => {
    if (isOpen && !isMinimized && activeTab === 'lyrics' && activeLyricRowRef.current) {
      activeLyricRowRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLyricIndex, activeTab, isOpen, isMinimized]);

  // Handle Track Switching
  useEffect(() => {
    if (!currentTrack) {
      onTrackChange?.(null);
      return;
    }

    onTrackChange?.(currentTrack);
    ytLiveClockActiveRef.current = false;
    embedClockRef.current = 0;
    setCurrentTime(0);
    if (currentTrack.bpm) setEmbedBpm(currentTrack.bpm);
    void autoLoadLyricsForTrack(currentTrack);

    if (!isEmbedSource(currentTrack.sourceType)) {
      if (audioRef.current) {
        audioRef.current.src = currentTrack.url;
        audioRef.current.load();
        dspRef.current?.resumeContext();
        if (isPlaying) {
          audioRef.current.play().catch(() => setIsPlaying(false));
        }
      }
    } else {
      audioRef.current?.pause();
      setDuration(currentTrack.duration || 240);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrackIndex, tracks.length]);

  const togglePlay = useCallback(() => {
    if (!currentTrack) return;
    dspRef.current?.resumeContext();
    const isEmbed = isEmbedSource(currentTrack.sourceType);

    if (isPlaying) {
      if (!isEmbed) audioRef.current?.pause();
      else sendYouTubeCommand('pauseVideo');
      setIsPlaying(false);
    } else {
      if (!isEmbed) audioRef.current?.play().catch(() => {});
      else sendYouTubeCommand('playVideo');
      setIsPlaying(true);
    }
  }, [currentTrack, isPlaying, sendYouTubeCommand]);

  const handlePrevTrack = useCallback(() => {
    if (tracks.length === 0) return;
    if (currentTime > 3) {
      if (isEmbedSource(currentTrack?.sourceType)) {
        embedClockRef.current = 0;
        sendYouTubeCommand('seekTo', [0, true]);
        setCurrentTime(0);
      } else if (audioRef.current) {
        audioRef.current.currentTime = 0;
      }
      return;
    }
    const prevIdx = (currentTrackIndex - 1 + tracks.length) % tracks.length;
    setCurrentTrackIndex(prevIdx);
    setIsPlaying(true);
  }, [tracks.length, currentTime, currentTrack?.sourceType, currentTrackIndex, sendYouTubeCommand]);

  // Wire OS media control keys
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler('play', () => {
        if (!isPlayingRef.current) togglePlay();
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        if (isPlayingRef.current) togglePlay();
      });
      navigator.mediaSession.setActionHandler('previoustrack', () => handlePrevTrack());
      navigator.mediaSession.setActionHandler('nexttrack', () => handleNextTrack());
    } catch {
      // Ignore unsupported media session actions
    }
  }, [togglePlay, handlePrevTrack, handleNextTrack]);

  const seekToTime = useCallback((targetTime: number) => {
    const clamped = Math.max(0, Math.min(Math.max(1, duration), targetTime));
    setCurrentTime(clamped);
    if (isEmbedSource(currentTrack?.sourceType)) {
      embedClockRef.current = clamped;
      sendYouTubeCommand('seekTo', [clamped, true]);
    } else if (audioRef.current) {
      audioRef.current.currentTime = clamped;
    }
  }, [duration, currentTrack?.sourceType, sendYouTubeCommand]);

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!progressBarRef.current) return;
    const rect = progressBarRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekToTime(ratio * Math.max(1, duration));
  };

  // Upload local audio files
  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const newTracks: Track[] = [];
    const validExtensions = ['.mp3', '.wav', '.ogg', '.flac', '.m4a', '.aac'];

    Array.from(files).forEach((file, index) => {
      const lower = file.name.toLowerCase();
      const isValid = validExtensions.some((ext) => lower.endsWith(ext)) || file.type.startsWith('audio/');
      if (!isValid) return;

      const objectUrl = URL.createObjectURL(file);
      const cleanName = file.name.replace(/\.[^/.]+$/, '');

      const newTrack: Track = {
        id: `upload-${Date.now()}-${index}`,
        title: cleanName,
        artist: 'Arquivo Local',
        duration: 0,
        bpm: 112,
        sourceType: 'local',
        url: objectUrl
      };

      // Extract ID3v1/v2 metadata + embedded APIC cover art automatically and pull synced lyrics
      void extractAudioFileMetadata(file).then((meta) => {
        const resolvedTitle = meta.title || cleanName;
        const resolvedArtist = meta.artist || 'Arquivo Local';
        setTracks((prev) =>
          prev.map((t) =>
            t.id === newTrack.id
              ? {
                  ...t,
                  title: resolvedTitle,
                  artist: resolvedArtist,
                  coverUrl: meta.coverUrl || t.coverUrl
                }
              : t
          )
        );
        if (currentTrackRef.current?.id === newTrack.id) {
          setLyricQueryTitle(resolvedTitle);
          setLyricQueryArtist(resolvedArtist);
          void fetchSyncedLyrics(resolvedTitle, resolvedArtist).then((res) => {
            if (res.synced.length > 0 && currentTrackRef.current?.id === newTrack.id) {
              setLyricLines(res.synced);
              setLyricSource(res.source);
              setLyricStatus(`Letra extraída automaticamente: ${res.trackName || resolvedTitle}`);
            }
          });
        }
      });

      const tempAudio = new Audio(objectUrl);
      tempAudio.addEventListener('loadedmetadata', () => {
        if (!isNaN(tempAudio.duration)) {
          setTracks((prev) =>
            prev.map((t) => (t.id === newTrack.id ? { ...t, duration: tempAudio.duration } : t))
          );
        }
      });

      newTracks.push(newTrack);
    });

    if (newTracks.length > 0) {
      setTracks((prev) => [...newTracks, ...prev]);
      setCurrentTrackIndex(0);
      setIsPlaying(true);
      setActiveTab('queue');
    }
  };

  // Unified multi-platform link loader with automatic oEmbed/iTunes metadata & lyrics extraction
  const handleAddStreamUrl = () => {
    setStreamError(null);
    const url = streamInput.trim();
    if (!url) return;

    const parsed = parseAnyMusicUrl(url);
    if (parsed.platform === 'invalid' || !parsed.embedUrl) {
      setStreamError(
        'Link não reconhecido. Aceitamos Spotify, YouTube, YouTube Music, Apple Music, SoundCloud, Deezer e TIDAL.'
      );
      return;
    }

    const existingIdx = tracks.findIndex((t) => isSameTrackUrl(t.embedUrl || t.url, parsed.embedUrl));
    if (existingIdx !== -1) {
      setCurrentTrackIndex(existingIdx);
      setIsPlaying(true);
      setStreamInput('');
      setStreamTitleInput('');
      setStreamArtistInput('');
      setStreamPreview(null);
      setActiveTab('queue');
      return;
    }

    const trackId = `${parsed.platform}-${parsed.id || Date.now()}`;
    const defaultTitle = `${parsed.label}${parsed.itemType ? ` · ${parsed.itemType.toUpperCase()}` : ''}`;
    const manualTitle = streamTitleInput.trim();
    const manualArtist = streamArtistInput.trim();
    const newTrack: Track = {
      id: trackId,
      title: manualTitle || defaultTitle,
      artist: manualArtist || `${parsed.label} Stream`,
      duration: 240,
      bpm: embedBpm,
      sourceType: parsed.platform,
      url: parsed.embedUrl,
      embedUrl: parsed.embedUrl,
      coverUrl: parsed.coverUrl,
      spotifyEmbedUrl: parsed.platform === 'spotify' ? parsed.embedUrl : undefined,
      soundcloudEmbedUrl: parsed.platform === 'soundcloud' ? parsed.embedUrl : undefined
    };

    setTracks((prev) => [newTrack, ...prev]);
    setCurrentTrackIndex(0);
    setIsPlaying(true);
    setStreamInput('');
    setStreamTitleInput('');
    setStreamArtistInput('');
    setStreamPreview(null);
    setActiveTab('queue');

    // Automatically resolve real track title/artist/artwork from oEmbed/iTunes & fetch synced lyrics once
    if (!manualTitle || !manualArtist) {
      setLyricStatus('Identificando faixa automaticamente...');
      void extractStreamMetadata(url, parsed.platform, parsed.id).then((meta) => {
        const finalTitle = manualTitle || meta.title || newTrack.title;
        const finalArtist = manualArtist || meta.artist || newTrack.artist;
        setTracks((prev) =>
          prev.map((t) =>
            t.id === trackId
              ? {
                  ...t,
                  title: finalTitle,
                  artist: finalArtist,
                  coverUrl: meta.coverUrl || t.coverUrl,
                  duration: meta.duration || t.duration
                }
              : t
          )
        );
        if (meta.duration && currentTrackRef.current?.id === trackId) {
          setDuration(meta.duration);
        }
        if (isPlaceholderTrackTitle(finalTitle, finalArtist)) {
          setLyricStatus('Não foi possível identificar o nome pelo link. Informe acima na aba Letras.');
          return;
        }
        setLyricQueryTitle(finalTitle);
        setLyricQueryArtist(finalArtist);
        void fetchSyncedLyrics(finalTitle, finalArtist, meta.duration || 240).then((res) => {
          if (res.synced.length > 0 && currentTrackRef.current?.id === trackId) {
            const statusMsg = `Letra sincronizada · ${res.trackName || finalTitle}`;
            setLyricLines(res.synced);
            setLyricSource(res.source);
            setLyricStatus(statusMsg);
            trackLyricsCacheRef.current.set(trackId, {
              lines: res.synced,
              source: res.source,
              status: statusMsg,
              queryTitle: res.trackName || finalTitle,
              queryArtist: res.artistName || finalArtist
            });
            if (res.duration && res.duration > 20) setDuration(res.duration);
          } else if (currentTrackRef.current?.id === trackId) {
            setLyricStatus('Nenhuma letra automática encontrada para esta faixa.');
          }
        });
      });
    }
  };

  const handleSelectPlatformPreset = (preset: (typeof SPOTIFY_COSMIC_PRESETS)[number]) => {
    const existingIdx = tracks.findIndex((t) => (t.embedUrl || t.url) === preset.embedUrl);
    if (existingIdx !== -1) {
      setCurrentTrackIndex(existingIdx);
    } else {
      const newTrack: Track = {
        id: preset.id,
        title: preset.title,
        artist: preset.artist,
        duration: 240,
        bpm: preset.bpm,
        sourceType: preset.platform,
        url: preset.embedUrl,
        embedUrl: preset.embedUrl,
        spotifyEmbedUrl: preset.platform === 'spotify' ? preset.embedUrl : undefined
      };
      setTracks((prev) => [newTrack, ...prev]);
      setCurrentTrackIndex(0);
    }
    setEmbedBpm(preset.bpm);
    setIsPlaying(true);
    setActiveTab('queue');
  };

  const removeTrack = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setTracks((prev) => {
      const idxToRemove = prev.findIndex((t) => t.id === id);
      if (idxToRemove === -1 || prev.length <= 1) return prev;
      const filtered = prev.filter((t) => t.id !== id);
      if (idxToRemove <= currentTrackIndex) {
        setCurrentTrackIndex(Math.max(0, currentTrackIndex - 1));
      }
      return filtered;
    });
  };

  // Equalizer handlers
  const handleBassChange = (val: number) => {
    setBass(val);
    setActivePreset('custom');
    dspRef.current?.setBass(val);
  };
  const handleMidChange = (val: number) => {
    setMid(val);
    setActivePreset('custom');
    dspRef.current?.setMid(val);
  };
  const handleTrebleChange = (val: number) => {
    setTreble(val);
    setActivePreset('custom');
    dspRef.current?.setTreble(val);
  };
  const handleAmplifierChange = (val: number) => {
    setAmplifier(val);
    setActivePreset('custom');
    dspRef.current?.setAmplifier(val);
  };
  const applyEqPreset = (presetKey: string) => {
    setActivePreset(presetKey);
    const settings = dspRef.current?.applyPreset(presetKey);
    if (settings) {
      setBass(settings.bass);
      setMid(settings.mid);
      setTreble(settings.treble);
      setAmplifier(settings.amplifier);
    }
  };

  // External audio capture for true FFT beat sync on any platform
  const handleCaptureTab = async () => {
    setCaptureMessage(null);
    const ok = await dspRef.current?.captureTabAudio();
    if (ok) {
      setCaptureMode('tab');
      setCaptureMessage('Capturando áudio real da aba — o universo agora reage às frequências exatas.');
    } else {
      setCaptureMessage('Captura cancelada ou sem áudio compartilhado. O pulso BPM automático continua ativo.');
    }
  };

  const handleCaptureMic = async () => {
    setCaptureMessage(null);
    const ok = await dspRef.current?.captureMicAudio();
    if (ok) {
      setCaptureMode('mic');
      setCaptureMessage('Microfone ativo — batidas externas sincronizam luzes e explosões.');
    } else {
      setCaptureMessage('Permissão de microfone negada ou indisponível.');
    }
  };

  const handleStopCapture = () => {
    dspRef.current?.stopExternalCapture();
    setCaptureMode('none');
    setCaptureMessage('Captura externa encerrada.');
  };

  // Lyrics search, live extraction & manual apply
  const handleSearchLyrics = async () => {
    const title = (lyricQueryTitle || currentTrack?.title || '').trim();
    const artist = (lyricQueryArtist || currentTrack?.artist || '').trim();
    if (!title) return;

    setLyricSearching(true);
    setLyricStatus('Extraindo letra (LRCLIB / lyrics.ovh)...');
    const res = await fetchSyncedLyrics(title, artist, currentTrack?.duration || 210);
    setLyricSearching(false);

    if (res.synced.length > 0) {
      const statusMsg = `Encontrada (${res.source === 'lrclib' ? 'LRCLIB' : 'lyrics.ovh'}) · ${res.trackName || title} (${res.synced.length} versos)`;
      setLyricLines(res.synced);
      setLyricSource(res.source);
      setLyricOffsetSec(0);
      setLyricStatus(statusMsg);
      if (currentTrackRef.current) {
        trackLyricsCacheRef.current.set(currentTrackRef.current.id, {
          lines: res.synced,
          source: res.source,
          status: statusMsg,
          queryTitle: res.trackName || title,
          queryArtist: res.artistName || artist
        });
      }
      if (res.duration && res.duration > 20) setDuration(res.duration);
    } else {
      setLyricStatus('Nenhuma letra encontrada. Tente simplificar o título, colar LRC ou ouvir ao vivo.');
    }
  };

  const applyIdentifiedMatch = useCallback((match: NonNullable<Awaited<ReturnType<typeof identifyTrackByLyricsSnippet>>>, autoSyncClock: boolean) => {
    const active = currentTrackRef.current;
    if (active) {
      setTracks((prev) =>
        prev.map((t) =>
          t.id === active.id
            ? {
                ...t,
                title: match.title,
                artist: match.artist,
                coverUrl: match.coverUrl || t.coverUrl,
                duration: match.duration || t.duration
              }
            : t
        )
      );
    }
    setLyricQueryTitle(match.title);
    setLyricQueryArtist(match.artist);
    setLyricLines(match.lyrics.synced);
    setLyricSource(match.lyrics.source);
    setLyricOffsetSec(0);
    setIdentifiedBadge({ title: match.title, artist: match.artist, confidence: match.confidence });

    if (autoSyncClock && typeof match.matchedTimeSec === 'number') {
      embedClockRef.current = match.matchedTimeSec;
      setCurrentTime(match.matchedTimeSec);
      setLyricStatus(
        `Música identificada (${Math.round(match.confidence * 100)}%): ${match.title} — ${match.artist} · sincronizada em ${formatTime(match.matchedTimeSec)}`
      );
    } else {
      setLyricStatus(
        `Música identificada (${Math.round(match.confidence * 100)}%): ${match.title} — ${match.artist} (${match.lyrics.synced.length} versos)`
      );
    }
  }, []);

  const handleIdentifyBySnippet = async () => {
    const snippet = snippetInput.trim();
    if (!snippet) return;
    setLyricSearching(true);
    setLyricStatus('Identificando música e legenda pelo trecho...');
    const match = await identifyTrackByLyricsSnippet(snippet);
    setLyricSearching(false);
    if (match) {
      applyIdentifiedMatch(match, true);
      setSnippetInput('');
    } else {
      setLyricStatus('Não foi possível identificar por esse trecho. Tente digitar mais 3–5 palavras exatas.');
    }
  };

  const handleToggleLiveLyrics = () => {
    const extractor = liveExtractorRef.current;
    if (!extractor) return;

    if (liveExtractActive) {
      extractor.stop();
      setLiveExtractActive(false);
      setLyricStatus('Escuta ao vivo encerrada.');
      return;
    }

    liveLinesRef.current = [];
    liveSnippetBufferRef.current = '';
    identifiedLockedRef.current = false;
    lastIdentifyAttemptRef.current = 0;
    setIdentifiedBadge(null);
    setLyricLines([]);
    setLyricSource('live');
    setLyricOffsetSec(0);

    const ok = extractor.start(liveExtractLang, {
      onTranscript: (line, isFinal) => {
        const trackTime = isEmbedSource(currentTrackRef.current?.sourceType)
          ? embedClockRef.current
          : audioRef.current?.currentTime || 0;

        // Before song lock, stream raw heard words live
        if (!identifiedLockedRef.current) {
          if (isFinal) {
            const next = [...liveLinesRef.current.slice(-24), { time: Math.max(0, trackTime), text: line }];
            liveLinesRef.current = next;
            setLyricLines(next);
          } else {
            const next = [...liveLinesRef.current.slice(-23), { time: Math.max(0, trackTime), text: line }];
            setLyricLines(next);
          }
        }

        // Accumulate heard final phrases and auto-identify the song + lock onto official LRC!
        if (isFinal && liveAutoIdentifyRef.current && !identifiedLockedRef.current) {
          const combined = `${liveSnippetBufferRef.current} ${line}`.trim().split(/\s+/).slice(-18).join(' ');
          liveSnippetBufferRef.current = combined;
          const now = Date.now();
          if (
            combined.split(/\s+/).length >= 4 &&
            !identifyInFlightRef.current &&
            now - lastIdentifyAttemptRef.current > 4200
          ) {
            lastIdentifyAttemptRef.current = now;
            identifyInFlightRef.current = true;
            setLyricStatus(`Identificando música pelo áudio: "${combined.slice(-48)}"...`);
            void identifyTrackByLyricsSnippet(combined).then((match) => {
              identifyInFlightRef.current = false;
              if (match && match.confidence >= 0.56) {
                identifiedLockedRef.current = true;
                applyIdentifiedMatch(match, true);
              }
            });
          }
        }
      },
      onStatusChange: (active, message) => {
        setLiveExtractActive(active);
        if (message) setLyricStatus(message);
      }
    });
    if (!ok) setLiveExtractActive(false);
  };

  const handleApplyManualLrc = () => {
    const raw = manualLrcText.trim();
    if (!raw) return;
    const parsed = parseLRC(raw);
    if (parsed.length > 0) {
      setLyricLines(parsed);
      setLyricSource('manual');
      setLyricOffsetSec(0);
      setLyricStatus(`Letra LRC aplicada (${parsed.length} versos sincronizados).`);
    } else {
      const timed = buildTimedLyricsFromPlain(raw, duration || 210);
      setLyricLines(timed);
      setLyricSource('manual');
      setLyricOffsetSec(0);
      setLyricStatus(`Letra em texto simples distribuída em ${timed.length} versos.`);
    }
  };

  const isModalVisible = isOpen && !isMinimized;
  const isDockVisible = isMinimized || (!isOpen && isPlaying);
  const currentMeta = PLATFORM_META[currentTrack?.sourceType || 'preset'];
  const filteredPresets =
    platformFilter === 'all'
      ? SPOTIFY_COSMIC_PRESETS
      : SPOTIFY_COSMIC_PRESETS.filter((p) => p.platform === platformFilter);

  const activeEmbedUrl = currentTrack?.embedUrl || currentTrack?.spotifyEmbedUrl || currentTrack?.soundcloudEmbedUrl || currentTrack?.url;
  const embedIsPlaying = isEmbedSource(currentTrack?.sourceType);
  const embedHeight =
    currentTrack?.sourceType === 'soundcloud'
      ? '166px'
      : currentTrack?.sourceType === 'deezer'
      ? '210px'
      : currentTrack?.sourceType === 'apple'
      ? '260px'
      : '240px';

  return (
    <>
      {/* SINGLE PERSISTENT MULTI-PLATFORM IFRAME HOST (never remounts when switching tabs or minimizing) */}
      {embedIsPlaying && activeEmbedUrl && (
        <div
          id="persistent-stream-player-host"
          ref={embedHostRef}
          className="rounded-b-xl overflow-hidden bg-black"
          style={{
            position: 'fixed',
            bottom: '8px',
            right: '8px',
            width: '240px',
            height: '135px',
            opacity: 0.001,
            pointerEvents: 'none',
            zIndex: -50
          }}
        >
          <iframe
            ref={iframeRef}
            key={currentTrack?.id}
            src={activeEmbedUrl}
            title={`Player ${currentMeta.label}`}
            className="w-full h-full border-0"
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
            onLoad={() => {
              if (currentTrack?.sourceType === 'youtube' || currentTrack?.sourceType === 'ytmusic') {
                try {
                  iframeRef.current?.contentWindow?.postMessage(
                    JSON.stringify({ event: 'listening', id: currentTrack.id }),
                    'https://www.youtube.com'
                  );
                } catch {
                  // Ignore cross-origin handshake errors
                }
              }
            }}
          />
        </div>
      )}

      {/* MINIMAL FLOATING MINI-PLAYER DOCK (solid dark surface, no backdrop-blur over WebGL) */}
      {isDockVisible && (
        <div className="fixed bottom-4 right-4 z-50 flex items-center gap-3 bg-[#090e18]/94 border border-white/10 rounded-xl px-3 py-2 shadow-[0_12px_36px_rgba(0,0,0,0.65)] text-slate-100">
          <div
            className="relative w-9 h-9 rounded-lg overflow-hidden border border-white/10 shrink-0 flex items-center justify-center"
            style={{ background: getPlatformGradient(currentTrack?.sourceType) }}
          >
            {currentTrack?.coverUrl ? (
              <img src={currentTrack.coverUrl} alt="" className="w-full h-full object-cover" />
            ) : (
              <Music size={15} className="text-white/80" />
            )}
          </div>

          <div className="max-w-[165px] truncate">
            <div className="text-xs font-medium text-white truncate">{currentTrack?.title || 'Sem faixa'}</div>
            <div className="text-[11px] text-slate-400 truncate flex items-center gap-1.5">
              <span>{currentMeta.label}</span>
              {syncEnabled && (
                <span className="tabular-nums text-slate-500">
                  · {audioSourceBadge === 'tab' ? 'Aba' : audioSourceBadge === 'mic' ? 'Mic' : `${embedBpm} BPM`}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 ml-1">
            <button
              onClick={togglePlay}
              className="w-8 h-8 rounded-full bg-white hover:bg-slate-200 text-[#090e18] flex items-center justify-center transition-colors cursor-pointer"
              title={isPlaying ? 'Pausar' : 'Tocar'}
              aria-label={isPlaying ? 'Pausar música' : 'Tocar música'}
            >
              {isPlaying ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" className="ml-0.5" />}
            </button>
            <button
              onClick={() => handleNextTrack()}
              className="p-1.5 text-slate-400 hover:text-white transition-colors cursor-pointer"
              title="Próxima faixa"
              aria-label="Próxima faixa"
            >
              <SkipForward size={14} />
            </button>
            <button
              onClick={() => {
                setIsMinimized(false);
                if (!isOpen) onClose();
              }}
              className="p-1.5 text-slate-400 hover:text-white transition-colors cursor-pointer"
              title="Expandir player"
              aria-label="Expandir player de música"
            >
              <Maximize2 size={14} />
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-200 transition-colors cursor-pointer"
              title="Fechar mini-player"
              aria-label="Fechar mini-player"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* MAIN MUSIC PLAYER MODAL */}
      {isModalVisible && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
          style={{ backgroundColor: 'rgba(3, 6, 12, 0.78)' }}
        >
          <div className="relative w-full max-w-4xl max-h-[90vh] flex flex-col bg-[#0b101a] border border-white/10 rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden text-slate-100">
            {/* HEADER */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/8">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border border-white/10"
                  style={{ background: getPlatformGradient(currentTrack?.sourceType) }}
                >
                  {currentTrack?.coverUrl ? (
                    <img src={currentTrack.coverUrl} alt="" className="w-full h-full object-cover rounded-lg" />
                  ) : (
                    <Music size={15} className="text-white/85" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-white truncate">
                    {currentTrack?.title || 'Música'}
                  </div>
                  <p className="text-[11px] text-slate-400 truncate">
                    {currentTrack?.artist || 'Biblioteca'} · {currentMeta.label}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {onToggleLyrics && (
                  <button
                    onClick={onToggleLyrics}
                    aria-pressed={lyricsVisible}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap border ${
                      lyricsVisible
                        ? 'bg-white/12 border-white/20 text-white'
                        : 'bg-transparent border-white/8 text-slate-400 hover:text-white hover:bg-white/5'
                    }`}
                    title="Mostrar ou ocultar legendas na tela [C]"
                  >
                    <Subtitles size={13} />
                    <span className="hidden sm:inline">Legendas</span>
                  </button>
                )}
                <button
                  onClick={() => triggerCosmicMusicExplosion()}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-white/8 text-slate-300 hover:text-white hover:bg-white/6 transition-colors cursor-pointer whitespace-nowrap"
                  title="Disparar pulso visual no universo"
                >
                  <Flame size={13} />
                  <span className="hidden sm:inline">Pulso</span>
                </button>
                <button
                  onClick={() => setIsMinimized(true)}
                  className="p-2 text-slate-400 hover:text-white hover:bg-white/6 rounded-lg transition-colors cursor-pointer"
                  title="Minimizar (áudio e sincronização continuam)"
                  aria-label="Minimizar player"
                >
                  <Minimize2 size={15} />
                </button>
                <button
                  onClick={onClose}
                  className="p-2 text-slate-400 hover:text-white hover:bg-white/6 rounded-lg transition-colors cursor-pointer"
                  title="Fechar janela"
                  aria-label="Fechar player"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {/* TABS (calm single accent underline) */}
            <div className="flex border-b border-white/8 px-4 overflow-x-auto no-scrollbar">
              {[
                { id: 'queue', label: `Fila (${tracks.length})`, icon: ListMusic },
                { id: 'streaming', label: 'Links', icon: Globe },
                { id: 'lyrics', label: 'Letras', icon: Subtitles },
                { id: 'sync', label: 'Áudio e Sync', icon: Sliders },
                { id: 'upload', label: 'Arquivos', icon: UploadCloud }
              ].map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setActiveTab(t.id as typeof activeTab)}
                    className={`flex items-center gap-1.5 py-2.5 px-3.5 text-xs font-medium transition-colors border-b whitespace-nowrap cursor-pointer ${
                      active
                        ? 'border-white text-white'
                        : 'border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Icon size={13} />
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* BODY */}
            <div className="flex-1 overflow-y-auto p-5 min-h-[340px]">
              {/* TAB 1: QUEUE */}
              {activeTab === 'queue' && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                  <div className="md:col-span-5 flex flex-col gap-3">
                    {embedIsPlaying && activeEmbedUrl ? (
                      <div className="rounded-xl overflow-hidden border border-white/10 bg-black">
                        <div className="flex items-center justify-between px-3 py-1.5 bg-[#101622] border-b border-white/8 text-[11px]">
                          <span className="font-medium text-slate-200 flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: currentMeta.color }} />
                            {currentMeta.label}
                          </span>
                          <div className="flex items-center gap-2 text-slate-400 tabular-nums">
                            <span>{embedBpm} BPM</span>
                            {currentTrack?.embedUrl && (
                              <a
                                href={currentTrack.embedUrl.replace('/embed/', '/')}
                                target="_blank"
                                rel="noreferrer"
                                className="text-slate-400 hover:text-white transition-colors"
                                title="Abrir na plataforma original"
                                aria-label="Abrir na plataforma original"
                              >
                                <ExternalLink size={12} />
                              </a>
                            )}
                          </div>
                        </div>
                        {/* Dock slot where the single persistent iframe sits */}
                        <div ref={embedSlotRef} className="w-full bg-black" style={{ height: embedHeight }} />
                      </div>
                    ) : (
                      <div
                        className="flex flex-col items-center justify-center p-7 rounded-xl border border-white/10 text-center"
                        style={{ background: getPlatformGradient(currentTrack?.sourceType) }}
                      >
                        <div className="w-28 h-28 rounded-xl border border-white/15 bg-black/25 flex items-center justify-center mb-3.5 overflow-hidden">
                          {currentTrack?.coverUrl ? (
                            <img src={currentTrack.coverUrl} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <Radio size={36} className="text-white/75" />
                          )}
                        </div>
                        <h3 className="text-sm font-medium text-white truncate max-w-full">
                          {currentTrack?.title || 'Sem faixa'}
                        </h3>
                        <p className="text-xs text-white/65 truncate max-w-full mt-0.5">
                          {currentTrack?.artist || '—'}
                        </p>
                      </div>
                    )}

                    {/* Subtle sync summary strip */}
                    <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.03] border border-white/8 text-[11px] gap-2">
                      <span className="text-slate-400 truncate">
                        {syncEnabled
                          ? audioSourceBadge === 'tab'
                            ? 'Sincronizado pelo áudio da aba'
                            : audioSourceBadge === 'mic'
                            ? 'Sincronizado pelo microfone'
                            : audioSourceBadge === 'element'
                            ? 'Sincronizado por FFT real'
                            : `Pulso em ${embedBpm} BPM`
                          : 'Sincronização pausada'}
                      </span>
                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          onClick={() => setActiveTab('lyrics')}
                          className="text-slate-200 hover:text-white font-medium cursor-pointer"
                        >
                          Letras
                        </button>
                        <button
                          onClick={() => setActiveTab('sync')}
                          className="text-slate-400 hover:text-white cursor-pointer"
                        >
                          Ajustar
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Playlist */}
                  <div className="md:col-span-7 flex flex-col">
                    <div className="flex items-center justify-between mb-2.5 text-xs text-slate-400">
                      <span>Fila de reprodução ({tracks.length})</span>
                      <button
                        onClick={() => setActiveTab('streaming')}
                        className="text-slate-200 hover:text-white flex items-center gap-1 text-[11px] font-medium cursor-pointer"
                      >
                        <Plus size={12} /> Adicionar link
                      </button>
                    </div>

                    <div className="space-y-1 max-h-[300px] overflow-y-auto pr-1 no-scrollbar">
                      {tracks.map((track, idx) => {
                        const isSelected = idx === currentTrackIndex;
                        const meta = PLATFORM_META[track.sourceType];
                        return (
                          <div
                            key={track.id}
                            onClick={() => {
                              setCurrentTrackIndex(idx);
                              setIsPlaying(true);
                            }}
                            className={`flex items-center justify-between px-2.5 py-2 rounded-xl transition-colors cursor-pointer border ${
                              isSelected
                                ? 'bg-white/[0.08] border-white/15 text-white'
                                : 'bg-transparent border-transparent hover:bg-white/[0.04] text-slate-300'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="text-[11px] text-slate-500 w-4 text-right tabular-nums shrink-0">
                                {idx + 1}
                              </span>
                              <div
                                className="w-9 h-9 rounded-lg overflow-hidden shrink-0 border border-white/10 flex items-center justify-center"
                                style={{ background: getPlatformGradient(track.sourceType) }}
                              >
                                {track.coverUrl ? (
                                  <img src={track.coverUrl} alt="" className="w-full h-full object-cover" />
                                ) : (
                                  <Music size={14} className="text-white/75" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className={`text-xs font-medium truncate ${isSelected ? 'text-white' : 'text-slate-200'}`}>
                                  {track.title}
                                </div>
                                <div className="text-[11px] text-slate-400 truncate">{track.artist}</div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2.5 shrink-0 text-[11px]">
                              <span className="text-slate-500 tabular-nums">
                                {isEmbedSource(track.sourceType) ? meta.label : formatTime(track.duration)}
                              </span>
                              {tracks.length > 1 && (
                                <button
                                  onClick={(e) => removeTrack(e, track.id)}
                                  className="p-1 text-slate-500 hover:text-slate-200 transition-colors cursor-pointer"
                                  title="Remover da fila"
                                  aria-label={`Remover ${track.title}`}
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: STREAMING LINKS */}
              {activeTab === 'streaming' && (
                <div className="space-y-6">
                  <div className="space-y-3">
                    <label className="text-xs font-medium text-slate-200 block">
                      Cole um link do Spotify, YouTube, YouTube Music, Apple Music, SoundCloud, Deezer ou TIDAL
                    </label>
                    <input
                      type="text"
                      value={streamInput}
                      onChange={(e) => {
                        setStreamInput(e.target.value);
                        setStreamError(null);
                      }}
                      onKeyDown={(e) => e.key === 'Enter' && handleAddStreamUrl()}
                      placeholder="https://open.spotify.com/... · youtu.be/... · music.apple.com/..."
                      className="w-full bg-white/[0.04] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-white/30"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="text"
                        value={streamTitleInput}
                        onChange={(e) => setStreamTitleInput(e.target.value)}
                        placeholder="Nome da música (opcional)"
                        className="sm:col-span-5 bg-white/[0.04] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-white/30"
                      />
                      <input
                        type="text"
                        value={streamArtistInput}
                        onChange={(e) => setStreamArtistInput(e.target.value)}
                        placeholder="Artista (opcional)"
                        className="sm:col-span-4 bg-white/[0.04] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-white/30"
                      />
                      <button
                        onClick={handleAddStreamUrl}
                        className="sm:col-span-3 flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-slate-200 text-[#090e18] text-xs font-medium transition-colors cursor-pointer"
                      >
                        <Plus size={14} /> Carregar
                      </button>
                    </div>
                    {streamPreview && (
                      <div className="flex items-center gap-3 p-2.5 rounded-xl border border-white/10 bg-white/[0.03]">
                        {streamPreview.loading ? (
                          <span className="text-[11px] text-slate-400">Identificando faixa pelo link...</span>
                        ) : (
                          <>
                            {streamPreview.meta?.coverUrl && (
                              <img
                                src={streamPreview.meta.coverUrl}
                                alt=""
                                className="w-10 h-10 rounded-lg object-cover border border-white/10 shrink-0"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="text-[10px] text-slate-400">
                                Detectado · {streamPreview.platform}
                              </div>
                              <div className="text-xs font-medium text-white truncate">
                                {streamPreview.meta?.title || 'Título detectado'}
                              </div>
                              <div className="text-[11px] text-slate-400 truncate">
                                {streamPreview.meta?.artist || 'Artista'}
                                {streamPreview.meta?.duration ? ` · ${formatTime(streamPreview.meta.duration)}` : ''}
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                    {streamError && (
                      <p className="text-xs text-rose-300 bg-rose-500/10 px-3 py-2 rounded-xl border border-rose-500/25">
                        {streamError}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-x-4 gap-y-1 pt-0.5 text-[11px] text-slate-500">
                      {(['spotify', 'ytmusic', 'youtube', 'apple', 'soundcloud', 'deezer', 'tidal'] as TrackSourceType[]).map((p) => (
                        <span key={p} className="inline-flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: PLATFORM_META[p].color }} />
                          {PLATFORM_META[p].label}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Curated multi-platform presets */}
                  <div className="space-y-3 border-t border-white/8 pt-5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-medium text-slate-200">Sugestões espaciais</span>
                      <div className="flex gap-1 text-[11px]">
                        {[
                          { id: 'all', label: 'Todas' },
                          { id: 'spotify', label: 'Spotify' },
                          { id: 'apple', label: 'Apple Music' },
                          { id: 'ytmusic', label: 'YouTube Music' }
                        ].map((f) => (
                          <button
                            key={f.id}
                            onClick={() => setPlatformFilter(f.id as typeof platformFilter)}
                            className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                              platformFilter === f.id
                                ? 'bg-white/12 text-white font-medium'
                                : 'text-slate-400 hover:text-white hover:bg-white/5'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      {filteredPresets.map((preset) => {
                        const meta = PLATFORM_META[preset.platform];
                        return (
                          <button
                            key={preset.id}
                            onClick={() => handleSelectPlatformPreset(preset)}
                            className="text-left p-3.5 rounded-xl border border-white/10 hover:border-white/25 transition-colors cursor-pointer flex flex-col justify-between min-h-[96px]"
                            style={{ background: getPlatformGradient(preset.platform) }}
                          >
                            <div className="flex items-center justify-between text-[11px] text-white/75">
                              <span>{meta.label}</span>
                              <span className="tabular-nums text-white/55">{preset.bpm} BPM</span>
                            </div>
                            <div className="mt-3">
                              <div className="text-xs font-medium text-white truncate">{preset.title}</div>
                              <div className="text-[11px] text-white/65 truncate">{preset.artist}</div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: SYNCHRONIZED LYRICS */}
              {activeTab === 'lyrics' && (
                <div className="space-y-5">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <h3 className="text-xs font-medium text-white">Letras sincronizadas</h3>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Busca automática ao carregar uma faixa. Clique em qualquer verso abaixo para pular para ele.
                        </p>
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {lyricSource === 'lrclib'
                          ? 'LRCLIB'
                          : lyricSource === 'lyricsovh'
                          ? 'lyrics.ovh'
                          : lyricSource === 'live'
                          ? 'Microfone'
                          : lyricSource === 'preset'
                          ? 'Trilha padrão'
                          : lyricSource === 'manual'
                          ? 'Manual'
                          : 'Sem letra'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="text"
                        value={lyricQueryTitle}
                        onChange={(e) => setLyricQueryTitle(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && void handleSearchLyrics()}
                        placeholder="Nome da música"
                        className="sm:col-span-5 bg-white/[0.04] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-white/30"
                      />
                      <input
                        type="text"
                        value={lyricQueryArtist}
                        onChange={(e) => setLyricQueryArtist(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && void handleSearchLyrics()}
                        placeholder="Artista (opcional)"
                        className="sm:col-span-4 bg-white/[0.04] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-white/30"
                      />
                      <button
                        onClick={() => void handleSearchLyrics()}
                        disabled={lyricSearching}
                        className="sm:col-span-3 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-200 disabled:opacity-50 text-[#090e18] text-xs font-medium transition-colors cursor-pointer"
                      >
                        <Search size={13} />
                        {lyricSearching ? 'Buscando...' : 'Buscar letra'}
                      </button>
                    </div>

                    {/* Identify by typed lyric snippet */}
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={snippetInput}
                        onChange={(e) => setSnippetInput(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && void handleIdentifyBySnippet()}
                        placeholder="Ou digite um trecho da música para identificar automaticamente..."
                        className="flex-1 bg-white/[0.04] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-white/30"
                      />
                      <button
                        onClick={() => void handleIdentifyBySnippet()}
                        disabled={lyricSearching || !snippetInput.trim()}
                        className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/16 border border-white/12 disabled:opacity-45 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Sparkles size={13} />
                        Identificar
                      </button>
                    </div>

                    {/* Live mic listen & auto-identify */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        onClick={handleToggleLiveLyrics}
                        disabled={!isLiveLyricsExtractionSupported()}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer disabled:opacity-40 ${
                          liveExtractActive
                            ? 'bg-rose-500/20 border-rose-400/50 text-rose-100'
                            : 'bg-white/6 border-white/10 text-slate-200 hover:bg-white/12'
                        }`}
                        title="Ouve pelo microfone, identifica a música e carrega a letra oficial automaticamente"
                      >
                        <Mic size={13} />
                        {liveExtractActive ? 'Parar escuta' : 'Ouvir e identificar'}
                      </button>
                      <button
                        onClick={() => setLiveAutoIdentify((v) => !v)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] border transition-colors cursor-pointer ${
                          liveAutoIdentify
                            ? 'border-white/20 bg-white/10 text-white'
                            : 'border-white/8 bg-transparent text-slate-400'
                        }`}
                      >
                        Auto-identificar: {liveAutoIdentify ? 'Ligado' : 'Desligado'}
                      </button>
                      <select
                        value={liveExtractLang}
                        onChange={(e) => setLiveExtractLang(e.target.value as 'pt-BR' | 'en-US' | 'es-ES')}
                        className="bg-[#0e1522] border border-white/10 rounded-lg px-2 py-1.5 text-[11px] text-slate-200 focus:outline-none cursor-pointer"
                        aria-label="Idioma da escuta ao vivo"
                      >
                        <option value="pt-BR">Português (BR)</option>
                        <option value="en-US">English (US)</option>
                        <option value="es-ES">Español</option>
                      </select>
                      {identifiedBadge && (
                        <span className="text-[11px] text-emerald-300 font-medium">
                          ✓ {identifiedBadge.title} — {identifiedBadge.artist}
                        </span>
                      )}
                    </div>

                    {lyricStatus && (
                      <p className="text-[11px] text-slate-400">{lyricStatus}</p>
                    )}

                    {/* Fine timing offset nudges */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/8 text-[11px]">
                      <span className="text-slate-400 mr-1">Sincronia:</span>
                      {[-2, -0.5, 0.5, 2].map((delta) => (
                        <button
                          key={delta}
                          onClick={() => setLyricOffsetSec((v) => Number((v + delta).toFixed(1)))}
                          className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/12 text-slate-200 tabular-nums transition-colors cursor-pointer"
                        >
                          {delta > 0 ? `+${delta}s` : `${delta}s`}
                        </button>
                      ))}
                      <span className="tabular-nums text-white font-medium min-w-[48px] text-center">
                        {lyricOffsetSec >= 0 ? `+${lyricOffsetSec.toFixed(1)}s` : `${lyricOffsetSec.toFixed(1)}s`}
                      </span>
                      <button
                        onClick={() => {
                          embedClockRef.current = 0;
                          sendYouTubeCommand('seekTo', [0, true]);
                          setCurrentTime(0);
                          setLyricOffsetSec(0);
                        }}
                        className="ml-auto flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
                      >
                        <RotateCcw size={12} /> Zerar tempo
                      </button>
                    </div>
                  </div>

                  {/* Preview (clickable + auto-scroll) + Manual LRC */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-5 border-t border-white/8 pt-4">
                    <div className="md:col-span-7 flex flex-col">
                      <div className="text-xs font-medium text-slate-200 mb-2">
                        Letra sincronizada ({lyricLines.length} versos)
                      </div>
                      <div className="max-h-[210px] overflow-y-auto space-y-0.5 pr-1 no-scrollbar">
                        {lyricLines.length === 0 ? (
                          <p className="text-xs text-slate-500 py-4">Nenhuma letra carregada para esta faixa.</p>
                        ) : (
                          lyricLines.map((line, idx) => {
                            const isActive = idx === activeLyricIndex;
                            return (
                              <button
                                key={`${line.time}-${idx}`}
                                ref={isActive ? activeLyricRowRef : null}
                                onClick={() => seekToTime(line.time)}
                                className={`w-full text-left flex items-baseline gap-3 px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                                  isActive
                                    ? 'bg-white/10 text-white font-medium'
                                    : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
                                }`}
                                title="Pular para este trecho"
                              >
                                <span className={`font-mono text-[10.5px] tabular-nums shrink-0 ${isActive ? 'text-white/90' : 'text-slate-500'}`}>
                                  {formatTime(line.time)}
                                </span>
                                <span className="leading-snug">{line.text}</span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>

                    <div className="md:col-span-5 flex flex-col gap-2">
                      <label className="text-xs font-medium text-slate-200">Colar letra LRC ou texto</label>
                      <textarea
                        value={manualLrcText}
                        onChange={(e) => setManualLrcText(e.target.value)}
                        rows={7}
                        placeholder={'[00:00.00]Primeiro verso...\n[00:08.50]Segundo verso...'}
                        className="flex-1 bg-white/[0.04] border border-white/10 rounded-xl p-3 text-xs text-white placeholder-slate-500 font-mono focus:outline-none focus:border-white/30 resize-none"
                      />
                      <button
                        onClick={handleApplyManualLrc}
                        className="self-end px-3.5 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 text-white text-xs font-medium transition-colors cursor-pointer"
                      >
                        Aplicar letra
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: EQUALIZER & UNIVERSE SYNC */}
              {activeTab === 'sync' && (
                <div className="space-y-5">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div>
                        <h3 className="text-xs font-medium text-white">Reatividade do universo</h3>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Sol, coroa, estrelas e luzes respondem ao ritmo e às frequências da música.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setSyncEnabled((v) => !v)}
                          aria-pressed={syncEnabled}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                            syncEnabled
                              ? 'bg-white text-[#090e18] border-white'
                              : 'bg-white/5 border-white/12 text-slate-300'
                          }`}
                        >
                          {syncEnabled ? 'Ativo' : 'Pausado'}
                        </button>
                        <button
                          onClick={() => triggerCosmicMusicExplosion()}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/6 hover:bg-white/12 border border-white/10 text-slate-200 cursor-pointer"
                        >
                          Testar pulso
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-300">Intensidade</span>
                          <span className="tabular-nums text-white font-medium">{syncIntensity.toFixed(1)}x</span>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max="2"
                          step="0.1"
                          value={syncIntensity}
                          onChange={(e) => setSyncIntensity(parseFloat(e.target.value))}
                          className="w-full cursor-pointer"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-300">Andamento para embeds</span>
                          <span className="tabular-nums text-white font-medium">{embedBpm} BPM</span>
                        </div>
                        <input
                          type="range"
                          min="60"
                          max="170"
                          step="1"
                          value={embedBpm}
                          onChange={(e) => setEmbedBpm(parseInt(e.target.value, 10))}
                          className="w-full cursor-pointer"
                        />
                      </div>
                    </div>

                    {/* External FFT capture */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        onClick={() => void handleCaptureTab()}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                          captureMode === 'tab'
                            ? 'bg-white/14 border-white/30 text-white'
                            : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                        }`}
                      >
                        <MonitorSpeaker size={13} /> Capturar áudio da aba
                      </button>
                      <button
                        onClick={() => void handleCaptureMic()}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                          captureMode === 'mic'
                            ? 'bg-white/14 border-white/30 text-white'
                            : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                        }`}
                      >
                        <Mic size={13} /> Ouvir microfone
                      </button>
                      {captureMode !== 'none' && (
                        <button
                          onClick={handleStopCapture}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-rose-500/15 border border-rose-500/30 text-rose-200 cursor-pointer"
                        >
                          <Square size={10} fill="currentColor" /> Parar
                        </button>
                      )}
                    </div>
                    {captureMessage && <p className="text-[11px] text-slate-400">{captureMessage}</p>}
                  </div>

                  {/* Spectrum Analyzer */}
                  <div className="border-t border-white/8 pt-4">
                    <div className="flex items-center justify-between text-[11px] text-slate-400 mb-2">
                      <span className="flex items-center gap-1.5 text-slate-200 font-medium">
                        <Activity size={13} /> Espectro em tempo real
                      </span>
                      <span className="tabular-nums">
                        {audioSourceBadge === 'tab'
                          ? 'FFT Aba'
                          : audioSourceBadge === 'mic'
                          ? 'FFT Microfone'
                          : audioSourceBadge === 'element'
                          ? 'FFT Áudio'
                          : audioSourceBadge === 'pulse'
                          ? 'Pulso BPM'
                          : 'Em espera'}
                      </span>
                    </div>
                    <canvas ref={visualizerCanvasRef} width={640} height={80} className="w-full h-20 rounded-xl bg-black/50 border border-white/8" />
                  </div>

                  {/* EQ Presets */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {Object.entries(EQ_PRESETS).map(([key, preset]) => (
                      <button
                        key={key}
                        onClick={() => applyEqPreset(key)}
                        className={`px-3 py-2 rounded-lg text-xs font-medium text-left transition-colors border cursor-pointer ${
                          activePreset === key
                            ? 'bg-white/12 border-white/25 text-white'
                            : 'bg-white/[0.03] border-white/8 text-slate-400 hover:text-white'
                        }`}
                      >
                        {preset.presetName}
                      </button>
                    ))}
                  </div>

                  {/* EQ Sliders */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/8">
                    {[
                      { label: 'Graves (80 Hz)', val: bass, min: -10, max: 18, step: 1, unit: 'dB', onChange: handleBassChange },
                      { label: 'Ganho', val: amplifier, min: 1.0, max: 2.5, step: 0.05, unit: 'x', onChange: handleAmplifierChange },
                      { label: 'Médios (1 kHz)', val: mid, min: -10, max: 12, step: 1, unit: 'dB', onChange: handleMidChange },
                      { label: 'Agudos (6 kHz)', val: treble, min: -10, max: 14, step: 1, unit: 'dB', onChange: handleTrebleChange }
                    ].map((s) => (
                      <div key={s.label} className="space-y-1.5">
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-300">{s.label}</span>
                          <span className="tabular-nums text-white font-medium">
                            {s.unit === 'x' ? `${s.val.toFixed(2)}x` : `${s.val > 0 ? `+${s.val}` : s.val} ${s.unit}`}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={s.min}
                          max={s.max}
                          step={s.step}
                          value={s.val}
                          onChange={(e) => s.onChange(parseFloat(e.target.value))}
                          className="w-full cursor-pointer"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 5: LOCAL UPLOAD */}
              {activeTab === 'upload' && (
                <div className="max-w-xl mx-auto py-6">
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      handleFiles(e.dataTransfer.files);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                    className={`border border-dashed rounded-2xl p-10 text-center cursor-pointer transition-colors ${
                      isDragging ? 'border-white/50 bg-white/[0.06]' : 'border-white/15 hover:border-white/30 bg-white/[0.02]'
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="audio/*,.mp3,.wav,.ogg,.flac,.m4a,.aac"
                      multiple
                      className="hidden"
                      onChange={(e) => handleFiles(e.target.files)}
                    />
                    <UploadCloud size={34} className="mx-auto text-slate-300 mb-3" />
                    <h3 className="text-sm font-medium text-white">Arraste arquivos de áudio aqui</h3>
                    <p className="text-xs text-slate-400 mt-1">
                      MP3, WAV, FLAC, OGG ou M4A · capa, artista e letra identificados automaticamente.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* FOOTER TRANSPORT BAR */}
            <div className="px-5 py-3 border-t border-white/8 flex flex-col gap-2">
              <div
                ref={progressBarRef}
                onClick={handleSeek}
                className="w-full h-1 bg-white/10 rounded-full cursor-pointer overflow-hidden"
              >
                <div
                  className="h-full bg-white/90 rounded-full transition-all duration-100"
                  style={{
                    width: `${Math.min(100, (currentTime / Math.max(1, duration)) * 100)}%`
                  }}
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400 tabular-nums min-w-[85px]">
                  <span className="text-slate-200">{formatTime(currentTime)}</span>
                  <span>/</span>
                  <span>{formatTime(duration)}</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setIsShuffle((v) => !v)}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      isShuffle ? 'text-white' : 'text-slate-500 hover:text-slate-200'
                    }`}
                    title="Aleatório"
                    aria-label="Alternar ordem aleatória"
                  >
                    <Shuffle size={14} />
                  </button>
                  <button
                    onClick={handlePrevTrack}
                    className="p-1.5 text-slate-300 hover:text-white transition-colors cursor-pointer"
                    title="Anterior"
                    aria-label="Faixa anterior"
                  >
                    <SkipBack size={16} />
                  </button>
                  <button
                    onClick={togglePlay}
                    className="w-9 h-9 rounded-full bg-white hover:bg-slate-200 text-[#090e18] flex items-center justify-center transition-colors cursor-pointer"
                    title={isPlaying ? 'Pausar' : 'Reproduzir'}
                    aria-label={isPlaying ? 'Pausar reprodução' : 'Iniciar reprodução'}
                  >
                    {isPlaying ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" className="ml-0.5" />}
                  </button>
                  <button
                    onClick={() => handleNextTrack()}
                    className="p-1.5 text-slate-300 hover:text-white transition-colors cursor-pointer"
                    title="Próxima"
                    aria-label="Próxima faixa"
                  >
                    <SkipForward size={16} />
                  </button>
                  <button
                    onClick={() => setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'))}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      repeatMode !== 'off' ? 'text-white' : 'text-slate-500 hover:text-slate-200'
                    }`}
                    title={`Repetição: ${repeatMode}`}
                    aria-label="Alterar modo de repetição"
                  >
                    {repeatMode === 'one' ? <Repeat1 size={14} /> : <Repeat size={14} />}
                  </button>
                </div>

                <div className="hidden sm:flex items-center gap-2 min-w-[110px] justify-end">
                  <button
                    onClick={() => setIsMuted((v) => !v)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                    aria-label={isMuted ? 'Ativar som' : 'Silenciar'}
                  >
                    {isMuted || volume === 0 ? <VolumeX size={15} /> : volume < 0.5 ? <Volume1 size={15} /> : <Volume2 size={15} />}
                  </button>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.02"
                    value={isMuted ? 0 : volume}
                    onChange={(e) => {
                      setVolume(parseFloat(e.target.value));
                      setIsMuted(false);
                    }}
                    className="w-20 cursor-pointer"
                    aria-label="Volume"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
