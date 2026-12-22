/**
 * Zero-Re-render Bridge between the Music Hub, Floating Lyrics Overlay,
 * and the 60fps Three.js Universe Animation Loop.
 */

import { AudioFrameAnalysis } from './MusicAudioDSP';
import { LyricLine, ActiveLyricState } from '../utils/lyrics';
import { TrackSourceType } from '../utils/music';

export interface UniverseMusicState {
  syncEnabled: boolean;
  syncIntensity: number; // 0..2
  isPlaying: boolean;
  sourceType: TrackSourceType | null;
  trackTitle: string;
  trackArtist: string;
  currentTime: number;
  duration: number;
  bpm: number;
  audio: AudioFrameAnalysis;
  lyricLines: LyricLine[];
  activeLyric: ActiveLyricState;
  manualExplosionQueue: number;
}

export const universeSyncState: UniverseMusicState = {
  syncEnabled: true,
  syncIntensity: 1.0,
  isPlaying: false,
  sourceType: null,
  trackTitle: '',
  trackArtist: '',
  currentTime: 0,
  duration: 0,
  bpm: 100,
  audio: {
    bass: 0,
    mid: 0,
    treble: 0,
    energy: 0,
    isBeat: false,
    beatStrength: 0,
    source: 'idle'
  },
  lyricLines: [],
  activeLyric: {
    index: -1,
    prev: null,
    current: null,
    next: null,
    progress: 0
  },
  manualExplosionQueue: 0
};

export function triggerCosmicMusicExplosion(): void {
  universeSyncState.manualExplosionQueue += 1;
}
