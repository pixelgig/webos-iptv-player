import type { Episode, SeriesCategory, SeriesInfo, SeriesItem, SidecarSubtitle } from '../types';
import { fetchWithTimeout } from '../utils/fetch-helper';
import { ANIMEVERSE } from './animeverse';

export const BANKAI_NAME = 'Bankai';
export const WORKER_ORIGIN = 'https://bankai-anime.bankai-tv.workers.dev';
const ORIGIN = WORKER_ORIGIN;

export type WorkerAnimeSource = 'bankai';

export interface WorkerSourceMeta {
  id: WorkerAnimeSource;
  label: string;
  server: string;
}

export const WORKER_ANIME_SOURCES: readonly WorkerSourceMeta[] = [
  { id: 'bankai', label: BANKAI_NAME, server: 'auto' },
];

export interface WorkerStreamResult {
  url: string;
  subtitles: SidecarSubtitle[];
  server?: string;
}

const SOURCE_PREFIX_RE = /^(bankai|zenkai):/;
const SERIES_ID_RE = /^(bankai|zenkai):([1-9]\d*)$/;
const EPISODE_ID_RE = /^(bankai|zenkai):([1-9]\d*)\/([1-9]\d*)$/;

const GENRES = ['Action', 'Adventure', 'Fantasy', 'Comedy', 'Drama', 'Sci-Fi', 'Romance'];
const CATALOG_QUERY = `query ($genre: String, $sort: [MediaSort], $status: MediaStatus) {
  Page(perPage: 25) {
    media(type: ANIME, format_in: [TV, ONA], genre: $genre, sort: $sort, status: $status, isAdult: false) {
      id title { english romaji } description(asHtml: false) genres duration
      coverImage { extraLarge large medium } bannerImage
      averageScore episodes status nextAiringEpisode { episode } seasonYear
    }
  }
}`;

const DETAIL_QUERY = `query ($id: Int) {
  Media(id: $id, type: ANIME) {
    id title { english romaji } description(asHtml: false) genres duration
    coverImage { extraLarge large medium } bannerImage
    averageScore episodes status nextAiringEpisode { episode } seasonYear
    streamingEpisodes { title thumbnail }
  }
}`;

const SEARCH_QUERY = `query ($search: String) {
  Media(search: $search, type: ANIME, isAdult: false) {
    id title { english romaji } description(asHtml: false) genres duration
    coverImage { extraLarge large medium } bannerImage
    averageScore seasonYear
  }
}`;

interface StreamingEpisode {
  title?: string;
  thumbnail?: string;
}

interface Media {
  id: number;
  title: { english: string | null; romaji: string | null };
  description?: string | null;
  genres?: string[];
  duration?: number | null;
  coverImage?: { extraLarge?: string; large?: string; medium?: string };
  bannerImage?: string | null;
  averageScore?: number | null;
  episodes?: number | null;
  status?: string;
  nextAiringEpisode?: { episode: number } | null;
  seasonYear?: number | null;
  streamingEpisodes?: StreamingEpisode[];
  detailFetched?: boolean;
}

const mediaCache = new Map<number, Media>();
const titleMetadataCache = new Map<string, Partial<SeriesInfo>>();

const verifiedExample: Media = {
  id: 195604,
  title: { english: 'Black Clover Season 2', romaji: 'Black Clover 2nd Season' },
  description: 'Asta and Yuno continue their journey toward becoming the Wizard King as new threats emerge across the Clover Kingdom.',
  genres: ['Action', 'Adventure', 'Fantasy'],
  coverImage: {
    extraLarge: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx195604-9x0zN3xL5g6W.jpg',
    large: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx195604-9x0zN3xL5g6W.jpg',
  },
  episodes: 3,
  status: 'RELEASING',
};

function findWorkerSource(id: string): WorkerSourceMeta | undefined {
  return WORKER_ANIME_SOURCES.find(source => source.id === id);
}

export function isWorkerAnimeSource(value: string): value is WorkerAnimeSource {
  return !!findWorkerSource(value);
}

export function isWorkerAnimeSeries(seriesId: string): boolean {
  return SERIES_ID_RE.test(seriesId);
}

export function workerSourceLabel(idOrSource: string): string {
  const prefix = SOURCE_PREFIX_RE.exec(idOrSource)?.[1] ?? idOrSource;
  return findWorkerSource(prefix)?.label ?? BANKAI_NAME;
}

export function zenkaiCategories(): SeriesCategory[] {
  return GENRES.map(genre => ({ id: `bankai:${genre}`, name: `${BANKAI_NAME} · ${genre}` }));
}

function isMedia(value: unknown): value is Media {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<Media>;
  return Number.isSafeInteger(item.id) && (item.id ?? 0) > 0 && !!item.title
    && (typeof item.title.english === 'string' || typeof item.title.romaji === 'string');
}

function airedEpisodes(item: Media): number {
  const count = item.nextAiringEpisode ? item.nextAiringEpisode.episode - 1
    : item.status === 'FINISHED' || item.id === verifiedExample.id ? item.episodes : 0;
  return typeof count === 'number' && Number.isSafeInteger(count) && count > 0 ? count : 0;
}

function cleanPlot(text: string | null | undefined): string {
  if (!text) return '';
  return text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function mediaPoster(media: Media | undefined): string {
  return media?.coverImage?.extraLarge || media?.coverImage?.large || media?.coverImage?.medium || '';
}

function mediaBackdrop(media: Media | undefined, fallbackPoster = ''): string {
  return media?.bannerImage || mediaPoster(media) || fallbackPoster;
}

function mediaGenre(media: Media | undefined): string {
  return Array.isArray(media?.genres) ? media!.genres.slice(0, 3).join(', ') : '';
}

function mediaRating(media: Media | undefined): string {
  return typeof media?.averageScore === 'number' && media.averageScore > 0
    ? (media.averageScore / 10).toFixed(1) : '';
}

async function fetchJikanFallback(
  title: string,
  signal: AbortSignal,
): Promise<{ poster: string; plot: string; genre: string; rating: string; year: number } | null> {
  if (!title.trim()) return null;
  try {
    const res = await fetchWithTimeout(
      `https://api.jikan.moe/v4/anime?q=${encodeURIComponent(title.trim())}&limit=1&sfw=true`,
      { credentials: 'omit', signal },
      5000,
    );
    if (!res.ok) return null;
    const json = await res.json() as {
      data?: Array<{
        synopsis?: string;
        score?: number;
        year?: number;
        genres?: Array<{ name?: string }>;
        images?: { jpg?: { large_image_url?: string; image_url?: string } };
      }>;
    } | null;
    const hit = json?.data?.[0];
    if (!hit) return null;
    return {
      poster: hit.images?.jpg?.large_image_url || hit.images?.jpg?.image_url || '',
      plot: cleanPlot(hit.synopsis),
      genre: (hit.genres ?? []).map(g => g.name || '').filter(Boolean).slice(0, 3).join(', '),
      rating: typeof hit.score === 'number' && hit.score > 0 ? hit.score.toFixed(1) : '',
      year: typeof hit.year === 'number' ? hit.year : 0,
    };
  } catch (error) {
    if (signal.aborted) throw error;
    return null;
  }
}

export async function loadZenkaiSeries(
  categoryId: string,
  signal: AbortSignal,
  source: WorkerAnimeSource = 'bankai',
): Promise<SeriesItem[]> {
  const resolvedSource = source;
  const kind = categoryId.replace(SOURCE_PREFIX_RE, '');
  const genre = GENRES.includes(kind) ? kind : null;
  if (!genre && !['latest', 'popular', 'completed', 'suggestion', 'all'].includes(kind)) return [];
  let items: Media[] = [];
  try {
    const response = await fetchWithTimeout('https://graphql.anilist.co', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: CATALOG_QUERY, variables: {
        genre, sort: [kind === 'latest' ? 'START_DATE_DESC' : 'POPULARITY_DESC'],
        status: kind === 'latest' ? 'RELEASING' : kind === 'completed' ? 'FINISHED' : null,
      } }),
      credentials: 'omit', signal,
    }, 6500);
    const body = await response.json() as { data?: { Page?: { media?: unknown } } } | null;
    const media = body?.data?.Page?.media;
    if (Array.isArray(media)) items = media.filter(isMedia).filter(item => airedEpisodes(item) > 0);
  } catch (error) {
    if (signal.aborted) throw error;
  }
  if (genre === 'Action' && !items.some(item => item.id === verifiedExample.id)) items.unshift(verifiedExample);
  for (const media of items) {
    const existing = mediaCache.get(media.id);
    if (!existing?.detailFetched) mediaCache.set(media.id, media);
  }
  return items.map(item => {
    const poster = mediaPoster(item);
    return {
      accountId: ANIMEVERSE.id, categoryId,
      seriesId: `${resolvedSource}:${item.id}`, episodeCount: airedEpisodes(item),
      name: item.title.english || item.title.romaji || '',
      poster, backdrop: mediaBackdrop(item, poster),
      genre: mediaGenre(item),
      rating: mediaRating(item),
      year: typeof item.seasonYear === 'number' ? item.seasonYear : undefined,
    };
  });
}

export async function zenkaiSeriesInfo(item: SeriesItem, signal: AbortSignal): Promise<SeriesInfo | null> {
  const identity = SERIES_ID_RE.exec(item.seriesId);
  if (!identity) return null;
  const [, source, id] = identity;
  const numericId = Number(id);
  let media = mediaCache.get(numericId);

  if (!media?.detailFetched) {
    try {
      const response = await fetchWithTimeout('https://graphql.anilist.co', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: DETAIL_QUERY, variables: { id: numericId } }),
        credentials: 'omit', signal,
      }, 6500);
      const body = await response?.json?.() as { data?: { Media?: unknown } } | null;
      if (isMedia(body?.data?.Media)) {
        media = { ...body!.data!.Media, detailFetched: true };
        mediaCache.set(numericId, media);
      }
    } catch (error) {
      if (signal.aborted) throw error;
    }
  }

  let count = item.episodeCount ?? 0;
  if (!count && media) count = airedEpisodes(media);
  if (!Number.isSafeInteger(count) || count < 1 || count > 2500) return null;

  let poster = mediaPoster(media) || item.poster;
  let plot = cleanPlot(media?.description);
  let genre = mediaGenre(media) || item.genre || '';
  let rating = mediaRating(media) || item.rating || '';
  let year = typeof media?.seasonYear === 'number' ? media.seasonYear : (item.year ?? 0);

  if ((!poster || !plot) && item.name) {
    const jikan = await fetchJikanFallback(item.name, signal);
    if (jikan) {
      poster = poster || jikan.poster;
      plot = plot || jikan.plot;
      genre = genre || jikan.genre;
      rating = rating || jikan.rating;
      year = year || jikan.year;
    }
  }

  const backdrop = mediaBackdrop(media, poster) || item.backdrop || poster;
  const durationSecs = (typeof media?.duration === 'number' && media.duration > 0 ? media.duration : 24) * 60;
  const streamEps = Array.isArray(media?.streamingEpisodes) ? media!.streamingEpisodes : [];

  const episodes: Episode[] = Array.from({ length: count }, (_, index) => {
    const epMeta = streamEps[index];
    return {
      id: `${source}:${id}/${index + 1}`,
      title: epMeta?.title ? epMeta.title.replace(/^Episode\s+\d+\s*[-–:]\s*/i, '').trim() : '',
      season: 1,
      episode: index + 1,
      containerExtension: '',
      durationSecs,
      plot,
      poster: epMeta?.thumbnail || backdrop || poster,
      subtitles: [],
    };
  });

  return {
    seasons: [1],
    episodesBySeason: { 1: episodes },
    backdrop,
    plot,
    cast: '',
    director: '',
    genre,
    releaseDate: year ? String(year) : '',
    episodeRunTimeMins: Math.round(durationSecs / 60),
    poster,
    rating,
    imdbId: '',
    tmdbId: '',
    year,
  };
}

export async function enrichAnimeMetadata(
  name: string,
  info: SeriesInfo,
  signal: AbortSignal,
  fallbackPoster = '',
): Promise<SeriesInfo> {
  if (info.plot && info.poster && info.backdrop) return info;
  const key = name.toLowerCase().replace(/[^a-z0-9\u0080-\uffff]/g, '');
  let extra = key ? titleMetadataCache.get(key) : undefined;

  if (!extra && name.trim()) {
    try {
      const res = await fetchWithTimeout('https://graphql.anilist.co', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: SEARCH_QUERY, variables: { search: name.trim() } }),
        credentials: 'omit', signal,
      }, 5000);
      const body = await res?.json?.() as { data?: { Media?: unknown } } | null;
      if (isMedia(body?.data?.Media)) {
        const media = body!.data!.Media;
        extra = {
          poster: mediaPoster(media),
          backdrop: mediaBackdrop(media),
          plot: cleanPlot(media.description),
          genre: mediaGenre(media),
          rating: mediaRating(media),
          year: typeof media.seasonYear === 'number' ? media.seasonYear : 0,
        };
      }
    } catch (error) {
      if (signal.aborted) throw error;
    }

    if (!extra?.poster || !extra?.plot) {
      const jikan = await fetchJikanFallback(name, signal);
      if (jikan) {
        extra = {
          poster: extra?.poster || jikan.poster,
          backdrop: extra?.backdrop || jikan.poster,
          plot: extra?.plot || jikan.plot,
          genre: extra?.genre || jikan.genre,
          rating: extra?.rating || jikan.rating,
          year: extra?.year || jikan.year,
        };
      }
    }
    if (key && extra) titleMetadataCache.set(key, extra);
  }

  const poster = info.poster || fallbackPoster || extra?.poster || '';
  const backdrop = info.backdrop || extra?.backdrop || poster;
  const plot = info.plot || extra?.plot || '';
  const genre = info.genre || extra?.genre || '';
  const rating = info.rating || extra?.rating || '';
  const year = info.year || extra?.year || 0;

  if (!poster && !backdrop && !plot) return info;
  const episodesBySeason: Record<number, Episode[]> = {};
  for (const season of info.seasons) {
    episodesBySeason[season] = (info.episodesBySeason[season] ?? []).map(ep => ({
      ...ep,
      poster: ep.poster || backdrop || poster,
      plot: ep.plot || plot,
    }));
  }
  return {
    ...info,
    poster,
    backdrop,
    plot,
    genre,
    rating,
    year,
    releaseDate: info.releaseDate || (year ? String(year) : ''),
    episodesBySeason,
  };
}

export function isZenkaiEpisode(episodeId: string): boolean {
  return EPISODE_ID_RE.test(episodeId);
}

function parseWorkerSubtitles(raw: unknown): SidecarSubtitle[] {
  if (!Array.isArray(raw)) return [];
  const subtitles: SidecarSubtitle[] = [];
  raw.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object') return;
    const sub = entry as { file?: unknown; label?: unknown };
    if (typeof sub.file !== 'string' || !sub.file.trim()) return;
    const label = typeof sub.label === 'string' && sub.label.trim() ? sub.label.trim() : 'English';
    if (/thumbnail/i.test(label)) return;
    try {
      const subUrl = new URL(sub.file, ORIGIN);
      if (subUrl.protocol !== 'https:' || subUrl.username || subUrl.password) return;
      subtitles.push({
        id: `worker-sub-${index}`,
        name: label,
        lang: label.slice(0, 2).toLowerCase() || 'en',
        url: subUrl.href,
      });
    } catch {}
  });
  return subtitles;
}

export async function resolveWorkerAnimeStream(
  episodeId: string,
  signal: AbortSignal,
  title = '',
): Promise<WorkerStreamResult> {
  const match = EPISODE_ID_RE.exec(episodeId);
  if (!match) throw new Error('Invalid anime episode');
  const [, , id, episode] = match;
  const source = WORKER_ANIME_SOURCES[0];
  const audio = id === '195604' ? 'dub' : 'sub';
  const cleanTitle = title.replace(/\s+[—-]\s*S\d+\s*E\d+.*$/i, '').trim();
  const titleParam = cleanTitle ? `&title=${encodeURIComponent(cleanTitle)}` : '';
  const response = await fetchWithTimeout(
    `${ORIGIN}/api/stream?id=${id}&ep=${episode}&server=${source.server}&audio=${audio}${titleParam}`,
    { signal, credentials: 'omit', cache: 'no-store', redirect: 'error' },
    10000,
  );
  const result = await response.json() as { streamUrl?: unknown; subtitles?: unknown; server?: unknown } | null;
  if (typeof result?.streamUrl !== 'string' || !result.streamUrl.trim()) {
    throw new Error(`Missing ${source.label} stream`);
  }
  const url = new URL(result.streamUrl, ORIGIN);
  if (url.protocol !== 'https:' || url.username || url.password
    || !/\.(m3u8|mp4|mpd|mkv|webm)$/i.test(url.pathname)) {
    throw new Error(`Unsupported ${source.label} stream`);
  }
  return {
    url: url.href,
    subtitles: parseWorkerSubtitles(result.subtitles),
    server: typeof result.server === 'string' ? result.server : undefined,
  };
}

export async function resolveZenkaiEpisode(
  episodeId: string,
  signal: AbortSignal,
  title = '',
): Promise<string> {
  const stream = await resolveWorkerAnimeStream(episodeId, signal, title);
  return stream.url;
}
