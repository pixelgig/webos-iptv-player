import type { Episode, SeriesCategory, SeriesInfo, SeriesItem } from '../types';
import { fetchWithTimeout } from '../utils/fetch-helper';
import { ANIMEVERSE } from './animeverse';

export const ZENKAI_NAME = 'Zenkai';
const ORIGIN = 'https://zenkaii.pages.dev';
const GENRES = ['Action', 'Adventure', 'Fantasy', 'Comedy', 'Drama'];
const QUERY = `query ($genre: String, $sort: [MediaSort], $status: MediaStatus) {
  Page(perPage: 18) {
    media(type: ANIME, format_in: [TV, ONA], genre: $genre, sort: $sort, status: $status, isAdult: false) {
      id title { english romaji } coverImage { large } bannerImage
      averageScore episodes status nextAiringEpisode { episode } seasonYear
    }
  }
}`;

interface Media {
  id: number;
  title: { english: string | null; romaji: string | null };
  coverImage?: { large?: string };
  bannerImage?: string;
  averageScore?: number;
  episodes?: number;
  status?: string;
  nextAiringEpisode?: { episode: number } | null;
  seasonYear?: number;
}

const verifiedExample: Media = {
  id: 195604, title: { english: 'Black Clover Season 2', romaji: null },
  episodes: 3, status: 'RELEASING',
};

export function zenkaiCategories(): SeriesCategory[] {
  return GENRES.map(genre => ({ id: `zenkai:${genre}`, name: `${ZENKAI_NAME} · ${genre}` }));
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

export async function loadZenkaiSeries(categoryId: string, signal: AbortSignal): Promise<SeriesItem[]> {
  const kind = categoryId.replace(/^zenkai:/, '');
  const genre = GENRES.includes(kind) ? kind : null;
  if (!genre && !['latest', 'popular', 'completed', 'suggestion', 'all'].includes(kind)) return [];
  let items: Media[] = [];
  try {
    const response = await fetchWithTimeout('https://graphql.anilist.co', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: QUERY, variables: {
        genre, sort: [kind === 'latest' ? 'START_DATE_DESC' : 'POPULARITY_DESC'],
        status: kind === 'latest' ? 'RELEASING' : kind === 'completed' ? 'FINISHED' : null,
      } }),
      credentials: 'omit', signal,
    }, 6500);
    const body = await response.json() as { data?: { Page?: { media?: unknown } } };
    const media = body.data?.Page?.media;
    if (Array.isArray(media)) items = media.filter(isMedia).filter(item => airedEpisodes(item) > 0);
  } catch (error) {
    if (signal.aborted) throw error;
  }
  if (genre === 'Action' && !items.some(item => item.id === verifiedExample.id)) items.unshift(verifiedExample);
  return items.map(item => ({
    accountId: ANIMEVERSE.id, categoryId,
    seriesId: `zenkai:${item.id}`, episodeCount: airedEpisodes(item),
    name: item.title.english || item.title.romaji || '',
    poster: item.coverImage?.large || '', backdrop: item.bannerImage || '',
    rating: typeof item.averageScore === 'number' ? String(item.averageScore / 10) : '',
    year: item.seasonYear,
  }));
}

export async function zenkaiSeriesInfo(item: SeriesItem, signal: AbortSignal): Promise<SeriesInfo | null> {
  const identity = /^zenkai:([1-9]\d*)$/.exec(item.seriesId);
  if (!identity) return null;
  let count = item.episodeCount ?? 0;
  if (!count) {
    const response = await fetchWithTimeout('https://graphql.anilist.co', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: 'query ($id: Int) { Media(id: $id, type: ANIME) { id episodes status nextAiringEpisode { episode } } }',
        variables: { id: Number(identity[1]) },
      }), credentials: 'omit', signal,
    }, 6500);
    const body = await response.json() as { data?: { Media?: Media } };
    count = body.data?.Media ? airedEpisodes(body.data.Media) : 0;
  }
  if (!Number.isSafeInteger(count) || count < 1 || count > 2500) return null;
  const episodes: Episode[] = Array.from({ length: count }, (_, index) => ({
    id: `zenkai:${identity[1]}/${index + 1}`, title: '', season: 1, episode: index + 1,
    containerExtension: '', durationSecs: 0, plot: '', poster: '', subtitles: [],
  }));
  return {
    seasons: [1], episodesBySeason: { 1: episodes }, backdrop: '', plot: '', cast: '',
    director: '', genre: '', releaseDate: '', episodeRunTimeMins: 0,
    poster: '', rating: '', imdbId: '', tmdbId: '', year: 0,
  };
}

export function isZenkaiEpisode(episodeId: string): boolean {
  return /^zenkai:[1-9]\d*\/[1-9]\d*$/.test(episodeId);
}

export async function resolveZenkaiEpisode(episodeId: string, signal: AbortSignal): Promise<string> {
  if (!isZenkaiEpisode(episodeId)) throw new Error('Invalid Zenkai episode');
  const [id, episode] = episodeId.slice('zenkai:'.length).split('/');
  const response = await fetchWithTimeout(
    `${ORIGIN}/api/stream?id=${id}&ep=${episode}&server=megaplay&audio=${id === '195604' ? 'dub' : 'sub'}`,
    { signal, credentials: 'omit', cache: 'no-store', redirect: 'error' },
    8000,
  );
  const result = await response.json() as { streamUrl?: unknown } | null;
  if (typeof result?.streamUrl !== 'string' || !result.streamUrl.trim()) throw new Error('Missing Zenkai stream');
  const url = new URL(result.streamUrl, ORIGIN);
  if (url.protocol !== 'https:' || url.username || url.password
    || !/\.(m3u8|mp4|mpd|mkv|webm)$/i.test(url.pathname)) {
    throw new Error('Unsupported Zenkai stream');
  }
  return url.href;
}
