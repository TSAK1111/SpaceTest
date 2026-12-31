/**
 * Multi-Platform Music Player Utilities & URL Parsers
 * Supports: Spotify, YouTube, YouTube Music, Apple Music, SoundCloud, Deezer, Tidal, and Local Audio.
 */

export type TrackSourceType =
  | 'local'
  | 'youtube'
  | 'ytmusic'
  | 'preset'
  | 'spotify'
  | 'apple'
  | 'soundcloud'
  | 'deezer'
  | 'tidal';

export interface Track {
  id: string;
  title: string;
  artist: string;
  duration: number; // in seconds
  sourceType: TrackSourceType;
  url: string;
  coverUrl?: string;
  embedUrl?: string;
  youtubeId?: string;
  youtubePlaylistId?: string;
  spotifyEmbedUrl?: string;
  soundcloudEmbedUrl?: string;
  bpm?: number; // Estimated BPM for smooth beat-pulse sync on cross-origin embeds
  lrcLyrics?: string; // Optional synced LRC lyrics
}

export interface ParsedYouTube {
  type: 'video' | 'playlist' | 'invalid';
  videoId?: string;
  playlistId?: string;
  isMusic?: boolean;
  startSeconds?: number;
}

export interface ParsedSpotify {
  type: 'track' | 'album' | 'playlist' | 'episode' | 'artist' | 'invalid';
  id?: string;
  embedUrl?: string;
}

export interface ParsedMusicPlatform {
  platform: TrackSourceType | 'invalid';
  label: string;
  embedUrl?: string;
  id?: string;
  itemType?: string;
  coverUrl?: string;
  startSeconds?: number;
}

/**
 * Parses YouTube timestamp query params like "90", "90s", "1m30s", "1h2m3s" into seconds.
 */
export function parseTimeOffsetToSeconds(raw?: string | null): number | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim().toLowerCase();
  if (/^\d+$/.test(trimmed)) {
    const secs = parseInt(trimmed, 10);
    return secs > 0 ? secs : undefined;
  }
  const hms = trimmed.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
  if (!hms) return undefined;
  const hours = parseInt(hms[1] || '0', 10);
  const mins = parseInt(hms[2] || '0', 10);
  const secs = parseInt(hms[3] || '0', 10);
  const total = hours * 3600 + mins * 60 + secs;
  return total > 0 ? total : undefined;
}

/** Exact host allowlist prevents lookalike domains and arbitrary iframe URLs. */
function safeProviderUrl(raw: string, hosts: readonly string[]): URL | null {
  try {
    const url = new URL(raw.trim());
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port || !hosts.includes(url.hostname.toLowerCase())) return null;
    return url;
  } catch { return null; }
}

/**
 * Parses any YouTube or YouTube Music URL (watch, music.youtube.com, youtu.be, shorts, live, embed, or playlist).
 */
export function parseYouTubeUrl(url: string): ParsedYouTube {
  if (!url || typeof url !== 'string') return { type: 'invalid' };
  const parsed = safeProviderUrl(url, ['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','youtu.be','youtube-nocookie.com','www.youtube-nocookie.com']);
  if (!parsed) return { type: 'invalid' };
  const parts = parsed.pathname.split('/').filter(Boolean);
  const isMusic = parsed.hostname === 'music.youtube.com';
  const list = parsed.searchParams.get('list') || '';
  const playlistId = /^[a-zA-Z0-9_-]+$/.test(list) ? list : undefined;
  const startSeconds = parseTimeOffsetToSeconds(parsed.searchParams.get('t') || parsed.searchParams.get('start'));
  const candidate = parsed.hostname === 'youtu.be' ? parts[0]
    : parts[0] === 'watch' ? parsed.searchParams.get('v')
    : ['embed','v','shorts','live'].includes(parts[0]) ? parts[1] : undefined;
  const videoId = candidate && /^[a-zA-Z0-9_-]{11}$/.test(candidate) ? candidate : undefined;
  if (videoId) return { type: 'video', videoId, playlistId, isMusic, startSeconds };
  if (playlistId) return { type: 'playlist', playlistId, isMusic, startSeconds };
  return { type: 'invalid' };
}

/** Parse a Spotify URL or URI; regenerate the embed on the official host. */
export function parseSpotifyUrl(url: string): ParsedSpotify {
  if (!url || typeof url !== 'string') return { type: 'invalid' };
  const clean = url.trim();
  const uri = clean.match(/^spotify:(track|album|playlist|episode|artist):([a-zA-Z0-9]+)$/i);
  const web = safeProviderUrl(clean, ['open.spotify.com']);
  const path = web?.pathname.match(/^\/(?:intl-[a-z-]+\/)?(?:embed\/)?(track|album|playlist|episode|artist)\/([a-zA-Z0-9]+)\/?$/i);
  const match = uri || path;
  if (!match) return { type: 'invalid' };
  const type = match[1].toLowerCase() as ParsedSpotify['type'];
  const id = match[2];
  return { type, id, embedUrl: `https://open.spotify.com/embed/${type}/${id}?utm_source=generator&theme=0` };
}

/**
 * Parses Apple Music URLs (music.apple.com -> embed.music.apple.com)
 */
export function parseAppleMusicUrl(url: string): ParsedMusicPlatform {
  if (!url || typeof url !== 'string') {
    return { platform: 'invalid', label: 'Inválido' };
  }
  const clean = url.trim();
  if (!safeProviderUrl(clean, ['music.apple.com','embed.music.apple.com'])) return { platform: 'invalid', label: 'Inválido' };
  const match = clean.match(/https?:\/\/(?:embed\.)?music\.apple\.com\/([^\s]+)/i);
  if (!match) {
    return { platform: 'invalid', label: 'Inválido' };
  }
  const pathPart = match[1].replace(/\?.*$/, '');
  const queryMatch = clean.match(/\?i=(\d+)/);
  const query = queryMatch ? `?i=${queryMatch[1]}` : '';
  const itemType = queryMatch
    ? 'track'
    : pathPart.includes('/playlist/')
    ? 'playlist'
    : pathPart.includes('/album/')
    ? 'album'
    : 'track';

  return {
    platform: 'apple',
    label: 'Apple Music',
    itemType,
    embedUrl: `https://embed.music.apple.com/${pathPart}${query}`
  };
}

/**
 * Parses Deezer URLs (deezer.com -> widget.deezer.com)
 */
export function parseDeezerUrl(url: string): ParsedMusicPlatform {
  if (!url || typeof url !== 'string') {
    return { platform: 'invalid', label: 'Inválido' };
  }
  const clean = url.trim();
  if (!safeProviderUrl(clean, ['deezer.com','www.deezer.com'])) return { platform: 'invalid', label: 'Inválido' };
  const match = clean.match(/deezer\.com\/(?:[a-z]{2}\/)?(track|album|playlist)\/(\d+)/i);
  if (!match) {
    return { platform: 'invalid', label: 'Inválido' };
  }
  const itemType = match[1].toLowerCase();
  const id = match[2];
  return {
    platform: 'deezer',
    label: 'Deezer',
    itemType,
    id,
    embedUrl: `https://widget.deezer.com/widget/dark/${itemType}/${id}`
  };
}

/**
 * Parses Tidal URLs (tidal.com/browse/(track|album|playlist)/ID -> embed.tidal.com)
 */
export function parseTidalUrl(url: string): ParsedMusicPlatform {
  if (!url || typeof url !== 'string') {
    return { platform: 'invalid', label: 'Inválido' };
  }
  const clean = url.trim();
  if (!safeProviderUrl(clean, ['tidal.com','www.tidal.com'])) return { platform: 'invalid', label: 'Inválido' };
  const match = clean.match(/tidal\.com\/(?:browse\/)?(track|album|playlist)\/([a-zA-Z0-9-]+)/i);
  if (!match) {
    return { platform: 'invalid', label: 'Inválido' };
  }
  const rawType = match[1].toLowerCase();
  const id = match[2];
  const pluralType = rawType === 'track' ? 'tracks' : rawType === 'album' ? 'albums' : 'playlists';
  return {
    platform: 'tidal',
    label: 'TIDAL',
    itemType: rawType,
    id,
    embedUrl: `https://embed.tidal.com/${pluralType}/${id}?layout=gridify`
  };
}

/**
 * Unified smart parser for Spotify, YouTube Music, YouTube, Apple Music, SoundCloud, Deezer & Tidal.
 */
export function parseAnyMusicUrl(url: string): ParsedMusicPlatform {
  if (!url || typeof url !== 'string') {
    return { platform: 'invalid', label: 'Inválido' };
  }
  const clean = url.trim();

  // Spotify
  const sp = parseSpotifyUrl(clean);
  if (sp.type !== 'invalid' && sp.embedUrl) {
    return {
      platform: 'spotify',
      label: 'Spotify',
      itemType: sp.type,
      id: sp.id,
      embedUrl: sp.embedUrl
    };
  }

  // Apple Music
  const am = parseAppleMusicUrl(clean);
  if (am.platform === 'apple') return am;

  // Deezer
  const dz = parseDeezerUrl(clean);
  if (dz.platform === 'deezer') return dz;

  // Tidal
  const td = parseTidalUrl(clean);
  if (td.platform === 'tidal') return td;

  // SoundCloud
  if (safeProviderUrl(clean, ['soundcloud.com','www.soundcloud.com','m.soundcloud.com'])) {
    const encoded = encodeURIComponent(clean);
    return {
      platform: 'soundcloud',
      label: 'SoundCloud',
      itemType: 'stream',
      embedUrl: `https://w.soundcloud.com/player/?url=${encoded}&color=%2300d4ff&auto_play=false&visual=true`
    };
  }

  // YouTube & YouTube Music
  const yt = parseYouTubeUrl(clean);
  if (yt.type !== 'invalid') {
    const platform: TrackSourceType = yt.isMusic ? 'ytmusic' : 'youtube';
    const label = yt.isMusic ? 'YouTube Music' : 'YouTube';
    if (yt.type === 'playlist' && yt.playlistId) {
      return {
        platform,
        label,
        itemType: 'playlist',
        id: yt.playlistId,
        embedUrl: `https://www.youtube.com/embed/videoseries?list=${yt.playlistId}&autoplay=0&enablejsapi=1`
      };
    }
    if (yt.type === 'video' && yt.videoId) {
      const startParam = yt.startSeconds ? `&start=${yt.startSeconds}` : '';
      return {
        platform,
        label,
        itemType: 'track',
        id: yt.videoId,
        startSeconds: yt.startSeconds,
        embedUrl: `https://www.youtube.com/embed/${yt.videoId}?autoplay=0&enablejsapi=1${startParam}`,
        coverUrl: `https://img.youtube.com/vi/${yt.videoId}/hqdefault.jpg`
      };
    }
  }

  return { platform: 'invalid', label: 'Inválido' };
}

/**
 * Checks whether two track URLs point to the same underlying stream/resource (ignoring volatile query params).
 */
export function isSameTrackUrl(a?: string, b?: string): boolean {
  if (!a || !b) return false;
  const norm = (s: string) => {
    try {
      const url = new URL(s.trim());
      for (const key of ['start', 't', 'autoplay', 'auto_play', 'theme', 'utm_source', 'si']) url.searchParams.delete(key);
      url.searchParams.sort();
      return url.toString();
    } catch { return s.trim(); }
  };
  return norm(a) === norm(b);
}

/**
 * Format duration in seconds to mm:ss format
 */
export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

/**
 * Platform metadata helper for clean badges and labels
 */
export const PLATFORM_META: Record<TrackSourceType, { label: string; color: string }> = {
  preset: { label: 'Cósmico', color: '#38bdf8' },
  local: { label: 'Local', color: '#34d399' },
  spotify: { label: 'Spotify', color: '#1ed760' },
  ytmusic: { label: 'YouTube Music', color: '#ff3b5c' },
  youtube: { label: 'YouTube', color: '#ff2a85' },
  apple: { label: 'Apple Music', color: '#fa586a' },
  soundcloud: { label: 'SoundCloud', color: '#ff7700' },
  deezer: { label: 'Deezer', color: '#a855f7' },
  tidal: { label: 'TIDAL', color: '#e2e8f0' }
};

/**
 * Default preset ambient cosmic tracks
 */
export const PRESET_COSMIC_TRACKS: Track[] = [
  {
    id: 'preset-miji',
    title: 'Miji',
    artist: 'Ambient',
    duration: 240,
    bpm: 84,
    sourceType: 'preset',
    url: `${import.meta.env?.BASE_URL ?? '/'}audio/miji.m4a`
  },
  {
    id: 'preset-1',
    title: 'Interstellar Odyssey',
    artist: 'Cosmic Ambient Sounds',
    duration: 240,
    bpm: 92,
    sourceType: 'preset',
    url: 'https://cdn.pixabay.com/download/audio/2022/05/27/audio_1808fbf07a.mp3?filename=space-atmosphere-112250.mp3'
  },
  {
    id: 'preset-2',
    title: 'Solar Wind Reflections',
    artist: 'Stellar Synthesizer',
    duration: 198,
    bpm: 108,
    sourceType: 'preset',
    url: 'https://cdn.pixabay.com/download/audio/2022/01/18/audio_d0a13f69d2.mp3?filename=ambient-space-travelling-10857.mp3'
  },
  {
    id: 'preset-3',
    title: 'Supernova Echoes',
    artist: 'Nebula Wave Lab',
    duration: 312,
    bpm: 122,
    sourceType: 'preset',
    url: 'https://cdn.pixabay.com/download/audio/2022/03/15/audio_c8c704f56f.mp3?filename=deep-space-travel-9626.mp3'
  }
];

/**
 * Curated Multi-Platform Cosmic Presets (Spotify, Apple Music, YouTube Music)
 */
export interface CuratedPlatformPreset {
  id: string;
  platform: TrackSourceType;
  title: string;
  artist: string;
  bpm: number;
  type: 'album' | 'playlist' | 'track';
  embedUrl: string;
}

export const SPOTIFY_COSMIC_PRESETS: CuratedPlatformPreset[] = [
  {
    id: 'sp-interstellar',
    platform: 'spotify',
    title: 'Interstellar (OST)',
    artist: 'Hans Zimmer',
    bpm: 88,
    type: 'album',
    embedUrl: 'https://open.spotify.com/embed/album/3B61k401rhLhy6q1947ZSS?utm_source=generator&theme=0'
  },
  {
    id: 'sp-space-ambient',
    platform: 'spotify',
    title: 'Space Ambient Universe',
    artist: 'Cosmic Soundscapes',
    bpm: 96,
    type: 'playlist',
    embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DX1n9whJfsYPt?utm_source=generator&theme=0'
  },
  {
    id: 'sp-solar-synth',
    platform: 'spotify',
    title: 'Nightrider Synthwave',
    artist: 'Retrowave Galaxy',
    bpm: 118,
    type: 'playlist',
    embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DXdLEN7aqioXM?utm_source=generator&theme=0'
  },
  {
    id: 'am-space-station',
    platform: 'apple',
    title: 'Interstellar (Deluxe)',
    artist: 'Hans Zimmer · Apple Music',
    bpm: 88,
    type: 'album',
    embedUrl: 'https://embed.music.apple.com/us/album/interstellar-original-motion-picture-soundtrack-deluxe/1533984092'
  },
  {
    id: 'ytm-deep-space',
    platform: 'ytmusic',
    title: 'Deep Space Ambient',
    artist: 'YouTube Music Stream',
    bpm: 84,
    type: 'track',
    embedUrl: 'https://www.youtube.com/embed/WPni755-Krg?autoplay=0&enablejsapi=1'
  },
  {
    id: 'ytm-synth-voyage',
    platform: 'ytmusic',
    title: 'Cosmic Synthwave Live',
    artist: 'YouTube Music Radio',
    bpm: 120,
    type: 'track',
    embedUrl: 'https://www.youtube.com/embed/4xDzrJKXOOY?autoplay=0&enablejsapi=1'
  }
];
