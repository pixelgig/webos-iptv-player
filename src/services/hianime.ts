import type { Episode, SeriesCategory, SeriesInfo, SeriesItem } from '../types';
import { fetchWithTimeout } from '../utils/fetch-helper';
import { ANIMEVERSE } from './animeverse';

export const HIANIME_NAME = 'HiAnime';
const API_BASE = 'https://api.consumet.org/anime/zoro';
const GENRES = ['Action', 'Adventure', 'Fantasy', 'Comedy', 'Drama', 'Sci-Fi'];

interface HiAnimeItem {
  id: string;
  title: string;
  image?: string;
  type?: string;
  sub?: number;
  dub?: number;
}

interface HiAnimeEpisode {
  id: string;
  number: number;
  title?: string;
  isFiller?: boolean;
}

interface HiAnimeInfo {
  id: string;
  title: string;
  image?: string;
  description?: string;
  genres?: string[];
  totalEpisodes?: number;
  episodes?: HiAnimeEpisode[];
}

interface HiAnimeSource {
  url: string;
  isM3U8?: boolean;
  quality?: string;
}

export function hianimeCategories(): SeriesCategory[] {
  return GENRES.map(genre => ({ id: `hianime:${genre}`, name: `${HIANIME_NAME} · ${genre}` }));
}

function mediaUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return '';
    return /\.(m3u8|mp4|mpd|mkv|webm)$/i.test(url.pathname) ? url.href : '';
  } catch {
    return '';
  }
}

export async function loadHiAnimeSeries(categoryId: string, signal: AbortSignal): Promise<SeriesItem[]> {
  const kind = categoryId.replace(/^hianime:/, '');
  const isGenre = GENRES.includes(kind);
  const endpoint = isGenre
    ? `${API_BASE}/genre/${encodeURIComponent(kind.toLowerCase())}?page=1`
    : kind === 'popular'
      ? `${API_BASE}/top-airing?page=1`
      : `${API_BASE}/most-popular?page=1`;

  let items: HiAnimeItem[] = [];
  try {
    const response = await fetchWithTimeout(endpoint, {
      signal, credentials: 'omit', cache: 'no-store',
    }, 7000);
    const body = await response.json() as { results?: HiAnimeItem[] };
    if (Array.isArray(body?.results)) {
      items = body.results;
    }
  } catch (error) {
    if (signal.aborted) throw error;
    return [];
  }

  return items.map(item => ({
    accountId: ANIMEVERSE.id,
    categoryId,
    seriesId: `hianime:${item.id}`,
    episodeCount: item.sub || item.dub || 0,
    name: item.title || '',
    poster: item.image || '',
    rating: '',
  }));
}

export async function hianimeSeriesInfo(item: SeriesItem, signal: AbortSignal): Promise<SeriesInfo | null> {
  const identity = /^hianime:(.+)$/.exec(item.seriesId);
  if (!identity) return null;
  const animeId = identity[1];

  let data: HiAnimeInfo | null = null;
  try {
    const response = await fetchWithTimeout(`${API_BASE}/info?id=${encodeURIComponent(animeId)}`, {
      signal, credentials: 'omit', cache: 'no-store',
    }, 7000);
    data = await response.json() as HiAnimeInfo;
  } catch (error) {
    if (signal.aborted) throw error;
    return null;
  }

  const rawEpisodes = Array.isArray(data?.episodes) ? data.episodes : [];
  if (!rawEpisodes.length) return null;

  const episodes: Episode[] = rawEpisodes.map((ep, index) => ({
    id: `hianime:${ep.id}`,
    title: ep.title || `Episode ${ep.number ?? index + 1}`,
    season: 1,
    episode: typeof ep.number === 'number' && Number.isSafeInteger(ep.number) ? ep.number : index + 1,
    containerExtension: '',
    durationSecs: 0,
    plot: '',
    poster: '',
    subtitles: [],
  }));

  return {
    seasons: [1],
    episodesBySeason: { 1: episodes },
    backdrop: '',
    plot: data?.description || '',
    cast: '',
    director: '',
    genre: Array.isArray(data?.genres) ? data.genres.join(', ') : '',
    releaseDate: '',
    episodeRunTimeMins: 0,
    poster: data?.image || item.poster,
    rating: '',
    imdbId: '',
    tmdbId: '',
    year: item.year || 0,
  };
}

export function isHiAnimeEpisode(episodeId: string): boolean {
  return /^hianime:[a-zA-Z0-9_\-$]+$/.test(episodeId);
}

export async function resolveHiAnimeEpisode(episodeId: string, signal: AbortSignal): Promise<string> {
  if (!isHiAnimeEpisode(episodeId)) throw new Error('Invalid HiAnime episode');
  const epId = episodeId.slice('hianime:'.length);
  const response = await fetchWithTimeout(
    `${API_BASE}/watch?episodeId=${encodeURIComponent(epId)}`,
    { signal, credentials: 'omit', cache: 'no-store' },
    8000,
  );
  const result = await response.json() as { sources?: HiAnimeSource[] } | null;
  const sources = Array.isArray(result?.sources) ? result.sources : [];
  const primary = sources.find(s => s.quality === 'auto' || s.quality === 'default') ?? sources[0];
  const streamUrl = mediaUrl(primary?.url);
  if (!streamUrl) throw new Error('Missing HiAnime stream');
  return streamUrl;
}
