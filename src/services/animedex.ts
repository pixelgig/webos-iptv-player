import type { Episode, SeriesCategory, SeriesInfo, SeriesItem } from '../types';
import { fetchWithTimeout } from '../utils/fetch-helper';
import { ANIMEVERSE } from './animeverse';

export const ANIMEDEX_NAME = 'AnimeDex';
const API_BASE = 'https://animedex-api.vercel.app';
const GENRES = ['Action', 'Adventure', 'Comedy', 'Drama', 'Fantasy', 'Romance'];

interface AnimeDexItem {
  id: string;
  title: string;
  image?: string;
  type?: string;
  url?: string;
}

interface AnimeDexEpisode {
  id: string;
  title?: string;
}

interface AnimeDexInfo {
  title?: string;
  image?: string;
  summary?: string;
  genres?: string[];
  episodes?: AnimeDexEpisode[];
}

interface AnimeDexSource {
  url?: string;
  link?: string;
}

export function animedexCategories(): SeriesCategory[] {
  return GENRES.map(genre => ({ id: `dex:${genre}`, name: `${ANIMEDEX_NAME} · ${genre}` }));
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

export async function loadAnimeDexSeries(categoryId: string, signal: AbortSignal): Promise<SeriesItem[]> {
  const kind = categoryId.replace(/^dex:/, '');
  const isGenre = GENRES.includes(kind);
  const endpoint = isGenre
    ? `${API_BASE}/genre/${encodeURIComponent(kind.toLowerCase())}?page=1`
    : `${API_BASE}/top`;

  let items: AnimeDexItem[] = [];
  try {
    const response = await fetchWithTimeout(endpoint, {
      signal, credentials: 'omit', cache: 'no-store',
    }, 7000);
    const body = await response.json() as { results?: AnimeDexItem[] } | AnimeDexItem[];
    if (Array.isArray(body)) {
      items = body;
    } else if (Array.isArray(body?.results)) {
      items = body.results;
    }
  } catch (error) {
    if (signal.aborted) throw error;
    return [];
  }

  return items.map(item => ({
    accountId: ANIMEVERSE.id,
    categoryId,
    seriesId: `dex:${item.id}`,
    episodeCount: 0,
    name: item.title || '',
    poster: item.image || '',
    rating: '',
  }));
}

export async function animedexSeriesInfo(item: SeriesItem, signal: AbortSignal): Promise<SeriesInfo | null> {
  const identity = /^dex:(.+)$/.exec(item.seriesId);
  if (!identity) return null;
  const animeId = identity[1];

  let data: AnimeDexInfo | null = null;
  try {
    const response = await fetchWithTimeout(`${API_BASE}/anime/${encodeURIComponent(animeId)}`, {
      signal, credentials: 'omit', cache: 'no-store',
    }, 7000);
    data = await response.json() as AnimeDexInfo;
  } catch (error) {
    if (signal.aborted) throw error;
    return null;
  }

  const rawEpisodes = Array.isArray(data?.episodes) ? data.episodes : [];
  if (!rawEpisodes.length) return null;

  const episodes: Episode[] = rawEpisodes.map((ep, index) => ({
    id: `dex:${ep.id}`,
    title: ep.title || `Episode ${index + 1}`,
    season: 1,
    episode: index + 1,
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
    plot: data?.summary || '',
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

export function isAnimeDexEpisode(episodeId: string): boolean {
  return /^dex:[a-zA-Z0-9_\-$]+$/.test(episodeId);
}

export async function resolveAnimeDexEpisode(episodeId: string, signal: AbortSignal): Promise<string> {
  if (!isAnimeDexEpisode(episodeId)) throw new Error('Invalid AnimeDex episode');
  const epId = episodeId.slice('dex:'.length);
  const response = await fetchWithTimeout(
    `${API_BASE}/episode/${encodeURIComponent(epId)}`,
    { signal, credentials: 'omit', cache: 'no-store' },
    8000,
  );
  const result = await response.json() as { stream?: AnimeDexSource[]; url?: string } | null;
  const streamUrl = mediaUrl(result?.url)
    || (Array.isArray(result?.stream) ? mediaUrl(result.stream[0]?.url || result.stream[0]?.link) : '');
  if (!streamUrl) throw new Error('Missing AnimeDex stream');
  return streamUrl;
}
