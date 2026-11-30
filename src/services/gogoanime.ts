import type { Episode, SeriesCategory, SeriesInfo, SeriesItem } from '../types';
import { fetchWithTimeout } from '../utils/fetch-helper';
import { ANIMEVERSE } from './animeverse';

export const GOGOANIME_NAME = 'Gogoanime';
const API_BASE = 'https://api.consumet.org/anime/gogoanime';
const GENRES = ['Action', 'Adventure', 'Comedy', 'Drama', 'Fantasy', 'Shounen'];

interface GogoItem {
  id: string;
  title: string;
  image?: string;
  releaseDate?: string;
  subOrDub?: string;
}

interface GogoEpisode {
  id: string;
  number: number;
  url?: string;
}

interface GogoInfo {
  id: string;
  title: string;
  image?: string;
  genres?: string[];
  totalEpisodes?: number;
  episodes?: GogoEpisode[];
}

interface GogoSource {
  url: string;
  isM3U8?: boolean;
  quality?: string;
}

export function gogoanimeCategories(): SeriesCategory[] {
  return GENRES.map(genre => ({ id: `gogo:${genre}`, name: `${GOGOANIME_NAME} · ${genre}` }));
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

export async function loadGogoanimeSeries(categoryId: string, signal: AbortSignal): Promise<SeriesItem[]> {
  const kind = categoryId.replace(/^gogo:/, '');
  const isGenre = GENRES.includes(kind);
  const endpoint = isGenre
    ? `${API_BASE}/genre/${encodeURIComponent(kind.toLowerCase())}?page=1`
    : kind === 'popular'
      ? `${API_BASE}/top-airing?page=1`
      : `${API_BASE}/recent-episodes?page=1`;

  let items: GogoItem[] = [];
  try {
    const response = await fetchWithTimeout(endpoint, {
      signal, credentials: 'omit', cache: 'no-store',
    }, 7000);
    const body = await response.json() as { results?: GogoItem[] };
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
    seriesId: `gogo:${item.id}`,
    episodeCount: 0,
    name: item.title || '',
    poster: item.image || '',
    rating: '',
    year: item.releaseDate ? parseInt(item.releaseDate, 10) || undefined : undefined,
  }));
}

export async function gogoanimeSeriesInfo(item: SeriesItem, signal: AbortSignal): Promise<SeriesInfo | null> {
  const identity = /^gogo:(.+)$/.exec(item.seriesId);
  if (!identity) return null;
  const animeId = identity[1];

  let data: GogoInfo | null = null;
  try {
    const response = await fetchWithTimeout(`${API_BASE}/info/${encodeURIComponent(animeId)}`, {
      signal, credentials: 'omit', cache: 'no-store',
    }, 7000);
    data = await response.json() as GogoInfo;
  } catch (error) {
    if (signal.aborted) throw error;
    return null;
  }

  const rawEpisodes = Array.isArray(data?.episodes) ? data.episodes : [];
  if (!rawEpisodes.length) return null;

  const episodes: Episode[] = rawEpisodes.map((ep, index) => ({
    id: `gogo:${ep.id}`,
    title: `Episode ${ep.number ?? index + 1}`,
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
    plot: '',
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

export function isGogoanimeEpisode(episodeId: string): boolean {
  return /^gogo:[a-zA-Z0-9_\-]+$/.test(episodeId);
}

export async function resolveGogoanimeEpisode(episodeId: string, signal: AbortSignal): Promise<string> {
  if (!isGogoanimeEpisode(episodeId)) throw new Error('Invalid Gogoanime episode');
  const epId = episodeId.slice('gogo:'.length);
  const response = await fetchWithTimeout(
    `${API_BASE}/watch/${encodeURIComponent(epId)}?server=gogocdn`,
    { signal, credentials: 'omit', cache: 'no-store' },
    8000,
  );
  const result = await response.json() as { sources?: GogoSource[] } | null;
  const sources = Array.isArray(result?.sources) ? result.sources : [];
  const primary = sources.find(s => s.quality === 'default' || s.quality === 'auto') ?? sources[0];
  const streamUrl = mediaUrl(primary?.url);
  if (!streamUrl) throw new Error('Missing Gogoanime stream');
  return streamUrl;
}
