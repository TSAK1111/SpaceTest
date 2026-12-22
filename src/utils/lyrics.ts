/**
 * Synchronized Lyrics Engine & Automatic Metadata Extractor
 * Includes:
 *  - LRC parser & evenly paced fallback builder
 *  - Smart title/artist cleaner for YouTube/Spotify/filenames
 *  - Binary ID3v2 tag reader for uploaded MP3/M4A files (zero deps)
 *  - Automatic oEmbed / iTunes metadata extractor for streaming URLs
 *  - Multi-stage synced lyrics waterfall: LRCLIB exact -> LRCLIB search -> lyrics.ovh fallback
 */

export interface LyricLine {
  time: number; // in seconds
  text: string;
}

export interface ActiveLyricState {
  index: number;
  prev: LyricLine | null;
  current: LyricLine | null;
  next: LyricLine | null;
  progress: number; // 0..1 within current line
}

export interface LyricsResult {
  synced: LyricLine[];
  plain: string;
  trackName?: string;
  artistName?: string;
  duration?: number;
  source: 'lrclib' | 'lyricsovh' | 'preset' | 'manual' | 'live' | 'none';
}

export interface ExtractedTrackMeta {
  title?: string;
  artist?: string;
  coverUrl?: string;
  duration?: number;
}

export interface IdentifiedSongMatch {
  title: string;
  artist: string;
  duration?: number;
  coverUrl?: string;
  confidence: number; // 0..1
  matchedTimeSec?: number;
  lyrics: LyricsResult;
}

export interface LrclibItemLike {
  syncedLyrics?: string;
  plainLyrics?: string;
  duration?: number;
  trackName?: string;
  artistName?: string;
}

const TIMESTAMP_REGEX = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

/**
 * Strips noise tags from song titles & splits "Artist - Title" patterns cleanly.
 */
export function parseTrackTitleArtist(
  rawTitle: string,
  rawAuthor?: string
): { title: string; artist: string } {
  let clean = (rawTitle || '')
    .replace(/\.(mp3|wav|flac|ogg|m4a|aac|webm)$/i, '')
    .replace(/^\d{1,3}[\s._-]+/, '') // leading track numbers like "01 - "
    .replace(/_/g, ' ')
    .replace(/\s*\([^)]*(official|video|audio|music|lyric|visualizer|hd|4k|remaster|clipe|ao vivo|live|feat\.?[^)]*|ft\.?[^)]*)[^)]*\)/gi, '')
    .replace(/\s*\[[^\]]*(official|video|audio|music|lyric|visualizer|hd|4k|320\s*kbps|kbps|flac|remaster|clipe)[^\]]*\]/gi, '')
    .replace(/\s*\|.*$/, '')
    .replace(/\s*official\s*(music\s*)?(video|audio|lyric\s*video)\b/gi, '')
    .replace(/\s+(feat\.?|ft\.?)\s+.+$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  let artist = (rawAuthor || '')
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/VEVO$/i, '')
    .replace(/\s*(Official|Channel|Music|Audio|Stream|Playlist|Arquivo Local)\s*$/i, '')
    .trim();

  if (/spotify|youtube|apple\s*music|soundcloud|deezer|tidal/i.test(artist)) {
    artist = '';
  }

  // Split "Artist - Title" or "Artist – Title" if present
  const dashSplit = clean.match(/^([^-–—]{2,60})\s*[-–—]\s*(.{2,90})$/);
  if (dashSplit) {
    const left = dashSplit[1].trim();
    const right = dashSplit[2].trim();
    // Avoid splitting if right looks like a remix/version suffix
    if (!/^(remaster|live|acoustic|instrumental|radio edit|extended|slowed|reverb|deluxe)/i.test(right)) {
      if (!artist) artist = left;
      clean = right;
    }
  }

  return { title: clean, artist };
}

/**
 * Strips accents, punctuation, and extra spaces for resilient fuzzy track matching.
 */
export function normalizeMatchText(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Detects generic placeholder titles created before streaming oEmbed or ID3 metadata finishes resolving.
 */
export function isPlaceholderTrackTitle(title?: string, artist?: string): boolean {
  const t = (title || '').trim();
  const a = (artist || '').trim();
  if (!t) return true;
  if (/^(spotify|youtube|youtube music|apple music|soundcloud|deezer|tidal)\s*·\s*(track|album|playlist|episode|artist|stream)$/i.test(t)) {
    return true;
  }
  if (/^(arquivo local|sem faixa|untitled|audio)$/i.test(t) && (!a || /arquivo local/i.test(a))) {
    return true;
  }
  return false;
}

const SECTION_TAG_ONLY_REGEX = /^\[(?:intro|outro|verse|chorus|pre-chorus|post-chorus|bridge|hook|refr[aã]o|verso|ponte|instrumental|solo|interlude|break)(?:\s+\d+)?\]$/i;
const lyricsMemoryCache = new Map<string, LyricsResult>();

export function buildLyricsCacheKey(title: string, artist = ''): string {
  return `${normalizeMatchText(title)}|${normalizeMatchText(artist)}`;
}

/**
 * Scores how closely an LRCLIB search candidate matches the requested title, artist, and duration.
 */
export function scoreLyricsCandidate(
  item: LrclibItemLike,
  targetTitle: string,
  targetArtist = '',
  durationHint?: number
): number {
  const normTitle = normalizeMatchText(targetTitle);
  const normArtist = normalizeMatchText(targetArtist);
  const candTitle = normalizeMatchText(item.trackName || '');
  const candArtist = normalizeMatchText(item.artistName || '');

  let score = 0;

  if (normTitle && candTitle) {
    if (candTitle === normTitle) score += 60;
    else if (candTitle.includes(normTitle) || normTitle.includes(candTitle)) score += 36;
    const tWords = normTitle.split(' ').filter(w => w.length > 1);
    const cWords = new Set(candTitle.split(' ').filter(w => w.length > 1));
    if (tWords.length > 0) {
      const overlap = tWords.filter(w => cWords.has(w)).length / tWords.length;
      score += overlap * 32;
    }
  }

  if (normArtist && candArtist) {
    if (candArtist === normArtist) score += 45;
    else if (candArtist.includes(normArtist) || normArtist.includes(candArtist)) score += 28;
    const aWords = normArtist.split(' ').filter(w => w.length > 1);
    const cWords = new Set(candArtist.split(' ').filter(w => w.length > 1));
    if (aWords.length > 0) {
      const overlap = aWords.filter(w => cWords.has(w)).length / aWords.length;
      score += overlap * 24;
    }
  }

  // Prefer synchronized lyrics heavily for floating cosmic overlay
  if (typeof item.syncedLyrics === 'string' && item.syncedLyrics.trim().length > 0) {
    score += 34;
  } else if (typeof item.plainLyrics === 'string' && item.plainLyrics.trim().length > 0) {
    score += 8;
  }

  // Duration closeness bonus/penalty
  if (durationHint && durationHint > 20 && item.duration && item.duration > 20) {
    const diff = Math.abs(item.duration - durationHint);
    if (diff <= 3) score += 22;
    else if (diff <= 8) score += 12;
    else if (diff > 35) score -= 18;
  }

  // Avoid karaoke / slowed / cover / instrumental unless explicitly requested
  const noiseTags = ['karaoke', 'instrumental', 'cover', 'slowed', 'nightcore', '8d audio', 'tribute'];
  for (const tag of noiseTags) {
    if (candTitle.includes(tag) && !normTitle.includes(tag)) {
      score -= 26;
    }
  }

  return score;
}

/**
 * Finds the best matching timestamp inside synced lyrics for a transcribed snippet.
 */
export function findMatchedLyricTime(lines: LyricLine[], snippet: string): number | undefined {
  if (!lines || lines.length === 0) return undefined;
  const words = normalizeMatchText(snippet)
    .split(' ')
    .filter(w => w.length >= 3);
  if (words.length < 2) return undefined;

  let bestScore = 0;
  let bestTime: number | undefined;

  for (let i = 0; i < lines.length; i++) {
    // Compare against current line + next line combined (handles phrase split across lines)
    const windowText = normalizeMatchText(
      lines[i + 1] ? `${lines[i].text} ${lines[i + 1].text}` : lines[i].text
    );
    const windowWords = new Set(windowText.split(' '));
    const matches = words.filter(w => windowWords.has(w)).length;
    const ratio = matches / words.length;
    if (ratio > bestScore && matches >= 2) {
      bestScore = ratio;
      bestTime = lines[i].time;
    }
  }

  return bestScore >= 0.45 ? bestTime : undefined;
}

/**
 * Minimal pure-client metadata reader for uploaded audio files:
 *  - ID3v2.3 / ID3v2.4 (TIT2 title, TPE1 artist, APIC cover art)
 *  - ID3v2.2 (TT2 title, TP1 artist)
 *  - ID3v1 trailing 128-byte TAG fallback
 *  - Smart filename parser fallback
 */
export async function extractAudioFileMetadata(file: File): Promise<ExtractedTrackMeta> {
  const fromName = parseTrackTitleArtist(file.name);
  let title = fromName.title;
  let artist = fromName.artist;
  let coverUrl: string | undefined;

  try {
    const slice = await file.slice(0, Math.min(file.size, 256 * 1024)).arrayBuffer();
    const view = new DataView(slice);
    if (
      view.byteLength >= 10 &&
      view.getUint8(0) === 0x49 && // 'I'
      view.getUint8(1) === 0x44 && // 'D'
      view.getUint8(2) === 0x33    // '3'
    ) {
      const version = view.getUint8(3);
      const tagSize =
        ((view.getUint8(6) & 0x7f) << 21) |
        ((view.getUint8(7) & 0x7f) << 14) |
        ((view.getUint8(8) & 0x7f) << 7) |
        (view.getUint8(9) & 0x7f);
      const limit = Math.min(view.byteLength, 10 + tagSize);
      let pos = 10;

      const decodeId3String = (start: number, len: number): string => {
        if (len <= 1 || start + len > view.byteLength) return '';
        const enc = view.getUint8(start);
        const bytes = new Uint8Array(slice, start + 1, len - 1);
        let text = '';
        if (enc === 1 || enc === 2) {
          text = new TextDecoder(enc === 2 ? 'utf-16be' : 'utf-16').decode(bytes);
        } else if (enc === 3) {
          text = new TextDecoder('utf-8').decode(bytes);
        } else {
          text = new TextDecoder('iso-8859-1').decode(bytes);
        }
        return text.replace(/\0/g, '').trim();
      };

      const isV22 = version === 2;
      const headerLen = isV22 ? 6 : 10;

      while (pos + headerLen <= limit) {
        const frameId = isV22
          ? String.fromCharCode(view.getUint8(pos), view.getUint8(pos + 1), view.getUint8(pos + 2))
          : String.fromCharCode(
              view.getUint8(pos),
              view.getUint8(pos + 1),
              view.getUint8(pos + 2),
              view.getUint8(pos + 3)
            );
        if (!/^[A-Z0-9]{3,4}$/.test(frameId)) break;

        const frameSize = isV22
          ? (view.getUint8(pos + 3) << 16) | (view.getUint8(pos + 4) << 8) | view.getUint8(pos + 5)
          : version === 4
          ? ((view.getUint8(pos + 4) & 0x7f) << 21) |
            ((view.getUint8(pos + 5) & 0x7f) << 14) |
            ((view.getUint8(pos + 6) & 0x7f) << 7) |
            (view.getUint8(pos + 7) & 0x7f)
          : view.getUint32(pos + 4, false);

        if (frameSize <= 0 || pos + headerLen + frameSize > limit) break;

        const dataStart = pos + headerLen;
        if (frameId === 'TIT2' || frameId === 'TT2') {
          const decoded = decodeId3String(dataStart, frameSize);
          if (decoded) title = decoded;
        } else if (frameId === 'TPE1' || frameId === 'TP1') {
          const decoded = decodeId3String(dataStart, frameSize);
          if (decoded) artist = decoded;
        } else if (frameId === 'APIC' && !coverUrl && frameSize > 32 && frameSize < 240 * 1024) {
          try {
            const bytes = new Uint8Array(slice, dataStart, frameSize);
            const enc = bytes[0];
            let p = 1;
            let mimeEnd = p;
            while (mimeEnd < bytes.length && bytes[mimeEnd] !== 0) mimeEnd++;
            const mime = new TextDecoder('iso-8859-1').decode(bytes.subarray(p, mimeEnd)) || 'image/jpeg';
            p = mimeEnd + 2; // skip null + picture type byte
            if (enc === 1 || enc === 2) {
              while (p + 1 < bytes.length && !(bytes[p] === 0 && bytes[p + 1] === 0)) p += 2;
              p += 2;
            } else {
              while (p < bytes.length && bytes[p] !== 0) p++;
              p += 1;
            }
            if (mime.startsWith('image/') && p < bytes.length) {
              const imgBytes = bytes.slice(p);
              const blob = new Blob([imgBytes], { type: mime });
              if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
                coverUrl = URL.createObjectURL(blob);
              }
            }
          } catch {
            // Skip malformed embedded image
          }
        }

        pos += headerLen + frameSize;
      }
    }

    // Fallback: ID3v1 128-byte TAG block at EOF if title/artist still missing
    if ((!artist || title === fromName.title) && file.size >= 128) {
      const tail = await file.slice(file.size - 128, file.size).arrayBuffer();
      const tailBytes = new Uint8Array(tail);
      if (tailBytes[0] === 0x54 && tailBytes[1] === 0x41 && tailBytes[2] === 0x47) {
        const dec = new TextDecoder('iso-8859-1');
        const v1Title = dec.decode(tailBytes.subarray(3, 33)).replace(/\0/g, '').trim();
        const v1Artist = dec.decode(tailBytes.subarray(33, 63)).replace(/\0/g, '').trim();
        if (v1Title && title === fromName.title) title = v1Title;
        if (v1Artist && !artist) artist = v1Artist;
      }
    }
  } catch {
    // Filename fallback already populated
  }

  return { title, artist, coverUrl };
}

/**
 * Resolves canonical track identity (title, artist, cover art, duration) via public iTunes Search API.
 */
export async function resolveTrackIdentity(
  title: string,
  artist?: string
): Promise<ExtractedTrackMeta> {
  const term = [title, artist].filter(Boolean).join(' ').trim();
  if (term.length < 2) return {};
  try {
    const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=3`);
    if (!res.ok) return {};
    const data = await res.json();
    const results = Array.isArray(data?.results) ? data.results : [];
    if (results.length === 0) return {};

    const normT = normalizeMatchText(title);
    const normA = normalizeMatchText(artist || '');
    let best = results[0];
    let bestScore = -1;

    for (const item of results) {
      let s = 0;
      const itT = normalizeMatchText(item.trackName || '');
      const itA = normalizeMatchText(item.artistName || '');
      if (itT === normT) s += 50;
      else if (itT.includes(normT) || normT.includes(itT)) s += 25;
      if (normA && (itA === normA || itA.includes(normA) || normA.includes(itA))) s += 35;
      if (s > bestScore) {
        bestScore = s;
        best = item;
      }
    }

    return {
      title: best.trackName || undefined,
      artist: best.artistName || undefined,
      coverUrl: typeof best.artworkUrl100 === 'string' ? best.artworkUrl100.replace('100x100', '300x300') : undefined,
      duration: best.trackTimeMillis ? Math.round(best.trackTimeMillis / 1000) : undefined
    };
  } catch {
    return {};
  }
}

/**
 * Extracts real track title, artist, duration, and cover art from streaming platform URLs
 * using free, public CORS-friendly oEmbed / iTunes lookup APIs (no API keys required),
 * then enriches missing fields via iTunes Search for higher lyrics matching accuracy.
 */
export async function extractStreamMetadata(
  originalUrl: string,
  platform: string,
  _itemId?: string
): Promise<ExtractedTrackMeta> {
  const cleanUrl = originalUrl.trim();
  if (!cleanUrl) return {};

  let meta: ExtractedTrackMeta = {};

  try {
    // 1. Apple Music via public iTunes Lookup API
    if (platform === 'apple') {
      const trackMatch = cleanUrl.match(/[?&]i=(\d+)/);
      const albumMatch = cleanUrl.match(/\/(\d+)(?:\?|$)/);
      const lookupId = trackMatch?.[1] || albumMatch?.[1];
      if (lookupId) {
        const res = await fetch(`https://itunes.apple.com/lookup?id=${lookupId}`);
        if (res.ok) {
          const data = await res.json();
          const item = data?.results?.[0];
          if (item) {
            return {
              title: item.trackName || item.collectionName,
              artist: item.artistName,
              coverUrl: typeof item.artworkUrl100 === 'string' ? item.artworkUrl100.replace('100x100', '300x300') : undefined,
              duration: item.trackTimeMillis ? Math.round(item.trackTimeMillis / 1000) : undefined
            };
          }
        }
      }
    }

    // 2. Spotify oEmbed
    if (platform === 'spotify') {
      const res = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(cleanUrl)}`);
      if (res.ok) {
        const data = await res.json();
        const parsed = parseTrackTitleArtist(data?.title || '', data?.author_name || '');
        meta = {
          title: parsed.title || data?.title,
          artist: parsed.artist || data?.author_name,
          coverUrl: data?.thumbnail_url
        };
      }
    }

    // 3. SoundCloud oEmbed
    if (!meta.title && platform === 'soundcloud') {
      const res = await fetch(`https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(cleanUrl)}`);
      if (res.ok) {
        const data = await res.json();
        const parsed = parseTrackTitleArtist(data?.title || '', data?.author_name || '');
        meta = {
          title: parsed.title || data?.title,
          artist: parsed.artist || data?.author_name,
          coverUrl: data?.thumbnail_url
        };
      }
    }

    // 4. YouTube / YouTube Music / Deezer / TIDAL / fallback via noembed.com (CORS-friendly)
    if (!meta.title) {
      const noembedRes = await fetch(`https://noembed.com/embed?url=${encodeURIComponent(cleanUrl)}`);
      if (noembedRes.ok) {
        const data = await noembedRes.json();
        if (data && !data.error && data.title) {
          const parsed = parseTrackTitleArtist(data.title, data.author_name || '');
          meta = {
            title: parsed.title || data.title,
            artist: parsed.artist,
            coverUrl: data.thumbnail_url
          };
        }
      }
    }

    // 5. Enrich canonical artist/duration/cover art via iTunes Search when any key field is missing
    if (meta.title && (!meta.artist || !meta.duration || !meta.coverUrl)) {
      const enriched = await resolveTrackIdentity(meta.title, meta.artist);
      if (enriched.title) {
        meta = {
          title: meta.title || enriched.title,
          artist: meta.artist || enriched.artist,
          coverUrl: meta.coverUrl || enriched.coverUrl,
          duration: meta.duration || enriched.duration
        };
      }
    }
  } catch {
    // Graceful fallback when CORS or network fails
  }

  return meta;
}

/**
 * Parses standard LRC formatted lyrics into sorted LyricLine entries.
 */
export function parseLRC(lrcText: string): LyricLine[] {
  if (!lrcText || typeof lrcText !== 'string') return [];

  const lines: LyricLine[] = [];
  const rawLines = lrcText.split(/\r?\n/);

  for (const raw of rawLines) {
    const matches = Array.from(raw.matchAll(TIMESTAMP_REGEX));
    if (matches.length === 0) continue;

    const cleanText = raw.replace(TIMESTAMP_REGEX, '').trim();
    if (!cleanText || SECTION_TAG_ONLY_REGEX.test(cleanText)) continue;

    for (const m of matches) {
      const minutes = parseInt(m[1], 10);
      const seconds = parseInt(m[2], 10);
      let frac = 0;
      if (m[3]) {
        const padded = m[3].padEnd(3, '0').slice(0, 3);
        frac = parseInt(padded, 10) / 1000;
      }
      lines.push({ time: minutes * 60 + seconds + frac, text: cleanText });
    }
  }

  lines.sort((a, b) => a.time - b.time);
  return lines;
}

/**
 * Converts plain multi-line lyrics into evenly paced LyricLine entries for a given duration.
 */
export function buildTimedLyricsFromPlain(plainText: string, durationSec = 210): LyricLine[] {
  if (!plainText || typeof plainText !== 'string') return [];
  const rows = plainText
    .split(/\r?\n/)
    .map(r => r.trim())
    .filter(r => r.length > 0 && !SECTION_TAG_ONLY_REGEX.test(r));
  if (rows.length === 0) return [];

  const safeDur = Math.max(30, durationSec);
  const step = safeDur / rows.length;
  return rows.map((text, idx) => ({
    time: Number((idx * step).toFixed(2)),
    text
  }));
}

/**
 * Returns the active, previous, and next lyric lines plus intra-line progress (0..1).
 */
export function getActiveLyricLine(
  lines: LyricLine[],
  currentTime: number
): ActiveLyricState {
  if (!lines || lines.length === 0) {
    return { index: -1, prev: null, current: null, next: null, progress: 0 };
  }

  const t = Math.max(0, currentTime);

  if (t < lines[0].time) {
    return {
      index: -1,
      prev: null,
      current: null,
      next: lines[0],
      progress: 0
    };
  }

  let low = 0;
  let high = lines.length - 1;
  let activeIdx = 0;

  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lines[mid].time <= t) {
      activeIdx = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  const current = lines[activeIdx];
  const prev = activeIdx > 0 ? lines[activeIdx - 1] : null;
  const next = activeIdx < lines.length - 1 ? lines[activeIdx + 1] : null;

  const lineSpan = next ? Math.max(0.5, next.time - current.time) : 5.5;
  const progress = Math.min(1, Math.max(0, (t - current.time) / lineSpan));

  return { index: activeIdx, prev, current, next, progress };
}

export const PRESET_TRACK_LYRICS: Record<string, string> = {
  'preset-1': `[00:00.00]Além da órbita azul, o silêncio ganha cor
[00:10.00]Cada estrela distante respira no tempo da luz
[00:22.00]Pois somos poeira cósmica navegando em gravidade
[00:34.00]Saturno gira seus anéis sobre o véu da escuridão
[00:46.00]O pulso do Sol atravessa o vácuo até nós
[00:58.00]Entre cometas e nebulosas, o espaço canta
[01:12.00]Flutuando sobre o horizonte onde o dia encontra a noite
[01:26.00]Cada batida ecoa como uma onda de plasma estelar
[01:40.00]As constelações desenham mapas sem fronteiras
[01:54.00]No centro do universo, a energia nunca se apaga
[02:08.00]Órbitas antigas dançam em silêncio dourado
[02:24.00]O infinito se abre diante da nossa janela espacial
[02:42.00]A luz que vemos agora nasceu há milhões de anos
[03:00.00]Poeira, fogo, gelo e harmonia em movimento eterno
[03:20.00]Até o próximo renascimento cósmico`,

  'preset-2': `[00:00.00]Vento solar varrendo a magnetosfera da Terra
[00:12.00]Partículas carregadas pintam auroras nos polos
[00:24.00]O brilho âmbar da coroa ilumina os gigantes gasosos
[00:36.00]Júpiter guarda tempestades maiores que oceanos inteiros
[00:48.00]Ondas de rádio cruzam o cinturão de asteroides
[01:02.00]Sintetizadores estelares ecoam além de Netuno
[01:16.00]Onde o Sol é apenas uma joia distante no horizonte
[01:32.00]Cada frequência vibra na curva da gravidade
[01:48.00]Luz refletida no gelo antigo do cinturão de Kuiper
[02:06.00]Acalmando o tempo sob um céu de bilhões de sóis
[02:26.00]A deriva suave continua pela Via Láctea
[02:48.00]O silêncio cósmico se transforma em melodia`,

  'preset-3': `[00:00.00]Ecos de uma supernova ressoam no espaço profundo
[00:14.00]Matéria estelar renasce em nuvens de hidrogênio e luz
[00:28.00]Ondas de choque expandem pelo tecido do cosmos
[00:42.00]Cada explosão forja o ferro que corre em nossa história
[00:58.00]A coroa solar pulsa no ritmo da gravidade
[01:14.00]Poeira rosada e ciano giram em espirais luminosas
[01:30.00]Do colapso nasce uma nova semente de estrelas
[01:46.00]Os planetas alinham seus anéis em luz refratada
[02:04.00]O universo escuta a vibração de cada nota
[02:22.00]Som e luz se fundem em uma única harmonia
[02:42.00]Mais além da borda do sistema, galáxias observam
[03:05.00]O grande rebote ilumina toda a noite eterna
[03:30.00]Respire o infinito dentro do observatório solar
[04:00.00]Em cada pulso, um novo mundo acende`
};

function convertLrclibItem(item: LrclibItemLike): LyricsResult | null {
  if (item?.syncedLyrics && item.syncedLyrics.trim().length > 0) {
    const parsed = parseLRC(item.syncedLyrics);
    if (parsed.length > 0) {
      return {
        synced: parsed,
        plain: item.plainLyrics || '',
        trackName: item.trackName,
        artistName: item.artistName,
        duration: item.duration,
        source: 'lrclib'
      };
    }
  }
  if (item?.plainLyrics && item.plainLyrics.trim().length > 0) {
    return {
      synced: buildTimedLyricsFromPlain(item.plainLyrics, item.duration || 210),
      plain: item.plainLyrics,
      trackName: item.trackName,
      artistName: item.artistName,
      duration: item.duration,
      source: 'lrclib'
    };
  }
  return null;
}

function pickBestLrclibItem(
  items: LrclibItemLike[],
  targetTitle: string,
  targetArtist = '',
  durationHint?: number
): LrclibItemLike | null {
  if (!Array.isArray(items) || items.length === 0) return null;
  let best: LrclibItemLike | null = null;
  let bestScore = -Infinity;
  for (const item of items) {
    if (!item?.syncedLyrics && !item?.plainLyrics) continue;
    const score = scoreLyricsCandidate(item, targetTitle, targetArtist, durationHint);
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return best;
}

/**
 * Multi-stage scored synced lyrics extractor:
 *  1. LRCLIB exact match (/api/get with optional duration)
 *  2. LRCLIB scored search (track_name + artist_name)
 *  3. LRCLIB scored broad search (?q=title artist)
 *  4. LRCLIB scored title-only search (?q=title)
 *  5. iTunes canonical artist resolution -> LRCLIB / api.lyrics.ovh fallback
 */
export async function fetchSyncedLyrics(
  title: string,
  artist?: string,
  durationHint?: number
): Promise<LyricsResult> {
  const cleaned = parseTrackTitleArtist(title, artist);
  let cleanTitle = cleaned.title;
  let cleanArtist = cleaned.artist;

  if (!cleanTitle || isPlaceholderTrackTitle(cleanTitle, cleanArtist)) {
    return { synced: [], plain: '', source: 'none' };
  }

  const cacheKey = buildLyricsCacheKey(cleanTitle, cleanArtist);
  const cached = lyricsMemoryCache.get(cacheKey);
  if (cached && cached.synced.length > 0) {
    return cached;
  }

  const remember = (result: LyricsResult): LyricsResult => {
    if (result.synced.length > 0) {
      if (lyricsMemoryCache.size > 60) {
        const firstKey = lyricsMemoryCache.keys().next().value;
        if (firstKey) lyricsMemoryCache.delete(firstKey);
      }
      lyricsMemoryCache.set(cacheKey, result);
    }
    return result;
  };

  // Stage 1: Exact LRCLIB lookup
  if (cleanArtist) {
    try {
      const durParam = durationHint && durationHint > 20 ? `&duration=${Math.round(durationHint)}` : '';
      const url = `https://lrclib.net/api/get?track_name=${encodeURIComponent(cleanTitle)}&artist_name=${encodeURIComponent(cleanArtist)}${durParam}`;
      const res = await fetch(url);
      if (res.ok) {
        const exact = await res.json();
        const conv = convertLrclibItem(exact);
        if (conv) return remember(conv);
      }
    } catch {
      // continue waterfall
    }
  }

  // Stage 2: Scored targeted LRCLIB search
  try {
    const searchUrl = cleanArtist
      ? `https://lrclib.net/api/search?track_name=${encodeURIComponent(cleanTitle)}&artist_name=${encodeURIComponent(cleanArtist)}`
      : `https://lrclib.net/api/search?q=${encodeURIComponent(cleanTitle)}`;
    const res = await fetch(searchUrl);
    if (res.ok) {
      const items = await res.json();
      const best = pickBestLrclibItem(items, cleanTitle, cleanArtist, durationHint);
      if (best) {
        const conv = convertLrclibItem(best);
        if (conv) return remember(conv);
      }
    }
  } catch {
    // continue waterfall
  }

  // Stage 3: Broad LRCLIB query with title + artist
  if (cleanArtist) {
    try {
      const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(`${cleanTitle} ${cleanArtist}`)}`);
      if (res.ok) {
        const items = await res.json();
        const best = pickBestLrclibItem(items, cleanTitle, cleanArtist, durationHint);
        if (best) {
          const conv = convertLrclibItem(best);
          if (conv) return remember(conv);
        }
      }
    } catch {
      // continue waterfall
    }
  }

  // Stage 4: Title-only LRCLIB fallback (recovers when artist came from a noisy channel name)
  if (cleanArtist) {
    try {
      const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(cleanTitle)}`);
      if (res.ok) {
        const items = await res.json();
        const best = pickBestLrclibItem(items, cleanTitle, '', durationHint);
        if (best) {
          const conv = convertLrclibItem(best);
          if (conv) return remember(conv);
        }
      }
    } catch {
      // continue waterfall
    }
  }

  // Stage 5: Canonical artist discovery via iTunes Search + retry lyrics.ovh
  if (!cleanArtist) {
    const resolved = await resolveTrackIdentity(cleanTitle);
    if (resolved.artist) {
      cleanArtist = resolved.artist;
      cleanTitle = resolved.title || cleanTitle;
      durationHint = durationHint || resolved.duration;
    }
  }

  if (cleanArtist) {
    try {
      const res = await fetch(`https://api.lyrics.ovh/v1/${encodeURIComponent(cleanArtist)}/${encodeURIComponent(cleanTitle)}`);
      if (res.ok) {
        const data = await res.json();
        if (typeof data?.lyrics === 'string' && data.lyrics.trim().length > 0) {
          const plain = data.lyrics.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
          return remember({
            synced: buildTimedLyricsFromPlain(plain, durationHint || 210),
            plain,
            trackName: cleanTitle,
            artistName: cleanArtist,
            duration: durationHint,
            source: 'lyricsovh'
          });
        }
      }
    } catch {
      // no lyrics found
    }
  }

  return { synced: [], plain: '', source: 'none' };
}

/**
 * Automatically identifies a playing song from a transcribed lyrics snippet (e.g. from Live Mic),
 * returns its canonical track identity, full synchronized lyrics, and the exact playback timestamp
 * where the heard phrase appears!
 */
export async function identifyTrackByLyricsSnippet(
  snippet: string
): Promise<IdentifiedSongMatch | null> {
  const normWords = normalizeMatchText(snippet)
    .split(' ')
    .filter(w => w.length >= 3);
  if (normWords.length < 3) return null;

  const query = normWords.slice(-10).join(' ');

  try {
    const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(query)}`);
    if (!res.ok) return null;
    const items: LrclibItemLike[] = await res.json();
    if (!Array.isArray(items) || items.length === 0) return null;

    let bestItem: LrclibItemLike | null = null;
    let bestConfidence = 0;

    for (const item of items) {
      const bodyText = normalizeMatchText(item.plainLyrics || item.syncedLyrics || '');
      if (!bodyText) continue;
      const bodyWordSet = new Set(bodyText.split(' '));
      const matchedCount = normWords.filter(w => bodyWordSet.has(w)).length;
      const wordRatio = matchedCount / normWords.length;
      // Bigram match boost (distinguishes exact consecutive lyrics)
      let bigramBonus = 0;
      for (let i = 0; i < normWords.length - 1; i++) {
        if (bodyText.includes(`${normWords[i]} ${normWords[i + 1]}`)) {
          bigramBonus += 0.14;
        }
      }
      const syncBonus = item.syncedLyrics ? 0.12 : 0;
      const confidence = Math.min(1, wordRatio * 0.72 + bigramBonus + syncBonus);
      if (confidence > bestConfidence) {
        bestConfidence = confidence;
        bestItem = item;
      }
    }

    if (!bestItem || bestConfidence < 0.52) return null;
    const lyrics = convertLrclibItem(bestItem);
    if (!lyrics || lyrics.synced.length === 0) return null;

    const matchedTimeSec = findMatchedLyricTime(lyrics.synced, snippet);
    const enriched = await resolveTrackIdentity(bestItem.trackName || '', bestItem.artistName || '');

    return {
      title: bestItem.trackName || enriched.title || query,
      artist: bestItem.artistName || enriched.artist || 'Artista Desconhecido',
      duration: bestItem.duration || enriched.duration,
      coverUrl: enriched.coverUrl,
      confidence: Number(bestConfidence.toFixed(2)),
      matchedTimeSec,
      lyrics
    };
  } catch {
    return null;
  }
}

export function getPlanetLyricAccent(bodyId: string): {
  primary: string;
  glow: string;
} {
  switch (bodyId) {
    case 'sun':
      return { primary: '#ffcf66', glow: 'rgba(255, 168, 38, 0.55)' };
    case 'mercury':
      return { primary: '#d4d8e0', glow: 'rgba(180, 190, 210, 0.45)' };
    case 'venus':
      return { primary: '#f3d092', glow: 'rgba(227, 187, 123, 0.55)' };
    case 'earth':
      return { primary: '#63d8ff', glow: 'rgba(40, 165, 255, 0.55)' };
    case 'moon':
      return { primary: '#e8eef7', glow: 'rgba(210, 224, 245, 0.5)' };
    case 'mars':
      return { primary: '#ff8a63', glow: 'rgba(229, 98, 56, 0.55)' };
    case 'jupiter':
      return { primary: '#f0b882', glow: 'rgba(217, 149, 87, 0.55)' };
    case 'saturn':
      return { primary: '#f5dc99', glow: 'rgba(212, 186, 122, 0.55)' };
    case 'uranus':
      return { primary: '#7cf2f5', glow: 'rgba(92, 230, 234, 0.55)' };
    case 'neptune':
      return { primary: '#6c98ff', glow: 'rgba(56, 114, 255, 0.6)' };
    case 'pluto':
      return { primary: '#c7b8a8', glow: 'rgba(185, 165, 150, 0.45)' };
    default:
      return { primary: '#63d8ff', glow: 'rgba(0, 210, 255, 0.5)' };
  }
}
