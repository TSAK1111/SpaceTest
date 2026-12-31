import React, { useEffect, useRef, useState } from 'react';
import { EyeOff, Music2 } from 'lucide-react';
import { universeSyncState } from '../audio/UniverseSyncBridge';
import { getPlanetLyricAccent } from '../utils/lyrics';

interface FloatingLyricsOverlayProps {
  visible: boolean;
  bodyId: string;
  bottomOffsetClass?: string;
  onDismiss?: () => void;
  onExtractLyrics?: () => void;
}

interface LyricTextSnapshot {
  index: number;
  prev: string;
  current: string;
  next: string;
  trackTitle: string;
  trackArtist: string;
  hasLyrics: boolean;
  isPlaying: boolean;
}

export function FloatingLyricsOverlay({
  visible,
  bodyId,
  bottomOffsetClass = 'bottom-20',
  onDismiss,
  onExtractLyrics
}: FloatingLyricsOverlayProps) {
  const currentGlowRef = useRef<HTMLSpanElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  const [snapshot, setSnapshot] = useState<LyricTextSnapshot>({
    index: -1,
    prev: '',
    current: '',
    next: '',
    trackTitle: '',
    trackArtist: '',
    hasLyrics: false,
    isPlaying: false
  });

  const lastSnapshotKeyRef = useRef<string>('');
  const accentRef = useRef(getPlanetLyricAccent(bodyId));

  useEffect(() => {
    accentRef.current = getPlanetLyricAccent(bodyId);
  }, [bodyId]);

  useEffect(() => {
    if (!visible) return;

    let rafId = 0;
    let lastDraw = 0;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      if (now - lastDraw < 1000 / 30) return;
      lastDraw = now;
      const state = universeSyncState;
      const active = state.activeLyric;
      const hasLyrics = state.lyricLines.length > 0;
      const key = `${active.index}|${active.prev?.text || ''}|${active.current?.text || ''}|${active.next?.text || ''}|${state.trackTitle}|${state.trackArtist}|${hasLyrics}|${state.isPlaying}`;

      if (key !== lastSnapshotKeyRef.current) {
        lastSnapshotKeyRef.current = key;
        setSnapshot({
          index: active.index,
          prev: active.prev?.text || '',
          current: active.current?.text || '',
          next: active.next?.text || '',
          trackTitle: state.trackTitle,
          trackArtist: state.trackArtist,
          hasLyrics,
          isPlaying: state.isPlaying
        });
      }

      // Smooth progressive brightness wipe (zero neon bounce or jitter)
      const pct = Math.min(100, Math.max(0, active.progress * 100));
      if (currentGlowRef.current) {
        currentGlowRef.current.style.clipPath = motion.matches ? 'inset(0 0% 0 0)' : `inset(0 ${(100 - pct).toFixed(1)}% 0 0)`;
      }

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${(pct / 100).toFixed(3)})`;
        progressBarRef.current.style.backgroundColor = accentRef.current.primary;
      }

    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [visible]);

  if (!visible || (!snapshot.isPlaying && !snapshot.current && !snapshot.next)) {
    return null;
  }

  const displayCurrent = snapshot.current || (snapshot.hasLyrics ? snapshot.next : '');
  if (!snapshot.hasLyrics && !snapshot.isPlaying) {
    return null;
  }

  return (
    <div
      id="floating-lyrics-overlay"
      className={`fixed left-1/2 -translate-x-1/2 ${bottomOffsetClass} z-30 w-[min(90vw,740px)] pointer-events-none select-none group`}
    >
      {/* Ultra-soft cinema scrim for readability without a visible card box */}
      <div
        className="relative px-4 sm:px-6 py-3 flex flex-col items-center text-center"
        style={{
          background:
            'radial-gradient(ellipse 78% 72% at 50% 50%, rgba(2, 5, 12, 0.52) 0%, rgba(2, 5, 12, 0.16) 60%, rgba(2, 5, 12, 0) 100%)'
        }}
      >
        {snapshot.hasLyrics ? (
          <>
            {snapshot.prev && (
              <div
                aria-hidden="true" className="text-xs sm:text-[13px] font-normal text-white/45 tracking-[0.01em] truncate max-w-full transition-opacity duration-500"
                style={{ textShadow: '0 1px 6px rgba(0,0,0,0.85)' }}
              >
                {snapshot.prev}
              </div>
            )}

            <div
              key={snapshot.index}
              className="relative my-1 max-w-full text-base sm:text-2xl md:text-[25px] font-medium leading-snug tracking-[-0.01em]"
              style={{
                fontFamily: "'Space Grotesk', system-ui, -apple-system, sans-serif",
                textShadow: '0 2px 14px rgba(0,0,0,0.92)'
              }}
            >
              <span role="status" aria-live="polite" aria-atomic="true" className="text-white/70 break-words">{displayCurrent}</span>
              <span
                ref={currentGlowRef}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-hidden text-white"
                style={{ clipPath: 'inset(0 100% 0 0)' }}
              >
                {displayCurrent}
              </span>
            </div>

            {snapshot.current && snapshot.next && (
              <div
                aria-hidden="true" className="text-xs sm:text-[13px] font-normal text-white/50 tracking-[0.01em] truncate max-w-full transition-opacity duration-500"
                style={{ textShadow: '0 1px 6px rgba(0,0,0,0.85)' }}
              >
                {snapshot.next}
              </div>
            )}

            <div className="mt-2.5 w-28 sm:w-36 h-[1.5px] rounded-full bg-white/12 overflow-hidden">
              <div ref={progressBarRef} aria-hidden="true" className="h-full w-full origin-left scale-x-0 rounded-full opacity-80" />
            </div>
          </>
        ) : (
          <div
            className="flex flex-wrap items-center justify-center gap-2.5 text-xs sm:text-[13px] text-white/80 font-normal"
            style={{ textShadow: '0 2px 10px rgba(0,0,0,0.95)' }}
          >
            <Music2 size={13} className="text-white/55" />
            <span className="truncate max-w-[340px]">
              {snapshot.trackTitle || 'Reproduzindo áudio'}
              {snapshot.trackArtist ? <span className="text-white/45"> · {snapshot.trackArtist}</span> : null}
            </span>
            {onExtractLyrics && (
              <button
                type="button"
                onClick={onExtractLyrics}
                className="pointer-events-auto px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-white/10 hover:bg-white/18 border border-white/15 text-white/90 transition-colors cursor-pointer"
              >
                Buscar letra
              </button>
            )}
          </div>
        )}

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Ocultar legendas"
            title="Ocultar legendas [C]"
            className="pointer-events-auto absolute top-1 right-1 p-2 rounded-lg text-white/70 hover:text-white hover:bg-white/10 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
          >
            <EyeOff size={13} />
          </button>
        )}
      </div>
    </div>
  );
}
